import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { canEdit } from '@api/common/auth/approver';
import { getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  type AuditChange,
  AuditLogService,
  type AuditValue,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import {
  getEffectiveEnd,
  getSignedCopyKey,
  readContractTerms,
} from '@api/common/contracts/contract-terms';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';
import { isUniqueViolationOn } from '@api/common/database/prisma-errors';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, formatOptionalDay, parseDay } from '@api/common/datetime/date';
import { FileService } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { Prisma } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ContractType,
  EmployeeStatus,
} from '@api/generated/prisma/enums';
import {
  type ContractPaper,
  ContractQueries,
  type ContractWithVersions,
  type EmployeeWithContracts,
  type VersionWithAllowances,
  getContractVersion,
  getExpiry,
} from './contract.queries';
import { ContractsErrorCode } from './contracts.errors';
import type { ContractChange, KeptSignedCopy } from './dto/contract-change.dto';
import {
  type AttachSignedCopyDto,
  type ContractDto,
  type ContractFormDto,
  type CreateContractDto,
  type CreateSignedCopyUploadDto,
  type SaveAppendixDto,
  type SaveContractTermsDto,
  SIGNED_COPY_CONTENT_TYPES,
  SIGNED_COPY_MAX_BYTES,
  type SignedCopyContentType,
  type SignedCopyUploadDto,
  type UpdateContractDto,
} from './dto/contract.dto';
import {
  checkContractFields,
  checkContractHistory,
  checkDefiniteTermLength,
  checkProbationLength,
} from './helpers/contract-rules';

/** Values of the profile that a request changes together with the contract. */
export interface ProposedProfile {
  readonly startDate?: string;
  readonly officialStartDate?: string | null;
  readonly priorDefiniteTerms?: number;
}

/** What a change needs of the database, once every rule allows it. */
type CheckedChange =
  | {
      readonly kind: 'add-contract';
      readonly form: ContractFormDto;
      readonly signedCopy: KeptSignedCopy | null;
    }
  | {
      readonly kind: 'update-contract';
      readonly contract: ContractWithVersions;
      readonly form: ContractFormDto;
      readonly signedCopy: KeptSignedCopy | null;
    }
  | { readonly kind: 'delete-contract'; readonly contract: ContractWithVersions }
  | {
      readonly kind: 'save-appendix';
      readonly contract: ContractWithVersions;
      readonly version: VersionWithAllowances | null;
      readonly form: SaveAppendixDto;
      readonly signedCopy: KeptSignedCopy | null;
    }
  | {
      readonly kind: 'delete-appendix';
      readonly contract: ContractWithVersions;
      readonly version: VersionWithAllowances;
    }
  | {
      readonly kind: 'set-signed-copy';
      readonly contract: ContractWithVersions;
      readonly version: VersionWithAllowances;
      readonly signedCopy: KeptSignedCopy | null;
    };

const NO_SIGNED_COPY = {
  signedCopyFileId: null,
  signedCopyFileName: null,
  signedCopyContentType: null,
  signedCopySizeBytes: null,
  signedCopyUploadedAt: null,
} as const;

function isAllowedContentType(value: string): value is SignedCopyContentType {
  return Object.hasOwn(SIGNED_COPY_CONTENT_TYPES, value);
}

function isOfContentType(fileName: string, contentType: SignedCopyContentType): boolean {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return SIGNED_COPY_CONTENT_TYPES[contentType].some((allowed) => allowed === extension);
}

function toSignedCopyColumns(signedCopy: KeptSignedCopy | null) {
  return signedCopy === null
    ? {}
    : {
        signedCopyFileId: signedCopy.fileId,
        signedCopyFileName: signedCopy.fileName,
        signedCopyContentType: signedCopy.contentType,
        signedCopySizeBytes: signedCopy.sizeBytes,
        signedCopyUploadedAt: new Date(),
      };
}

/** One text per set of terms, whatever the order of the allowances. */
function describeTerms(terms: SaveContractTermsDto): string {
  return JSON.stringify([terms.jobTitle, terms.salary, describeAllowances(terms)]);
}

function describeAllowances({ allowances }: Pick<SaveContractTermsDto, 'allowances'>): string {
  return allowances
    .map(({ allowanceTypeId, amount }) => `${allowanceTypeId}:${amount}`)
    .sort()
    .join(',');
}

