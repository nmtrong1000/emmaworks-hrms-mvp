import { Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, canApprove } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  CONTRACT_SUMMARY_FIELDS,
  VERSION_DETAILS,
  getSignedCopyKey,
  readContractTerms,
} from '@api/common/contracts/contract-terms';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay, formatOptionalDay, getToday, toMomentFilter } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { FileService } from '@api/common/files/file.service';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { Gender, ProfileChangeRequestStatus } from '@api/generated/prisma/enums';
import type {
  ContractChange,
  ProfileContractChangeDto,
} from '@api/modules/contracts/dto/contract-change.dto';
import type { SaveContractTermsDto } from '@api/modules/contracts/dto/contract.dto';
import {
  getProposedSignedCopy,
  readContractChange,
} from '@api/modules/employees/helpers/contract-change';
import type { ProposedTaxInsuranceDto } from '@api/modules/payroll/dto/tax-insurance.dto';
import type { DownloadLinkDto } from './dto/employee-document.dto';
import type {
  ListProfileChangeRequestsQueryDto,
  ProfileChangeDto,
  ProfileChangeRequestDto,
  ProfileChangeSortField,
} from './dto/profile-change-request.dto';
import {
  ENCRYPTED_FIELDS,
  type ProfileChange,
  type ProfileChangeField,
  type ProfileChangeValues,
  SHIFT_FIELDS,
  WORK_FIELDS,
  listGivenFields,
  pickPersonalDetails,
  readPersonalDetails,
} from '@api/modules/employees/helpers/personal-details';
import { readTaxInsuranceChange } from '@api/modules/employees/helpers/tax-insurance-change';
import { getDocumentKey, getExpiry } from './employee-document.queries';

export const WITH_DETAILS = {
  employee: {
    include: {
      department: { select: { name: true } },
      position: { select: { name: true } },
      shiftAssignments: {
        select: { shiftId: true, effectiveFrom: true, shift: { select: { name: true } } },
        orderBy: { effectiveFrom: 'desc' },
      },
      contracts: { select: CONTRACT_SUMMARY_FIELDS, orderBy: { startDate: 'asc' } },
      taxInsurance: {
        select: { fromMonth: true, dependants: true, insuranceSalary: true },
        orderBy: { fromMonth: 'desc' },
      },
    },
  },
  documents: { orderBy: [{ action: 'asc' }, { fileName: 'asc' }] },
} as const satisfies Prisma.ProfileChangeRequestInclude;

const SORT_COLUMNS: SortColumns<
  ProfileChangeSortField,
  Prisma.ProfileChangeRequestOrderByWithRelationInput
> = {
  employeeName: (direction) => ({ employee: { fullName: direction } }),
  createdAt: (direction) => ({ createdAt: direction }),
  status: (direction) => ({ status: direction }),
};

export type RequestWithDetails = Prisma.ProfileChangeRequestGetPayload<{
  include: typeof WITH_DETAILS;
}>;
type EmployeeWithShifts = RequestWithDetails['employee'];

const CONTRACT_DETAILS = {
  versions: { include: VERSION_DETAILS },
} as const satisfies Prisma.ContractInclude;
type ContractWithDetails = Prisma.ContractGetPayload<{ include: typeof CONTRACT_DETAILS }>;

/** What the contract changes of the requests name: the contracts by id, and the names by id. */
interface ContractReferences {
  readonly contracts: ReadonlyMap<string, ContractWithDetails>;
  readonly allowanceTypeNames: NameById;
}

function listProposedTerms(change: ContractChange | null): SaveContractTermsDto[] {
  if (change === null) {
    return [];
  }
  return 'contract' in change ? [change.contract] : 'appendix' in change ? [change.appendix] : [];
}

/** The names of departments, positions and shifts by id. */
type NameById = ReadonlyMap<string, string>;

const NAMED_FIELDS: ReadonlySet<ProfileChangeField> = new Set([
  'departmentId',
  'positionId',
  'shiftId',
]);

/** The fields a request may not clear, so a stored null is left out. */
const REQUIRED_TEXT_FIELDS = [
  ...WORK_FIELDS,
  ...SHIFT_FIELDS,
  'startDate',
  'priorDefiniteTerms',
] as const;

export function findShiftOn(employee: EmployeeWithShifts, day: string) {
  return employee.shiftAssignments.find(({ effectiveFrom }) => formatDay(effectiveFrom) <= day);
}

function isGender(value: string): value is Gender {
  return Object.values<string>(Gender).includes(value);
}

