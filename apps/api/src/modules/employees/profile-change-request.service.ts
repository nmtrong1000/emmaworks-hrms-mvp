import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, canApprove, isSelfApproval } from '@api/common/auth/approver';
import { findAccountId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { hasHrPermissions } from '@api/common/auth/role';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay, formatOptionalDay, getToday, parseDay } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  isForeignKeyViolation,
  isUniqueViolation,
  isUniqueViolationOn,
} from '@api/common/database/prisma-errors';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { Prisma } from '@api/generated/prisma/client';
import type { EmployeeDocument, ProfileChangeRequest } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ProfileChangeDocumentAction,
  ProfileChangeRequestStatus,
} from '@api/generated/prisma/enums';
import {
  type AccountContact,
  AdministrationQueries,
} from '@api/modules/administration/administration.queries';
import type {
  CreateProfileChangeRequestDto,
  ProfileChangeRequestDto,
  ProfileChangeResultDto,
  RejectProfileChangeRequestDto,
} from './dto/profile-change-request.dto';
import { EmployeesErrorCode } from './employees.errors';
import { summarizeContracts } from '@api/common/contracts/contract-terms';
import type {
  ContractChange,
  ContractChangeInputDto,
} from '@api/modules/contracts/dto/contract-change.dto';
import { ContractService, type ProposedProfile } from '@api/modules/contracts/contract.service';
import {
  isAllowedForEmployee,
  refuseMissingIdCard,
  splitByApproval,
} from '@api/modules/employees/helpers/change-approval';
import {
  encryptContractChange,
  getProposedSignedCopy,
  readContractChange,
  toContractChange,
} from '@api/modules/employees/helpers/contract-change';
import {
  encryptTaxInsuranceChange,
  readTaxInsuranceChange,
} from '@api/modules/employees/helpers/tax-insurance-change';
import type { SaveTaxInsuranceDto } from '@api/modules/payroll/dto/tax-insurance.dto';
import { TaxInsuranceService } from '@api/modules/payroll/tax-insurance.service';
import { checkContractHistory } from '@api/modules/employees/helpers/contract-history';
import {
  CONTRACT_CHANGE_KEY,
  TAX_INSURANCE_CHANGE_KEY,
  ENCRYPTED_FIELDS,
  type ProfileChange,
  type ProfileChangeValues,
  keepChangedDetails,
  listGivenFields,
  maskAuditChanges,
  toEmployeeColumns,
} from '@api/modules/employees/helpers/personal-details';
import { AdministrationService } from '@api/modules/administration/administration.service';
import {
  ProfileChangeRequestQueries,
  WITH_DETAILS,
  type RequestWithDetails,
  findShiftOn,
} from './profile-change-request.queries';
import { EmployeeDocumentService } from './employee-document.service';
import { ShiftAssignmentService, refusePastShiftDate } from './shift-assignment.service';
import { EmployeesQueries } from './employees.queries';