function toTermsSnapshot(terms: SaveContractTermsDto): Record<string, AuditValue> {
  return {
    jobTitle: terms.jobTitle,
    salary: terms.salary,
    allowances: describeAllowances(terms) || null,
  };
}

function toContractSnapshot(form: ContractFormDto): Record<string, AuditValue> {
  return {
    contractNumber: form.number,
    contractType: form.type,
    startDate: form.startDate,
    endDate: form.endDate,
    probationJobGroup: form.probationJobGroup,
    legalException: form.legalException,
    ...toTermsSnapshot(form),
  };
}

function toAppendixSnapshot(form: SaveAppendixDto): Record<string, AuditValue> {
  return {
    effectiveFrom: form.effectiveFrom,
    ...toTermsSnapshot(form),
    otherTerms: form.otherTerms,
  };
}

function hideAmounts(changes: readonly AuditChange[]): AuditChange[] {
  return changes.map((change) =>
    change.field === 'salary' || change.field === 'allowances'
      ? { field: change.field, old: null, new: null }
      : change,
  );
}

function refuseSigned(version: VersionWithAllowances): void {
  if (version.signedCopyFileId !== null) {
    throw new BusinessException(
      ContractsErrorCode.SIGNED,
      'The signed copy is there, so this can no longer change',
    );
  }
}

function refuseNewAppendix(contract: ContractWithVersions): void {
  if (getContractVersion(contract).signedCopyFileId === null) {
    throw new BusinessException(
      ContractsErrorCode.NOT_SIGNED,
      'The terms of a contract without a signed copy are edited, not changed by an appendix',
    );
  }
  if (contract.versions.some(({ signedCopyFileId }) => signedCopyFileId === null)) {
    throw new BusinessException(
      ContractsErrorCode.APPENDIX_UNSIGNED,
      'The contract already has an appendix without a signed copy',
    );
  }
}

