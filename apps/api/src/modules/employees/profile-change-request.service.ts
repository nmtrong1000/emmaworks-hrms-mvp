import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { parseDay } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation, isUniqueViolationOn } from '@api/common/database/prisma-errors';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { Prisma } from '@api/generated/prisma/client';
import type { ProfileChangeRequest } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ProfileChangeRequestStatus,
} from '@api/generated/prisma/enums';
import {
  type AccountContact,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.queries';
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
  keepChangedDetails,
  listGivenFields,
  maskAuditChanges,
  toEmployeeColumns,
} from '@api/modules/employees/helpers/personal-details';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import {
  ProfileChangeRequestQueries,
  WITH_EMPLOYEE,
  RequestWithEmployee,
} from './profile-change-request.queries';
import { EmployeesQueries } from './employees.queries';

@Injectable()
export class ProfileChangeRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly auditLog: AuditLogService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
    private readonly administrationQueries: AdministrationQueries,
    private readonly profileChangeRequestQueries: ProfileChangeRequestQueries,
    private readonly employeesQueries: EmployeesQueries,
  ) {}

  async submitRequest(
    input: CreateProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.profileChangeRequestQueries.requireOwnEmployeeId(user);
    const employee = await this.prisma.employee.findUniqueOrThrow({ where: { id: employeeId } });
    const current = this.profileChangeRequestQueries.readCurrent(employee);
    const change = keepChangedDetails(current, input);
    if (
      change.startDate !== undefined ||
      change.contractType !== undefined ||
      change.officialStartDate !== undefined
    ) {
      if (user.role !== Role.HR) {
        throw new BusinessException(
          EmployeesErrorCode.CHANGE_REQUEST_CONTRACT_HR_ONLY,
          'Only HR asks to change their own contract',
        );
      }
      // Refuses an official start that does not fit, before HR decides.
      this.toContractColumns(current, change);
    }
    if (Object.keys(change).length === 0) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_EMPTY,
        'The request changes nothing',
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
    const actorAccountId = await this.administrationQueries.getActorAccountId(user);
    const request = await this.prisma
      .$transaction(async (client) => {
        const created = await client.profileChangeRequest.create({
          data: { employeeId, proposedValues: this.toStoredValues(change) },
          include: WITH_EMPLOYEE,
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
          ],
        });
        return created;
      })
      .catch((error: unknown) => {
        // Another submit by the same employee won the race (the partial unique index).
        if (isUniqueViolation(error)) {
          throw new BusinessException(
            EmployeesErrorCode.CHANGE_REQUEST_PENDING_EXISTS,
            'You already have a pending profile change request',
          );
        }
        throw error;
      });
    await this.notifyApprovers(request, Object.keys(change));
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(request, current, false);
  }

  async cancelRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.profileChangeRequestQueries.requireOwnEmployeeId(user);
    const request = await this.findRequest(id);
    if (request.employeeId !== employeeId) {
      throw new NotFoundException('No such request');
    }
    const actorAccountId = await this.administrationQueries.getActorAccountId(user);
    const cancelled = await this.prisma.$transaction(async (client) => {
      const updated = await this.closeRequest(client, request, {
        status: ProfileChangeRequestStatus.CANCELLED,
      });
      await this.recordStatusChange(client, request, updated, actorAccountId, []);
      return updated;
    });
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(cancelled, null, false);
  }

  async approveRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const approver = await this.administrationQueries.getApprover(user);
    const request = await this.findRequest(id);
    this.refuseUndecidable(request, approver);
    const current = this.profileChangeRequestQueries.readCurrent(request.employee);
    const change = this.profileChangeRequestQueries.readStoredValues(request.proposedValues);
    const after = { ...current, ...change };
    // The profile may have changed since the request was sent.
    await this.employeesQueries.checkNationalId(request.employeeId, current, after);
    const selfApproved = isSelfApproval(approver, request.employeeId);
    const approved = await this.prisma
      .$transaction(async (client) => {
        const updated = await this.closeRequest(client, request, {
          status: ProfileChangeRequestStatus.APPROVED,
          decidedByAccountId: approver.accountId,
          decidedAt: new Date(),
          selfApproved,
        });
        await client.employee.update({
          where: { id: request.employeeId },
          // The contract is checked again: the profile may have changed since the request was sent.
          data: {
            ...toEmployeeColumns(change, this.cipher),
            ...this.toContractColumns(current, change),
          },
        });
        await this.auditLog.record(client, {
          actorAccountId: approver.accountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: request.employeeId,
          employeeId: request.employeeId,
          changes: this.listProposedChanges(current, change),
        });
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
        throw error;
      });
    if (!selfApproved) {
      await this.notifyRequester(approved, null);
    }
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(approved, null, approver);
  }

  async rejectRequest(
    id: string,
    input: RejectProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const approver = await this.administrationQueries.getApprover(user);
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
    if (!isSelfApproval(approver, request.employeeId)) {
      await this.notifyRequester(rejected, input.reason);
    }
    return this.profileChangeRequestQueries.toProfileChangeRequestDto(rejected, null, approver);
  }

  /** Sets the status, only if the request is still pending: two HR users may decide at once. */
  private async closeRequest(
    client: Prisma.TransactionClient,
    request: RequestWithEmployee,
    data: Prisma.ProfileChangeRequestUncheckedUpdateInput,
  ): Promise<RequestWithEmployee> {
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
      include: WITH_EMPLOYEE,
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
        EmployeesErrorCode.CHANGE_REQUEST_OWN,
        'Another active HR user decides on your request',
      );
    }
  }

  private async findRequest(id: string): Promise<RequestWithEmployee> {
    const request = await this.prisma.profileChangeRequest.findUnique({
      where: { id },
      include: WITH_EMPLOYEE,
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
    request: RequestWithEmployee,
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