@Injectable()
export class ProfileChangeRequestQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly files: FileService,
  ) {}

  async listOwnRequests(
    query: ListProfileChangeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const employeeId = await this.requireOwnEmployeeId(user);
    return this.listRequests({ employeeId }, query, false);
  }

  async listAllRequests(
    query: ListProfileChangeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const where: Prisma.ProfileChangeRequestWhereInput = {
      employeeId:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'employees', ['full_name', 'code'], query.q) },
    };
    return this.listRequests(where, query, await getApprover(this.prisma, user));
  }

  private async listRequests(
    scope: Prisma.ProfileChangeRequestWhereInput,
    query: ListProfileChangeRequestsQueryDto,
    approver: Approver | false,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const where: Prisma.ProfileChangeRequestWhereInput = {
      ...scope,
      status: { in: query.status },
      createdAt: toMomentFilter(query),
    };
    const [requests, total] = await Promise.all([
      this.prisma.profileChangeRequest.findMany({
        where,
        include: WITH_DETAILS,
        // PENDING sorts first in the enum.
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [
          { status: 'asc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.profileChangeRequest.count({ where }),
    ]);
    return Paged.of(await this.toProfileChangeRequestDtos(requests, approver), total, query);
  }

  async createOwnDownloadLink(
    id: string,
    documentId: string,
    user: CurrentUser,
  ): Promise<DownloadLinkDto> {
    return this.createDownloadLink(id, documentId, await this.requireOwnEmployeeId(user));
  }

  /** Only while the request is pending: a decision adds the file to the profile or deletes it. */
  async createDownloadLink(
    id: string,
    documentId: string,
    employeeId?: string,
  ): Promise<DownloadLinkDto> {
    const document = await this.prisma.profileChangeDocument.findFirst({
      where: {
        id: documentId,
        request: { id, employeeId, status: ProfileChangeRequestStatus.PENDING },
      },
      include: { request: { select: { employeeId: true } } },
    });
    if (document === null) {
      throw new NotFoundException('No such document');
    }
    const url = await this.files.createDownloadUrl(
      getDocumentKey(document.request.employeeId, document.documentId ?? document.id),
      document.fileName,
    );
    return { url, expiresAt: getExpiry() };
  }

  async createOwnContractSignedCopyLink(id: string, user: CurrentUser): Promise<DownloadLinkDto> {
    return this.createContractSignedCopyLink(id, await this.requireOwnEmployeeId(user));
  }

  /** Only while the request is pending: a decision adds the signed copy to the contract or deletes it. */
  async createContractSignedCopyLink(id: string, employeeId?: string): Promise<DownloadLinkDto> {
    const request = await this.prisma.profileChangeRequest.findFirst({
      where: { id, employeeId, status: ProfileChangeRequestStatus.PENDING },
      select: { employeeId: true, proposedValues: true },
    });
    const signedCopy =
      request === null
        ? null
        : getProposedSignedCopy(readContractChange(request.proposedValues, this.cipher));
    if (request === null || signedCopy === null) {
      throw new NotFoundException('No such signed copy');
    }
    const url = await this.files.createDownloadUrl(
      getSignedCopyKey(request.employeeId, signedCopy.fileId),
      signedCopy.fileName,
    );
    return { url, expiresAt: getExpiry() };
  }

  async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await findOwnEmployeeId(this.prisma, user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  readCurrent(employee: EmployeeWithShifts): ProfileChangeValues {
    return {
      code: employee.code,
      fullName: employee.fullName,
      workEmail: employee.workEmail,
      departmentId: employee.departmentId,
      positionId: employee.positionId,
      ...readPersonalDetails(employee, this.cipher),
      startDate: formatDay(employee.startDate),
      officialStartDate: formatOptionalDay(employee.officialStartDate),
      priorDefiniteTerms: String(employee.priorDefiniteTerms),
      shiftId: findShiftOn(employee, getToday())?.shiftId ?? null,
      shiftEffectiveFrom: null,
    };
  }

  readStoredValues(stored: Prisma.JsonValue): ProfileChange {
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
      return {};
    }
    // undefined: not in the request; null: cleared.
    const read = (field: ProfileChangeField): string | null | undefined => {
      const value = stored[field];
      if (value === undefined) {
        return undefined;
      }
      if (typeof value !== 'string') {
        return null;
      }
      return ENCRYPTED_FIELDS.has(field) ? this.cipher.decrypt(value) : value;
    };
    const gender = read('gender');
    const officialStartDate = read('officialStartDate');
    const personal = pickPersonalDetails({
      dateOfBirth: read('dateOfBirth'),
      gender: gender !== undefined && gender !== null && isGender(gender) ? gender : undefined,
      phone: read('phone'),
      address: read('address'),
      nationalIdNumber: read('nationalIdNumber'),
      nationalIdIssueDate: read('nationalIdIssueDate'),
      nationalIdIssuePlace: read('nationalIdIssuePlace'),
      bankName: read('bankName'),
      bankAccountNumber: read('bankAccountNumber'),
      bankAccountHolder: read('bankAccountHolder'),
    });
    const required: ProfileChange = {};
    for (const field of REQUIRED_TEXT_FIELDS) {
      const value = read(field);
      if (value !== undefined && value !== null) {
        Object.assign(required, { [field]: value });
      }
    }
    return {
      ...personal,
      ...required,
      ...(officialStartDate === undefined ? {} : { officialStartDate }),
    };
  }

  async toProfileChangeRequestDto(
    request: RequestWithDetails,
    approver: Approver | false,
  ): Promise<ProfileChangeRequestDto> {
    const [dto] = await this.toProfileChangeRequestDtos([request], approver);
    return dto;
  }

  private async toProfileChangeRequestDtos(
    requests: readonly RequestWithDetails[],
    approver: Approver | false,
  ): Promise<ProfileChangeRequestDto[]> {
    const proposals = requests.map((request) => this.readStoredValues(request.proposedValues));
    const changes = requests.map((request) =>
      readContractChange(request.proposedValues, this.cipher),
    );
    const [names, references] = await Promise.all([
      this.findNames(proposals),
      this.findContractReferences(changes),
    ]);
    return requests.map((request, index) => ({
      ...this.toDto(request, proposals[index], names, approver),
      contractChange: this.toContractChangeDto(request, changes[index], references),
      taxInsuranceChange: this.toTaxInsuranceChangeDto(request),
    }));
  }

  private async findNames(proposals: readonly ProfileChange[]): Promise<NameById> {
    const find = async (
      field: 'departmentId' | 'positionId' | 'shiftId',
      read: (ids: string[]) => Promise<{ id: string; name: string }[]>,
    ) => {
      const ids = proposals.flatMap((proposed) => proposed[field] ?? []);
      return ids.length === 0 ? [] : read(ids);
    };
    const select = { id: true, name: true } as const;
    const rows = await Promise.all([
      find('departmentId', (ids) =>
        this.prisma.department.findMany({ where: { id: { in: ids } }, select }),
      ),
      find('positionId', (ids) =>
        this.prisma.position.findMany({ where: { id: { in: ids } }, select }),
      ),
      find('shiftId', (ids) => this.prisma.shift.findMany({ where: { id: { in: ids } }, select })),
    ]);
    return new Map(rows.flat().map(({ id, name }) => [id, name]));
  }

  private async findContractReferences(
    changes: readonly (ContractChange | null)[],
  ): Promise<ContractReferences> {
    const contractIds = changes.flatMap((change) =>
      change !== null && 'contractId' in change ? [change.contractId] : [],
    );
    const typeIds = changes
      .flatMap(listProposedTerms)
      .flatMap(({ allowances }) => allowances.map(({ allowanceTypeId }) => allowanceTypeId));
    const [contracts, types] = await Promise.all([
      contractIds.length === 0
        ? []
        : this.prisma.contract.findMany({
            where: { id: { in: contractIds } },
            include: CONTRACT_DETAILS,
          }),
      typeIds.length === 0
        ? []
        : this.prisma.allowanceType.findMany({
            where: { id: { in: typeIds } },
            select: { id: true, name: true },
          }),
    ]);
    return {
      contracts: new Map(contracts.map((contract) => [contract.id, contract])),
      allowanceTypeNames: new Map(types.map(({ id, name }) => [id, name])),
    };
  }

  private toTaxInsuranceChangeDto(request: RequestWithDetails): ProposedTaxInsuranceDto | null {
    const change = readTaxInsuranceChange(request.proposedValues, this.cipher);
    if (change === null) {
      return null;
    }
    const isPending = request.status === ProfileChangeRequestStatus.PENDING;
    const current = request.employee.taxInsurance.find(
      ({ fromMonth }) => fromMonth <= change.fromMonth,
    );
    const salary = current?.insuranceSalary ?? null;
    return {
      fromMonth: change.fromMonth,
      dependants: change.dependants,
      insuranceSalary: change.insuranceSalary,
      currentDependants: isPending ? (current?.dependants ?? 0) : null,
      currentInsuranceSalary: isPending && salary !== null ? this.cipher.decrypt(salary) : null,
    };
  }

  private toContractChangeDto(
    request: RequestWithDetails,
    change: ContractChange | null,
    { contracts, allowanceTypeNames }: ContractReferences,
  ): ProfileContractChangeDto | null {
    if (change === null) {
      return null;
    }
    const nameTerms = ({ jobTitle, salary, allowances }: SaveContractTermsDto) => ({
      jobTitle,
      salary,
      allowances: allowances.map(({ allowanceTypeId, amount }) => ({
        allowanceTypeId,
        allowanceTypeName: allowanceTypeNames.get(allowanceTypeId) ?? '',
        amount,
      })),
    });
    const contractId = 'contractId' in change ? change.contractId : null;
    const appendixId = 'appendixId' in change ? change.appendixId : null;
    const contract = contractId === null ? undefined : contracts.get(contractId);
    const form = 'contract' in change ? change.contract : null;
    const appendix = 'appendix' in change ? change.appendix : null;
    const signedCopy = getProposedSignedCopy(change);
    const isPending = request.status === ProfileChangeRequestStatus.PENDING;
    const isOfContract = change.action === 'UPDATE_CONTRACT' || change.action === 'DELETE_CONTRACT';
    const isOfAppendix = change.action === 'UPDATE_APPENDIX' || change.action === 'DELETE_APPENDIX';
    const ownVersion = contract?.versions.find(({ sequence }) => sequence === 0);
    const appendixVersion = contract?.versions.find(({ id }) => id === appendixId);
    return {
      action: change.action,
      contractId,
      appendixId,
      contractNumber: contract?.number ?? form?.number ?? null,
      currentContract:
        isPending && isOfContract && contract !== undefined && ownVersion !== undefined
          ? {
              number: contract.number,
              type: contract.type,
              startDate: formatDay(contract.startDate),
              endDate: formatOptionalDay(contract.endDate),
              probationJobGroup: contract.probationJobGroup,
              legalException: contract.legalException,
              ...readContractTerms(ownVersion, this.cipher),
            }
          : null,
      proposedContract:
        form === null
          ? null
          : {
              number: form.number,
              type: form.type,
              startDate: form.startDate,
              endDate: form.endDate,
              probationJobGroup: form.probationJobGroup,
              legalException: form.legalException,
              ...nameTerms(form),
            },
      currentAppendix:
        isPending && isOfAppendix && appendixVersion !== undefined
          ? {
              effectiveFrom: formatDay(appendixVersion.effectiveFrom),
              otherTerms: appendixVersion.otherTerms,
              ...readContractTerms(appendixVersion, this.cipher),
            }
          : null,
      proposedAppendix:
        appendix === null
          ? null
          : {
              effectiveFrom: appendix.effectiveFrom,
              otherTerms: appendix.otherTerms,
              ...nameTerms(appendix),
            },
      signedCopy:
        signedCopy === null
          ? null
          : { fileName: signedCopy.fileName, sizeBytes: signedCopy.sizeBytes },
    };
  }

  private toDto(
    request: RequestWithDetails,
    proposed: ProfileChange,
    names: NameById,
    approver: Approver | false,
  ): Omit<ProfileChangeRequestDto, 'contractChange' | 'taxInsuranceChange'> {
    const { employee } = request;
    const current: ProfileChangeValues = {
      ...this.readCurrent(employee),
      departmentId: employee.department.name,
      positionId: employee.position.name,
      shiftId: findShiftOn(employee, getToday())?.shift.name ?? null,
    };
    const isPending = request.status === ProfileChangeRequestStatus.PENDING;
    const changes = listGivenFields(proposed).map((field): ProfileChangeDto => {
      const value = proposed[field] ?? null;
      return {
        field,
        currentValue: isPending ? current[field] : null,
        proposedValue:
          value !== null && NAMED_FIELDS.has(field) ? (names.get(value) ?? null) : value,
      };
    });
    return {
      id: request.id,
      employeeId: request.employeeId,
      employeeCode: request.employee.code,
      employeeName: request.employee.fullName,
      status: request.status,
      changes,
      documents: request.documents.map(({ id, action, type, fileName, sizeBytes }) => ({
        id,
        action,
        type,
        fileName,
        sizeBytes,
      })),
      rejectionReason: request.rejectionReason,
      createdAt: request.createdAt.toISOString(),
      decidedAt: request.decidedAt?.toISOString() ?? null,
      selfApproved: request.selfApproved,
      canDecide: approver !== false && isPending && canApprove(approver, request.employeeId),
    };
  }
}