/** Every change of a contract, direct or approved, goes through `applyChange`. */
@Injectable()
export class ContractService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly auditLog: AuditLogService,
    private readonly files: FileService,
    private readonly contractQueries: ContractQueries,
  ) {}

  async createSignedCopyUpload(input: CreateSignedCopyUploadDto): Promise<SignedCopyUploadDto> {
    if (!isOfContentType(input.fileName, input.contentType)) {
      throw new BusinessException(
        ContractsErrorCode.SIGNED_COPY_INVALID,
        'The file name does not fit the content type',
      );
    }
    const uploadKey = `uploads/${randomUUID()}`;
    const form = await this.files.createUploadForm(
      uploadKey,
      input.contentType,
      SIGNED_COPY_MAX_BYTES,
    );
    return { uploadKey, url: form.url, fields: { ...form.fields }, expiresAt: getExpiry() };
  }

  async createContract(input: CreateContractDto, user: CurrentUser): Promise<ContractDto> {
    const { employeeId, ...contract } = input;
    // Before the rights, so a wrong id is not found rather than refused.
    await this.contractQueries.findEmployee(employeeId);
    const id = await this.save(
      employeeId,
      { action: 'ADD_CONTRACT', contract, signedCopy: null },
      user,
    );
    return this.contractQueries.getContract(id, user);
  }

  async updateContract(
    id: string,
    input: UpdateContractDto,
    user: CurrentUser,
  ): Promise<ContractDto> {
    const employeeId = await this.contractQueries.getEmployeeIdOf(id);
    const { contracts } = await this.contractQueries.findEmployee(employeeId);
    const before = this.readContractForm(this.findContract(contracts, id));
    const given = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    );
    const contract: ContractFormDto = { ...before, ...given };
    await this.save(
      employeeId,
      { action: 'UPDATE_CONTRACT', contractId: id, contract, signedCopy: null },
      user,
    );
    return this.contractQueries.getContract(id, user);
  }

  async createAppendix(
    contractId: string,
    appendix: SaveAppendixDto,
    user: CurrentUser,
  ): Promise<ContractDto> {
    const employeeId = await this.contractQueries.getEmployeeIdOf(contractId);
    await this.save(
      employeeId,
      { action: 'ADD_APPENDIX', contractId, appendix, signedCopy: null },
      user,
    );
    return this.contractQueries.getContract(contractId, user);
  }

  async updateAppendix(
    contractId: string,
    appendixId: string,
    appendix: SaveAppendixDto,
    user: CurrentUser,
  ): Promise<ContractDto> {
    const employeeId = await this.contractQueries.getEmployeeIdOf(contractId);
    await this.save(
      employeeId,
      { action: 'UPDATE_APPENDIX', contractId, appendixId, appendix, signedCopy: null },
      user,
    );
    return this.contractQueries.getContract(contractId, user);
  }

  async deletePaper({ contractId, appendixId }: ContractPaper, user: CurrentUser): Promise<void> {
    const employeeId = await this.contractQueries.getEmployeeIdOf(contractId);
    await this.save(
      employeeId,
      appendixId === null
        ? { action: 'DELETE_CONTRACT', contractId }
        : { action: 'DELETE_APPENDIX', contractId, appendixId },
      user,
    );
  }

  async attachSignedCopy(
    paper: ContractPaper,
    input: AttachSignedCopyDto,
    user: CurrentUser,
  ): Promise<ContractDto> {
    const employeeId = await this.contractQueries.getEmployeeIdOf(paper.contractId);
    await this.refuseNotEditable(employeeId, user);
    const signedCopy = await this.keepSignedCopy(employeeId, input);
    try {
      await this.save(employeeId, { action: 'ADD_SIGNED_COPY', ...paper, signedCopy }, user);
    } catch (error) {
      // No row points at the file, so it would never be shown or deleted.
      await this.deleteSignedCopyFile(employeeId, signedCopy.fileId);
      throw error;
    }
    return this.contractQueries.getContract(paper.contractId, user);
  }

  async deleteSignedCopy(paper: ContractPaper, user: CurrentUser): Promise<void> {
    const employeeId = await this.contractQueries.getEmployeeIdOf(paper.contractId);
    await this.refuseNotEditable(employeeId, user);
    const change: ContractChange = { action: 'DELETE_SIGNED_COPY', ...paper };
    const fileId = await this.checkChange(employeeId, change);
    // The file first: if S3 fails, the contract stays signed and HR tries again.
    if (fileId !== null) {
      await this.deleteSignedCopyFile(employeeId, fileId);
    }
    await this.save(employeeId, change, user);
  }

  /** Checks an uploaded signed copy and moves it to the employee's folder. */
  async keepSignedCopy(employeeId: string, input: AttachSignedCopyDto): Promise<KeptSignedCopy> {
    const file = await this.files.findFile(input.uploadKey);
    if (file === null) {
      throw new BusinessException(
        ContractsErrorCode.SIGNED_COPY_INVALID,
        'No file was uploaded with this key',
      );
    }
    if (
      file.sizeBytes < 1 ||
      file.sizeBytes > SIGNED_COPY_MAX_BYTES ||
      !isAllowedContentType(file.contentType) ||
      !isOfContentType(input.fileName, file.contentType)
    ) {
      await this.files.deleteFile(input.uploadKey);
      throw new BusinessException(
        ContractsErrorCode.SIGNED_COPY_INVALID,
        'The signed copy is too large or of a type that is not allowed',
      );
    }
    const fileId = randomUUID();
    await this.files.moveFile(input.uploadKey, getSignedCopyKey(employeeId, fileId));
    return {
      fileId,
      fileName: input.fileName,
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
    };
  }

  async deleteSignedCopyFile(employeeId: string, fileId: string): Promise<void> {
    await this.files.deleteFile(getSignedCopyKey(employeeId, fileId));
  }

  /** Refuses a change that breaks a rule. Returns the signed copy file it leaves without a contract. */
  async checkChange(
    employeeId: string,
    change: ContractChange,
    proposed: ProposedProfile = {},
  ): Promise<string | null> {
    const employee = await this.contractQueries.findEmployee(employeeId);
    const checked = await this.check(employee, change, proposed);
    return checked.kind === 'set-signed-copy' && checked.signedCopy === null
      ? checked.version.signedCopyFileId
      : null;
  }

  /** Returns the id of the contract. Whether the user may change it is checked by the caller. */
  async applyChange(
    employeeId: string,
    change: ContractChange,
    actorAccountId: string | null,
  ): Promise<string> {
    try {
      return await this.prisma.transaction(async () => {
        await takeLock(this.prisma, LockArea.CONTRACTS, employeeId);
        const employee = await this.contractQueries.findEmployee(employeeId);
        const checked = await this.check(employee, change, {});
        return this.write(employeeId, checked, actorAccountId);
      });
    } catch (error) {
      // A contract of someone else took the number between the check and the write.
      if (isUniqueViolationOn(error, 'number')) {
        throw new BusinessException(
          ContractsErrorCode.NUMBER_TAKEN,
          'Another contract has this number',
        );
      }
      throw error;
    }
  }

  private async save(
    employeeId: string,
    change: ContractChange,
    user: CurrentUser,
  ): Promise<string> {
    const actorAccountId = await this.refuseNotEditable(employeeId, user);
    return this.applyChange(employeeId, change, actorAccountId);
  }

  private async refuseNotEditable(employeeId: string, user: CurrentUser): Promise<string | null> {
    const approver = await getApprover(this.prisma, user);
    if (!canEdit(approver, employeeId)) {
      throw new BusinessException(
        ContractsErrorCode.NOT_EDITABLE,
        'The contracts of this person are not changed directly by you',
      );
    }
    return approver.accountId;
  }

  private async check(
    employee: EmployeeWithContracts,
    change: ContractChange,
    proposed: ProposedProfile,
  ): Promise<CheckedChange> {
    if (change.action === 'ADD_CONTRACT') {
      if (employee.status === EmployeeStatus.RESIGNED) {
        throw new BusinessException(ContractsErrorCode.RESIGNED, 'The employee has resigned');
      }
      await this.checkContract(employee, change.contract, null, proposed);
      return { kind: 'add-contract', form: change.contract, signedCopy: change.signedCopy };
    }
    const contract = this.findContract(employee.contracts, change.contractId);
    if (change.action === 'UPDATE_CONTRACT') {
      refuseSigned(getContractVersion(contract));
      await this.checkContract(employee, change.contract, contract, proposed);
      return {
        kind: 'update-contract',
        contract,
        form: change.contract,
        signedCopy: change.signedCopy,
      };
    }
    if (change.action === 'DELETE_CONTRACT') {
      refuseSigned(getContractVersion(contract));
      if (contract.versions.length > 1) {
        throw new BusinessException(
          ContractsErrorCode.HAS_APPENDICES,
          'The appendices of the contract are deleted first',
        );
      }
      return { kind: 'delete-contract', contract };
    }
    if (change.action === 'ADD_APPENDIX') {
      refuseNewAppendix(contract);
      await this.checkAppendix(employee, contract, change.appendix, null);
      const { appendix: form, signedCopy } = change;
      return { kind: 'save-appendix', contract, version: null, form, signedCopy };
    }
    const version =
      change.appendixId === null
        ? getContractVersion(contract)
        : this.findAppendix(contract, change.appendixId);
    if (change.action === 'DELETE_SIGNED_COPY') {
      if (version.signedCopyFileId === null) {
        throw new NotFoundException('No such signed copy');
      }
      return { kind: 'set-signed-copy', contract, version, signedCopy: null };
    }
    refuseSigned(version);
    if (change.action === 'ADD_SIGNED_COPY') {
      return { kind: 'set-signed-copy', contract, version, signedCopy: change.signedCopy };
    }
    if (change.action === 'UPDATE_APPENDIX') {
      await this.checkAppendix(employee, contract, change.appendix, version);
      const { appendix: form, signedCopy } = change;
      return { kind: 'save-appendix', contract, version, form, signedCopy };
    }
    return { kind: 'delete-appendix', contract, version };
  }

  private async checkContract(
    employee: EmployeeWithContracts,
    form: ContractFormDto,
    before: ContractWithVersions | null,
    proposed: ProposedProfile,
  ): Promise<void> {
    checkContractFields(form, before === null ? null : this.readContractForm(before));
    if (await this.contractQueries.isNumberTaken(form.number, before?.id ?? null)) {
      throw new BusinessException(
        ContractsErrorCode.NUMBER_TAKEN,
        'Another contract has this number',
      );
    }
    if (form.startDate < (proposed.startDate ?? formatDay(employee.startDate))) {
      throw new BusinessException(
        ContractsErrorCode.BEFORE_EMPLOYMENT,
        'The contract starts before the employee',
      );
    }
    this.checkOrder(employee.contracts, form.startDate, before);
    const officialStartDate =
      proposed.officialStartDate ?? formatOptionalDay(employee.officialStartDate);
    if (
      employee.contractType !== null &&
      employee.contracts.length === 0 &&
      form.type !== ContractType.PROBATION &&
      officialStartDate === null
    ) {
      throw new BusinessException(
        ContractsErrorCode.OFFICIAL_START_REQUIRED,
        'The official start of an employee of before the system is entered first',
      );
    }
    checkDefiniteTermLength(form);
    checkContractHistory(
      [
        ...employee.contracts
          .filter(({ id }) => id !== before?.id)
          .map(({ type, startDate, legalException }) => ({
            type,
            startDate: formatDay(startDate),
            legalException,
          })),
        form,
      ],
      proposed.priorDefiniteTerms ?? employee.priorDefiniteTerms,
    );
    await checkProbationLength(form, (from, to) => this.contractQueries.countWorkingDays(from, to));
    const isOutside = before?.versions.some(({ sequence, effectiveFrom }) => {
      const day = formatDay(effectiveFrom);
      return (
        sequence > 0 && (day <= form.startDate || (form.endDate !== null && day > form.endDate))
      );
    });
    if (isOutside === true) {
      throw new BusinessException(
        ContractsErrorCode.APPENDIX_DATE,
        'An appendix would apply from a day outside the contract',
      );
    }
    await this.checkAllowanceTypes(form, before === null ? [] : [getContractVersion(before)]);
  }

  private checkOrder(
    contracts: readonly ContractWithVersions[],
    startDate: string,
    before: ContractWithVersions | null,
  ): void {
    const index = contracts.findIndex(({ id }) => id === before?.id);
    const previous = before === null ? contracts.at(-1) : contracts[index - 1];
    const next = before === null ? undefined : contracts[index + 1];
    if (
      (previous !== undefined && startDate <= formatDay(previous.startDate)) ||
      (next !== undefined && startDate >= formatDay(next.startDate))
    ) {
      throw new BusinessException(
        ContractsErrorCode.START_ORDER,
        'The contract starts after the one before it and before the one after it',
      );
    }
  }

  private async checkAppendix(
    employee: EmployeeWithContracts,
    contract: ContractWithVersions,
    form: SaveAppendixDto,
    before: VersionWithAllowances | null,
  ): Promise<void> {
    const next = employee.contracts[employee.contracts.indexOf(contract) + 1];
    const end = getEffectiveEnd(contract, next, formatOptionalDay(employee.lastWorkingDay));
    const others = contract.versions.filter(({ id }) => id !== before?.id);
    if (
      form.effectiveFrom <= formatDay(contract.startDate) ||
      (end !== null && form.effectiveFrom > end) ||
      others.some(({ effectiveFrom }) => formatDay(effectiveFrom) === form.effectiveFrom)
    ) {
      throw new BusinessException(
        ContractsErrorCode.APPENDIX_DATE,
        'The appendix applies from a day of its own inside the contract',
      );
    }
    const previous =
      others.filter(({ effectiveFrom }) => formatDay(effectiveFrom) < form.effectiveFrom).at(-1) ??
      getContractVersion(contract);
    if (
      form.otherTerms === null &&
      describeTerms(form) === describeTerms(readContractTerms(previous, this.cipher))
    ) {
      throw new BusinessException(
        ContractsErrorCode.APPENDIX_EMPTY,
        'The appendix changes nothing',
      );
    }
    await this.checkAllowanceTypes(form, before === null ? [previous] : [previous, before]);
  }

  /** A deactivated type stays where it already was. */
  private async checkAllowanceTypes(
    form: Pick<SaveContractTermsDto, 'allowances'>,
    current: readonly VersionWithAllowances[],
  ): Promise<void> {
    const kept = new Set(
      current.flatMap(({ allowances }) => allowances.map(({ allowanceTypeId }) => allowanceTypeId)),
    );
    const added = form.allowances
      .map(({ allowanceTypeId }) => allowanceTypeId)
      .filter((id) => !kept.has(id));
    const types = await this.contractQueries.findAllowanceTypes(added);
    if (types.length < added.length) {
      throw new NotFoundException('No such allowance type');
    }
    if (types.some(({ active }) => !active)) {
      throw new BusinessException(
        ContractsErrorCode.ALLOWANCE_TYPE_INACTIVE,
        'An allowance type is no longer in use',
      );
    }
  }

  private async write(
    employeeId: string,
    checked: CheckedChange,
    actorAccountId: string | null,
  ): Promise<string> {
    const entry = { actorAccountId, employeeId };
    switch (checked.kind) {
      case 'add-contract': {
        const { form, signedCopy } = checked;
        const { id } = await this.prisma.contract.create({
          data: {
            employeeId,
            ...this.toContractColumns(form),
            versions: { create: this.toVersionColumns(form, 0, form.startDate, null, signedCopy) },
          },
          select: { id: true },
        });
        await this.auditLog.record({
          ...entry,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.CONTRACT,
          entityId: id,
          changes: [
            ...hideAmounts(listChanges(null, toContractSnapshot(form))),
            ...this.listSignedCopyChanges(null, signedCopy),
          ],
        });
        return id;
      }
      case 'update-contract': {
        const { contract, form, signedCopy } = checked;
        const version = getContractVersion(contract);
        await this.prisma.contract.update({
          where: { id: contract.id },
          data: this.toContractColumns(form),
        });
        await this.replaceVersion(version, form, form.startDate, null, signedCopy);
        await this.recordUpdate(entry, AuditEntityType.CONTRACT, contract.id, [
          ...hideAmounts(
            listChanges(
              toContractSnapshot(this.readContractForm(contract)),
              toContractSnapshot(form),
            ),
          ),
          ...this.listSignedCopyChanges(null, signedCopy),
        ]);
        return contract.id;
      }
      case 'delete-contract': {
        const { contract } = checked;
        await this.prisma.contract.delete({ where: { id: contract.id } });
        await this.auditLog.record({
          ...entry,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.CONTRACT,
          entityId: contract.id,
          changes: hideAmounts(
            listChanges(toContractSnapshot(this.readContractForm(contract)), null),
          ),
        });
        return contract.id;
      }
      case 'save-appendix': {
        const { contract, version, form, signedCopy } = checked;
        const named = { field: 'contractNumber', old: contract.number, new: contract.number };
        if (version !== null) {
          await this.replaceVersion(version, form, form.effectiveFrom, form.otherTerms, signedCopy);
          const changes = [
            ...hideAmounts(
              listChanges(
                toAppendixSnapshot(this.readAppendixForm(version)),
                toAppendixSnapshot(form),
              ),
            ),
            ...this.listSignedCopyChanges(null, signedCopy),
          ];
          await this.recordUpdate(
            entry,
            AuditEntityType.CONTRACT_APPENDIX,
            version.id,
            changes.length === 0 ? [] : [named, ...changes],
          );
          return contract.id;
        }
        const sequence = Math.max(...contract.versions.map((each) => each.sequence)) + 1;
        const { id } = await this.prisma.contractVersion.create({
          data: {
            contractId: contract.id,
            ...this.toVersionColumns(
              form,
              sequence,
              form.effectiveFrom,
              form.otherTerms,
              signedCopy,
            ),
          },
          select: { id: true },
        });
        await this.auditLog.record({
          ...entry,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.CONTRACT_APPENDIX,
          entityId: id,
          changes: [
            named,
            ...hideAmounts(listChanges(null, toAppendixSnapshot(form))),
            ...this.listSignedCopyChanges(null, signedCopy),
          ],
        });
        return contract.id;
      }
      case 'delete-appendix': {
        const { contract, version } = checked;
        await this.prisma.contractVersion.delete({ where: { id: version.id } });
        await this.auditLog.record({
          ...entry,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.CONTRACT_APPENDIX,
          entityId: version.id,
          changes: [
            { field: 'contractNumber', old: contract.number, new: contract.number },
            ...hideAmounts(listChanges(toAppendixSnapshot(this.readAppendixForm(version)), null)),
          ],
        });
        return contract.id;
      }
      case 'set-signed-copy': {
        const { contract, version, signedCopy } = checked;
        await this.prisma.contractVersion.update({
          where: { id: version.id },
          data: signedCopy === null ? NO_SIGNED_COPY : toSignedCopyColumns(signedCopy),
        });
        const isContract = version.sequence === 0;
        await this.recordUpdate(
          entry,
          isContract ? AuditEntityType.CONTRACT : AuditEntityType.CONTRACT_APPENDIX,
          isContract ? contract.id : version.id,
          [
            { field: 'contractNumber', old: contract.number, new: contract.number },
            ...this.listSignedCopyChanges(version.signedCopyFileName, signedCopy),
          ],
        );
        return contract.id;
      }
    }
  }

  private async replaceVersion(
    version: VersionWithAllowances,
    terms: SaveContractTermsDto,
    effectiveFrom: string,
    otherTerms: string | null,
    signedCopy: KeptSignedCopy | null,
  ): Promise<void> {
    await this.prisma.contractAllowance.deleteMany({ where: { versionId: version.id } });
    await this.prisma.contractVersion.update({
      where: { id: version.id },
      data: this.toVersionColumns(terms, version.sequence, effectiveFrom, otherTerms, signedCopy),
    });
  }

  private async recordUpdate(
    entry: { readonly actorAccountId: string | null; readonly employeeId: string },
    entityType: AuditEntityType,
    entityId: string,
    changes: readonly AuditChange[],
  ): Promise<void> {
    if (changes.length > 0) {
      await this.auditLog.record({
        ...entry,
        action: AuditAction.UPDATE,
        entityType,
        entityId,
        changes,
      });
    }
  }

  private listSignedCopyChanges(
    before: string | null,
    signedCopy: KeptSignedCopy | null,
  ): AuditChange[] {
    const after = signedCopy?.fileName ?? null;
    return before === after ? [] : [{ field: 'signedCopy', old: before, new: after }];
  }

  private toContractColumns(form: ContractFormDto) {
    return {
      number: form.number,
      type: form.type,
      startDate: parseDay(form.startDate),
      endDate: form.endDate === null ? null : parseDay(form.endDate),
      probationJobGroup: form.probationJobGroup,
      legalException: form.legalException,
    };
  }

  private toVersionColumns(
    terms: SaveContractTermsDto,
    sequence: number,
    effectiveFrom: string,
    otherTerms: string | null,
    signedCopy: KeptSignedCopy | null,
  ): Prisma.ContractVersionCreateWithoutContractInput {
    return {
      sequence,
      effectiveFrom: parseDay(effectiveFrom),
      jobTitle: terms.jobTitle,
      salary: this.cipher.encrypt(terms.salary),
      otherTerms,
      ...toSignedCopyColumns(signedCopy),
      allowances: {
        create: terms.allowances.map(({ allowanceTypeId, amount }) => ({
          allowanceType: { connect: { id: allowanceTypeId } },
          amount: this.cipher.encrypt(amount),
        })),
      },
    };
  }

  private readContractForm(contract: ContractWithVersions): Readonly<ContractFormDto> {
    return {
      number: contract.number,
      type: contract.type,
      startDate: formatDay(contract.startDate),
      endDate: formatOptionalDay(contract.endDate),
      probationJobGroup: contract.probationJobGroup,
      legalException: contract.legalException,
      ...readContractTerms(getContractVersion(contract), this.cipher),
    };
  }

  private readAppendixForm(version: VersionWithAllowances): SaveAppendixDto {
    return {
      effectiveFrom: formatDay(version.effectiveFrom),
      ...readContractTerms(version, this.cipher),
      otherTerms: version.otherTerms,
    };
  }

  private findContract(
    contracts: readonly ContractWithVersions[],
    id: string,
  ): ContractWithVersions {
    const contract = contracts.find((each) => each.id === id);
    if (contract === undefined) {
      throw new NotFoundException('No such contract');
    }
    return contract;
  }

  private findAppendix(contract: ContractWithVersions, id: string): VersionWithAllowances {
    const version = contract.versions.find((each) => each.id === id && each.sequence > 0);
    if (version === undefined) {
      throw new NotFoundException('No such appendix');
    }
    return version;
  }
}
