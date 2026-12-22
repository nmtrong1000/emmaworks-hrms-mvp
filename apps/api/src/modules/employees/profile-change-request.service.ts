import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, canApprove, isSelfApproval } from '@api/common/auth/approver';
import { findAccountId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { hasHrPermissions } from '@api/common/auth/role';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { getToday, parseDay } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  isForeignKeyViolation,
  isUniqueViolation,
  isUniqueViolationOn,
} from '@api/common/database/prisma-errors';
import { FileService } from '@api/common/files/file.service';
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
import type { CreateDocumentDto } from './dto/employee-document.dto';
import type {
  CreateProfileChangeRequestDto,
  ProfileChangeRequestDto,
  RejectProfileChangeRequestDto,
} from './dto/profile-change-request.dto';
import { EmployeesErrorCode } from './employees.errors';
import { resolveOfficialStart } from '@api/modules/employees/helpers/contract';
import {
  ENCRYPTED_FIELDS,
  type ProfileChange,
  type ProfileChangeValues,
  isPersonalField,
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
import { getDocumentKey } from './employee-document.queries';
import { EmployeeDocumentService, type KeptFile } from './employee-document.service';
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
    private readonly files: FileService,
    private readonly administration: AdministrationService,
    private readonly documents: EmployeeDocumentService,
    private readonly shifts: ShiftAssignmentService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly profileChangeRequestQueries: ProfileChangeRequestQueries,
    private readonly employeesQueries: EmployeesQueries,
  ) {}

  async submitRequest(
    input: CreateProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.profileChangeRequestQueries.requireOwnEmployeeId(user);
    const employee = await this.prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
      include: WITH_DETAILS.employee.include,
    });
    const current = this.profileChangeRequestQueries.readCurrent(employee);
    const { shift, addDocuments = [], deleteDocumentIds = [] } = input;
    const change = { ...keepChangedDetails(current, input) };
    if (
      shift !== undefined &&
      findShiftOn(employee, shift.effectiveFrom)?.shiftId !== shift.shiftId
    ) {
      Object.assign(change, { shiftId: shift.shiftId, shiftEffectiveFrom: shift.effectiveFrom });
    }
    const changesDocuments = addDocuments.length + deleteDocumentIds.length > 0;
    const onlyPersonal = listGivenFields(change).every((field) => isPersonalField(field));
    if (!hasHrPermissions(user.role) && (changesDocuments || !onlyPersonal)) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_FIELD_NOT_ALLOWED,
        'An Employee asks to change only their personal details',
      );
    }
    if (Object.keys(change).length === 0 && !changesDocuments) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_EMPTY,
        'The request changes nothing',
      );
    }
    // Refuses an official start that does not fit, before a Manager decides.
    this.toContractColumns(current, change);
    if (change.shiftEffectiveFrom !== undefined && change.shiftEffectiveFrom !== null) {
      refusePastShiftDate(change.shiftEffectiveFrom);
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
    const added = await this.keepUploads(employeeId, addDocuments);
    const request = await this.prisma
      .$transaction(async (client) => {
        const created = await client.profileChangeRequest.create({
          data: {
            employeeId,
            proposedValues: this.toStoredValues(change),
            documents: {
              create: [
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
          include: WITH_DETAILS,
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.PROFILE_CHANGE_REQUEST,
          entityId: created.id,
          employeeId,
          changes: [
            { field: 'status', old: null, new: created.status },
            ...this.listProposedChanges(current, change),
            ...added.map(({ fileName }) => ({ field: 'document', old: null, new: fileName })),
            ...deleted.map(({ fileName }) => ({ field: 'document', old: fileName, new: null })),
          ],
        });
        return created;
      })
      .catch(async (error: unknown) => {
        // No request points at the files, so they would never be shown or deleted.
        await this.deleteFiles(employeeId, added);
        // Another submit by the same employee won the race (the partial unique index).
        if (isUniqueViolation(error)) {
          throw new BusinessException(
            EmployeesErrorCode.CHANGE_REQUEST_PENDING_EXISTS,
            'You already have a pending profile change request',
          );
        }
        throw error;
      });
    await this.notifyApprovers(request, [
      ...Object.keys(change),
      ...(changesDocuments ? ['documents'] : []),
    ]);
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(request, false);
  }

  async cancelRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.profileChangeRequestQueries.requireOwnEmployeeId(user);
    const request = await this.findRequest(id);
    if (request.employeeId !== employeeId) {
      throw new NotFoundException('No such request');
    }
    const actorAccountId = await findAccountId(this.prisma, user);
    const cancelled = await this.prisma.$transaction(async (client) => {
      const updated = await this.closeRequest(client, request, {
        status: ProfileChangeRequestStatus.CANCELLED,
      });
      await this.recordStatusChange(client, request, updated, actorAccountId, []);
      return updated;
    });
    await this.deleteFilesAfterDecision(request, ProfileChangeDocumentAction.ADD);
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
    const contractColumns = this.toContractColumns(current, change);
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
      .$transaction(async (client) => {
        const updated = await this.closeRequest(client, request, {
          status: ProfileChangeRequestStatus.APPROVED,
          decidedByAccountId: approver.accountId,
          decidedAt: new Date(),
          selfApproved,
        });
        await this.applyChange(
          client,
          request.employeeId,
          current,
          change,
          contractColumns,
          approver.accountId,
        );
        for (const document of request.documents) {
          if (document.action === ProfileChangeDocumentAction.ADD) {
            await this.documents.addDocument(
              client,
              request.employeeId,
              document,
              approver.accountId,
            );
          }
        }
        for (const document of deleted) {
          await this.documents.removeDocument(client, document, approver.accountId);
        }
        await this.recordStatusChange(client, request, updated, approver.accountId, [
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
    await this.deleteFilesAfterDecision(request, ProfileChangeDocumentAction.DELETE);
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
    const rejected = await this.prisma.$transaction(async (client) => {
      const updated = await this.closeRequest(client, request, {
        status: ProfileChangeRequestStatus.REJECTED,
        rejectionReason: input.reason,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
      });
      await this.recordStatusChange(client, request, updated, approver.accountId, [
        { field: 'rejectionReason', old: null, new: input.reason },
      ]);
      return updated;
    });
    await this.deleteFilesAfterDecision(request, ProfileChangeDocumentAction.ADD);
    if (!isSelfApproval(approver, request.employeeId)) {
      await this.notifyRequester(rejected, input.reason);
    }
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(rejected, approver);
  }

  /** A shift approved after its first day starts today; earlier days keep the old one. */
  private async applyChange(
    client: Prisma.TransactionClient,
    employeeId: string,
    current: ProfileChangeValues,
    change: ProfileChange,
    contractColumns: Prisma.EmployeeUncheckedUpdateInput,
    actorAccountId: string | null,
  ): Promise<void> {
    const { shiftId, shiftEffectiveFrom, ...profileChange } = change;
    if (listGivenFields(profileChange).length > 0) {
      await client.employee.update({
        where: { id: employeeId },
        data: {
          code: change.code,
          fullName: change.fullName,
          workEmail: change.workEmail,
          departmentId: change.departmentId,
          positionId: change.positionId,
          ...toEmployeeColumns(change, this.cipher),
          ...contractColumns,
        },
      });
      await this.auditLog.record(client, {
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
      await this.shifts.saveAssignment(
        client,
        employeeId,
        { shiftId, effectiveFrom },
        actorAccountId,
      );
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

  /** Keeps every file or none. */
  private async keepUploads(
    employeeId: string,
    inputs: readonly CreateDocumentDto[],
  ): Promise<KeptFile[]> {
    const kept: KeptFile[] = [];
    try {
      for (const input of inputs) {
        kept.push(await this.documents.keepUpload(employeeId, input));
      }
    } catch (error) {
      await this.deleteFiles(employeeId, kept);
      throw error;
    }
    return kept;
  }

  private async deleteFiles(
    employeeId: string,
    files: readonly { readonly id: string }[],
  ): Promise<void> {
    for (const { id } of files) {
      await this.files.deleteFile(getDocumentKey(employeeId, id));
    }
  }

  /** A failed delete is logged: the decision stands, and the file goes with the profile. */
  private async deleteFilesAfterDecision(
    request: RequestWithDetails,
    action: ProfileChangeDocumentAction,
  ): Promise<void> {
    const files = request.documents
      .filter((document) => document.action === action)
      .map((document) => ({ id: document.documentId ?? document.id }));
    try {
      await this.deleteFiles(request.employeeId, files);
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
    client: Prisma.TransactionClient,
    request: RequestWithDetails,
    data: Prisma.ProfileChangeRequestUncheckedUpdateInput,
  ): Promise<RequestWithDetails> {
    const { count } = await client.profileChangeRequest.updateMany({
      where: { id: request.id, status: ProfileChangeRequestStatus.PENDING },
      data,
    });
    if (count === 0) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    }
    return client.profileChangeRequest.findUniqueOrThrow({
      where: { id: request.id },
      include: WITH_DETAILS,
    });
  }

  private async recordStatusChange(
    client: Prisma.TransactionClient,
    before: ProfileChangeRequest,
    after: ProfileChangeRequest,
    actorAccountId: string | null,
    more: readonly AuditChange[],
  ): Promise<void> {
    await this.auditLog.record(client, {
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

  private toContractColumns(
    current: ProfileChangeValues,
    change: ProfileChange,
  ): Prisma.EmployeeUncheckedUpdateInput {
    if (
      change.startDate === undefined &&
      change.contractType === undefined &&
      change.officialStartDate === undefined
    ) {
      return {};
    }
    const startDate = change.startDate ?? current.startDate;
    const officialStartDate = resolveOfficialStart({
      startDate,
      contractType: change.contractType ?? current.contractType,
      officialStartDate: change.officialStartDate,
      before: current,
    });
    return {
      startDate: parseDay(startDate),
      contractType: change.contractType,
      officialStartDate: officialStartDate === null ? null : parseDay(officialStartDate),
    };
  }

  private toStoredValues(change: ProfileChange): Prisma.InputJsonObject {
    const stored: Record<string, string | null> = {};
    for (const field of listGivenFields(change)) {
      const value = change[field] ?? null;
      stored[field] =
        value !== null && ENCRYPTED_FIELDS.has(field) ? this.cipher.encrypt(value) : value;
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

  /** A failed email is logged; the request stays. */
  private async notifyApprovers(
    request: RequestWithDetails,
    fields: readonly string[],
  ): Promise<void> {
    const approvers = await this.administrationQueries.listApproverContacts(request.employeeId);
    for (const approver of approvers) {
      await this.sendSafely(approver, 'profile_change.submitted_mail_failed', () =>
        this.mail.sendProfileChangeSubmitted({
          to: approver.email,
          language: approver.language,
          employeeName: request.employee.fullName,
          employeeCode: request.employee.code,
          fields,
        }),
      );
    }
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