@Injectable()
export class ProfileChangeRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly auditLog: AuditLogService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
    private readonly administration: AdministrationService,
    private readonly documents: EmployeeDocumentService,
    private readonly shifts: ShiftAssignmentService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly profileChangeRequestQueries: ProfileChangeRequestQueries,
    private readonly employeesQueries: EmployeesQueries,
    private readonly contracts: ContractService,
    private readonly taxInsurance: TaxInsuranceService,
  ) {}

  async submitRequest(
    input: CreateProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeResultDto> {
    const employeeId = await this.profileChangeRequestQueries.requireOwnEmployeeId(user);
    const employee = await this.prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
      include: WITH_DETAILS.employee.include,
    });
    const current = this.profileChangeRequestQueries.readCurrent(employee);
    const {
      shift,
      addDocuments = [],
      deleteDocumentIds = [],
      contractChange,
      taxInsuranceChange,
    } = input;
    const { priorDefiniteTerms, ...given } = input;
    const { atOnce, toApprove: change } = splitByApproval(
      keepChangedDetails(current, {
        ...given,
        priorDefiniteTerms: priorDefiniteTerms?.toString(),
      }),
    );
    if (
      shift !== undefined &&
      findShiftOn(employee, shift.effectiveFrom)?.shiftId !== shift.shiftId
    ) {
      Object.assign(change, { shiftId: shift.shiftId, shiftEffectiveFrom: shift.effectiveFrom });
    }
    if (
      !hasHrPermissions(user.role) &&
      (deleteDocumentIds.length > 0 ||
        contractChange !== undefined ||
        taxInsuranceChange !== undefined ||
        !isAllowedForEmployee(change, addDocuments))
    ) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_FIELD_NOT_ALLOWED,
        'An Employee asks to change only their personal details',
      );
    }
    const savesAtOnce = Object.keys(atOnce).length > 0;
    const needsApproval =
      Object.keys(change).length + addDocuments.length + deleteDocumentIds.length > 0 ||
      contractChange !== undefined ||
      taxInsuranceChange !== undefined;
    if (!needsApproval && !savesAtOnce) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_EMPTY,
        'The request changes nothing',
      );
    }
    if (!needsApproval) {
      const actorAccountId = await findAccountId(this.prisma, user);
      await this.prisma.transaction(() =>
        this.applyChange(employeeId, current, atOnce, {}, actorAccountId),
      );
      return { request: null };
    }
    refuseMissingIdCard(change, addDocuments);
    // Refuses dates that do not fit, before a Manager decides.
    this.toHistoryColumns(employee, current, change);
    if (change.shiftEffectiveFrom !== undefined && change.shiftEffectiveFrom !== null) {
      refusePastShiftDate(change.shiftEffectiveFrom);
    }
    if (taxInsuranceChange !== undefined) {
      await this.taxInsurance.refuseBeforeStart(
        taxInsuranceChange,
        change.startDate ?? formatDay(employee.startDate),
      );
    }
    const pending = await this.prisma.profileChangeRequest.findFirst({
      where: { employeeId, status: ProfileChangeRequestStatus.PENDING },
      select: { id: true },
    });
    if (pending !== null) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_PENDING_EXISTS,
        'You already have a pending profile change request',
      );
    }
    await this.employeesQueries.checkNationalId(employeeId, current, { ...current, ...change });
    await this.employeesQueries.checkWorkFields(employeeId, change);
    const deleted = await this.findOwnDocuments(employeeId, deleteDocumentIds);
    const actorAccountId = await findAccountId(this.prisma, user);
    const added = await this.documents.storeUploadedFiles(employeeId, addDocuments);
    const ownChange = await this.prepareContractChange(employeeId, contractChange, change).catch(
      async (error: unknown) => {
        await this.documents.deleteStoredFiles(employeeId, added);
        throw error;
      },
    );
    const request = await this.prisma
      .transaction(async () => {
        const created = await this.prisma.profileChangeRequest.create({
          data: {
            employeeId,
            proposedValues: this.toStoredValues(change, ownChange, taxInsuranceChange),
            documents: {
              createMany: {
                data: [
                  ...added.map((file) => ({ ...file, action: ProfileChangeDocumentAction.ADD })),
                  ...deleted.map(({ id, type, fileName, contentType, sizeBytes }) => ({
                    action: ProfileChangeDocumentAction.DELETE,
                    documentId: id,
                    type,
                    fileName,
                    contentType,
                    sizeBytes,
                  })),
                ],
              },
            },
          },
          include: WITH_DETAILS,
        });
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.PROFILE_CHANGE_REQUEST,
          entityId: created.id,
          employeeId,
          changes: [
            { field: 'status', old: null, new: created.status },
            ...this.listProposedChanges(current, change),
            ...(ownChange === null
              ? []
              : [{ field: CONTRACT_CHANGE_KEY, old: null, new: ownChange.action }]),
            ...(taxInsuranceChange === undefined
              ? []
              : [
                  {
                    field: TAX_INSURANCE_CHANGE_KEY,
                    old: null,
                    new: taxInsuranceChange.fromMonth,
                  },
                ]),
            ...added.map(({ fileName }) => ({ field: 'document', old: null, new: fileName })),
            ...deleted.map(({ fileName }) => ({ field: 'document', old: fileName, new: null })),
          ],
        });
        if (savesAtOnce) {
          await this.applyChange(employeeId, current, atOnce, {}, actorAccountId);
        }
        return created;
      })
      .catch(async (error: unknown) => {
        // No request points at the files, so they would never be shown or deleted.
        await this.documents.deleteStoredFiles(employeeId, added);
        await this.deleteProposedSignedCopy(employeeId, ownChange);
        // Another submit by the same employee won the race (the partial unique index).
        if (isUniqueViolation(error)) {
          throw new BusinessException(
            EmployeesErrorCode.CHANGE_REQUEST_PENDING_EXISTS,
            'You already have a pending profile change request',
          );
        }
        throw error;
      });
    return {
      request: await this.profileChangeRequestQueries.toProfileChangeRequestDto(request, false),
    };
  }

  async cancelRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.profileChangeRequestQueries.requireOwnEmployeeId(user);
    const request = await this.findRequest(id);
    if (request.employeeId !== employeeId) {
      throw new NotFoundException('No such request');
    }
    const actorAccountId = await findAccountId(this.prisma, user);
    const cancelled = await this.prisma.transaction(async () => {
      const updated = await this.closeRequest(request, {
        status: ProfileChangeRequestStatus.CANCELLED,
      });
      await this.recordStatusChange(request, updated, actorAccountId, []);
      return updated;
    });
    await this.deleteFilesAfterDecision(
      request,
      ProfileChangeDocumentAction.ADD,
      this.findProposedSignedCopyId(request),
    );
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(cancelled, false);
  }

  async approveRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const approver = await getApprover(this.prisma, user);
    const request = await this.findRequest(id);
    this.refuseUndecidable(request, approver);
    const current = this.profileChangeRequestQueries.readCurrent(request.employee);
    const change = this.profileChangeRequestQueries.readStoredValues(request.proposedValues);
    const after = { ...current, ...change };
    // The profile may have changed since the request was sent.
    await this.employeesQueries.checkNationalId(request.employeeId, current, after);
    await this.employeesQueries.checkWorkFields(request.employeeId, change);
    const historyColumns = this.toHistoryColumns(request.employee, current, change);
    const contractChange = readContractChange(request.proposedValues, this.cipher);
    const removedSignedCopyId =
      contractChange === null
        ? null
        : await this.contracts.checkChange(
            request.employeeId,
            contractChange,
            this.toProposedProfile(change),
          );
    const taxInsuranceChange = readTaxInsuranceChange(request.proposedValues, this.cipher);
    if (taxInsuranceChange !== null) {
      await this.taxInsurance.refuseBeforeStart(
        taxInsuranceChange,
        change.startDate ?? formatDay(request.employee.startDate),
      );
    }
    const deleted = await this.findDocumentsToDelete(request);
    // Last of all checks: a refused approval must leave the login email as it was.
    if (change.workEmail !== undefined) {
      await this.administration.changeEmailForEmployee(
        request.employeeId,
        change.workEmail,
        approver.accountId,
      );
    }
    const selfApproved = isSelfApproval(approver, request.employeeId);
    const approved = await this.prisma
      .transaction(async () => {
        const updated = await this.closeRequest(request, {
          status: ProfileChangeRequestStatus.APPROVED,
          decidedByAccountId: approver.accountId,
          decidedAt: new Date(),
          selfApproved,
        });
        await this.applyChange(
          request.employeeId,
          current,
          change,
          historyColumns,
          approver.accountId,
        );
        // After the profile, whose new values the contract is checked against.
        if (contractChange !== null) {
          await this.contracts.applyChange(request.employeeId, contractChange, approver.accountId);
        }
        if (taxInsuranceChange !== null) {
          await this.taxInsurance.applyChange(
            request.employeeId,
            taxInsuranceChange,
            approver.accountId,
          );
        }
        await this.documents.createDocumentRecords(
          request.employeeId,
          request.documents.filter(({ action }) => action === ProfileChangeDocumentAction.ADD),
          approver.accountId,
        );
        await this.documents.deleteDocumentRecords(deleted, approver.accountId);
        await this.recordStatusChange(request, updated, approver.accountId, [
          { field: 'selfApproved', old: false, new: selfApproved },
        ]);
        return updated;
      })
      .catch((error: unknown) => {
        if (isUniqueViolationOn(error, 'national_id_index')) {
          throw new BusinessException(
            EmployeesErrorCode.NATIONAL_ID_TAKEN,
            'Another employee has this national ID number',
          );
        }
        if (isUniqueViolation(error)) {
          throw new ConflictException('The employee code or work email is taken');
        }
        if (isForeignKeyViolation(error)) {
          throw new NotFoundException('No such department, position or shift');
        }
        throw error;
      });
    await this.deleteFilesAfterDecision(
      request,
      ProfileChangeDocumentAction.DELETE,
      removedSignedCopyId,
    );
    if (!selfApproved) {
      await this.notifyRequester(approved, null);
    }
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(approved, approver);
  }

  async rejectRequest(
    id: string,
    input: RejectProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const approver = await getApprover(this.prisma, user);
    const request = await this.findRequest(id);
    this.refuseUndecidable(request, approver);
    const rejected = await this.prisma.transaction(async () => {
      const updated = await this.closeRequest(request, {
        status: ProfileChangeRequestStatus.REJECTED,
        rejectionReason: input.reason,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
      });
      await this.recordStatusChange(request, updated, approver.accountId, [
        { field: 'rejectionReason', old: null, new: input.reason },
      ]);
      return updated;
    });
    await this.deleteFilesAfterDecision(
      request,
      ProfileChangeDocumentAction.ADD,
      this.findProposedSignedCopyId(request),
    );
    if (!isSelfApproval(approver, request.employeeId)) {
      await this.notifyRequester(rejected, input.reason);
    }
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(rejected, approver);
  }

  /** A shift approved after its first day starts today; earlier days keep the old one. */
  private async applyChange(
    employeeId: string,
    current: ProfileChangeValues,
    change: ProfileChange,
    historyColumns: Prisma.EmployeeUncheckedUpdateInput,
    actorAccountId: string | null,
  ): Promise<void> {
    const { shiftId, shiftEffectiveFrom, ...profileChange } = change;
    if (listGivenFields(profileChange).length > 0) {
      await this.prisma.employee.update({
        where: { id: employeeId },
        data: {
          code: change.code,
          fullName: change.fullName,
          workEmail: change.workEmail,
          departmentId: change.departmentId,
          positionId: change.positionId,
          ...toEmployeeColumns(change, this.cipher),
          ...historyColumns,
        },
      });
      await this.auditLog.record({
        actorAccountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.EMPLOYEE,
        entityId: employeeId,
        employeeId,
        changes: this.listProposedChanges(current, profileChange),
      });
    }
    if (shiftId && shiftEffectiveFrom) {
      const today = getToday();
      const effectiveFrom = shiftEffectiveFrom < today ? today : shiftEffectiveFrom;
      await this.shifts.saveAssignment(employeeId, { shiftId, effectiveFrom }, actorAccountId);
    }
  }

  private async findOwnDocuments(
    employeeId: string,
    ids: readonly string[],
  ): Promise<EmployeeDocument[]> {
    const documents = await this.prisma.employeeDocument.findMany({
      where: { id: { in: [...ids] }, employeeId },
    });
    if (documents.length < ids.length) {
      throw new NotFoundException('No such document');
    }
    return documents;
  }

  private async findDocumentsToDelete(request: RequestWithDetails): Promise<EmployeeDocument[]> {
    const ids = request.documents.flatMap(({ documentId }) => documentId ?? []);
    const documents = await this.prisma.employeeDocument.findMany({
      where: { id: { in: ids }, employeeId: request.employeeId },
    });
    if (documents.length < ids.length) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_DOCUMENT_GONE,
        'A document to delete is no longer on the profile',
      );
    }
    return documents;
  }

  /** Keeps the signed copy and checks the change now, though a Manager decides only later. */
  private async prepareContractChange(
    employeeId: string,
    input: ContractChangeInputDto | undefined,
    change: ProfileChange,
  ): Promise<ContractChange | null> {
    if (input === undefined) {
      return null;
    }
    const signedCopy =
      input.signedCopy === undefined
        ? null
        : await this.contracts.keepSignedCopy(employeeId, input.signedCopy);
    try {
      const contractChange = toContractChange(input, signedCopy);
      await this.contracts.checkChange(employeeId, contractChange, this.toProposedProfile(change));
      return contractChange;
    } catch (error) {
      if (signedCopy !== null) {
        await this.contracts.deleteSignedCopyFile(employeeId, signedCopy.fileId);
      }
      throw error;
    }
  }

  private toProposedProfile(change: ProfileChange): ProposedProfile {
    return {
      startDate: change.startDate,
      officialStartDate: change.officialStartDate,
      priorDefiniteTerms:
        change.priorDefiniteTerms === undefined ? undefined : Number(change.priorDefiniteTerms),
    };
  }

  private async deleteProposedSignedCopy(
    employeeId: string,
    change: ContractChange | null,
  ): Promise<void> {
    const signedCopy = getProposedSignedCopy(change);
    if (signedCopy !== null) {
      await this.contracts.deleteSignedCopyFile(employeeId, signedCopy.fileId);
    }
  }

  /** A failed delete is logged: the decision stands, and the file goes with the profile. */
  private async deleteFilesAfterDecision(
    request: RequestWithDetails,
    action: ProfileChangeDocumentAction,
    signedCopyFileId: string | null,
  ): Promise<void> {
    const files = request.documents
      .filter((document) => document.action === action)
      .map((document) => ({ id: document.documentId ?? document.id }));
    try {
      await this.documents.deleteStoredFiles(request.employeeId, files);
      if (signedCopyFileId !== null) {
        await this.contracts.deleteSignedCopyFile(request.employeeId, signedCopyFileId);
      }
    } catch (error) {
      this.logger.writeLogEntry('error', {
        module: 'employees',
        event: 'profile_change.file_delete_failed',
        message: 'A file of a decided profile change request could not be deleted',
        fields: {
          requestId: request.id,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
      });
    }
  }

  /** Sets the status, only if the request is still pending: two approvers may decide at once. */
  private async closeRequest(
    request: RequestWithDetails,
    data: Prisma.ProfileChangeRequestUncheckedUpdateInput,
  ): Promise<RequestWithDetails> {
    const { count } = await this.prisma.profileChangeRequest.updateMany({
      where: { id: request.id, status: ProfileChangeRequestStatus.PENDING },
      data,
    });
    if (count === 0) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    }
    return this.prisma.profileChangeRequest.findUniqueOrThrow({
      where: { id: request.id },
      include: WITH_DETAILS,
    });
  }

  private async recordStatusChange(
    before: ProfileChangeRequest,
    after: ProfileChangeRequest,
    actorAccountId: string | null,
    more: readonly AuditChange[],
  ): Promise<void> {
    await this.auditLog.record({
      actorAccountId,
      action: AuditAction.UPDATE,
      entityType: AuditEntityType.PROFILE_CHANGE_REQUEST,
      entityId: before.id,
      employeeId: before.employeeId,
      changes: [{ field: 'status', old: before.status, new: after.status }, ...more],
    });
  }

  private refuseUndecidable(request: ProfileChangeRequest, approver: Approver): void {
    if (request.status !== ProfileChangeRequestStatus.PENDING) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    }
    if (!canApprove(approver, request.employeeId)) {
      throw new BusinessException(
        isSelfApproval(approver, request.employeeId)
          ? EmployeesErrorCode.CHANGE_REQUEST_OWN
          : EmployeesErrorCode.NOT_EDITABLE,
        'A Manager decides on this request',
      );
    }
  }

  private async findRequest(id: string): Promise<RequestWithDetails> {
    const request = await this.prisma.profileChangeRequest.findUnique({
      where: { id },
      include: WITH_DETAILS,
    });
    if (request === null) {
      throw new NotFoundException('No such request');
    }
    return request;
  }

  private findProposedSignedCopyId(request: ProfileChangeRequest): string | null {
    const change = readContractChange(request.proposedValues, this.cipher);
    return getProposedSignedCopy(change)?.fileId ?? null;
  }

  private toHistoryColumns(
    employee: RequestWithDetails['employee'],
    current: ProfileChangeValues,
    change: ProfileChange,
  ): Prisma.EmployeeUncheckedUpdateInput {
    const before = {
      startDate: current.startDate,
      officialStartDate: current.officialStartDate,
      priorDefiniteTerms: Number(current.priorDefiniteTerms),
    };
    const after = {
      startDate: change.startDate ?? before.startDate,
      officialStartDate:
        change.officialStartDate === undefined
          ? before.officialStartDate
          : change.officialStartDate,
      priorDefiniteTerms:
        change.priorDefiniteTerms === undefined
          ? before.priorDefiniteTerms
          : Number(change.priorDefiniteTerms),
    };
    checkContractHistory(before, after, {
      needsFirstContract: summarizeContracts(employee, employee.contracts).needsFirstContract,
      firstContractStart: formatOptionalDay(employee.contracts.at(0)?.startDate ?? null),
    });
    return {
      startDate: parseDay(after.startDate),
      officialStartDate:
        after.officialStartDate === null ? null : parseDay(after.officialStartDate),
      priorDefiniteTerms: after.priorDefiniteTerms,
    };
  }

  private toStoredValues(
    change: ProfileChange,
    contractChange: ContractChange | null,
    taxInsuranceChange: SaveTaxInsuranceDto | undefined,
  ): Prisma.InputJsonObject {
    const stored: Record<string, string | null> = {};
    for (const field of listGivenFields(change)) {
      const value = change[field] ?? null;
      stored[field] =
        value !== null && ENCRYPTED_FIELDS.has(field) ? this.cipher.encrypt(value) : value;
    }
    if (contractChange !== null) {
      stored[CONTRACT_CHANGE_KEY] = encryptContractChange(contractChange, this.cipher);
    }
    if (taxInsuranceChange !== undefined) {
      stored[TAX_INSURANCE_CHANGE_KEY] = encryptTaxInsuranceChange(taxInsuranceChange, this.cipher);
    }
    return stored;
  }

  private listProposedChanges(current: ProfileChangeValues, change: ProfileChange): AuditChange[] {
    return maskAuditChanges(
      listGivenFields(change).map((field) => ({
        field,
        old: current[field],
        new: change[field] ?? null,
      })),
    );
  }

  private async notifyRequester(
    request: ProfileChangeRequest,
    rejectionReason: string | null,
  ): Promise<void> {
    const requester = await this.administrationQueries.findContactOfEmployee(request.employeeId);
    if (requester === null) {
      return;
    }
    await this.sendSafely(requester, 'profile_change.decided_mail_failed', () =>
      this.mail.sendProfileChangeDecided({
        to: requester.email,
        language: requester.language,
        rejectionReason,
      }),
    );
  }

  private async sendSafely(
    recipient: AccountContact,
    event: string,
    send: () => Promise<void>,
  ): Promise<void> {
    try {
      await send();
    } catch (error) {
      this.logger.writeLogEntry('error', {
        module: 'employees',
        event,
        message: 'A profile change email could not be sent',
        fields: {
          accountId: recipient.accountId,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
      });
    }
  }
}
