import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay, formatOptionalDay, parseDay } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation, isUniqueViolationOn } from '@api/common/database/prisma-errors';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { Prisma } from '@api/generated/prisma/client';
import type { Employee, ProfileChangeRequest } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ContractType,
  Gender,
  ProfileChangeRequestStatus,
} from '@api/generated/prisma/enums';
import {
  type AccountContact,
  AdministrationService,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import type {
  CreateProfileChangeRequestDto,
  ListProfileChangeRequestsQueryDto,
  ProfileChangeDto,
  ProfileChangeRequestDto,
  RejectProfileChangeRequestDto,
} from './dto/profile-change-request.dto';
import { EmployeesErrorCode } from './employees.errors';
import { EmployeesService } from './employees.service';
import { resolveOfficialStart } from '@api/modules/employees/helpers/contract';
import {
  ENCRYPTED_FIELDS,
  type ProfileChange,
  type ProfileChangeField,
  type ProfileChangeValues,
  keepChangedDetails,
  listGivenFields,
  maskAuditChanges,
  pickPersonalDetails,
  readPersonalDetails,
  toEmployeeColumns,
} from '@api/modules/employees/helpers/personal-details';

const WITH_EMPLOYEE = {
  employee: true,
} as const satisfies Prisma.ProfileChangeRequestInclude;

type RequestWithEmployee = Prisma.ProfileChangeRequestGetPayload<{
  include: typeof WITH_EMPLOYEE;
}>;

function isGender(value: string): value is Gender {
  return Object.values<string>(Gender).includes(value);
}

function isContractType(value: string): value is ContractType {
  return Object.values<string>(ContractType).includes(value);
}

/**
 * Profile change requests: an employee asks to change their personal details, and an HR user
 * their own contract too; an HR user approves, and the values go on the profile at once, or
 * rejects with a reason.
 */
@Injectable()
export class ProfileChangeRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
    private readonly employees: EmployeesService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
  ) {}

  async submitRequest(
    input: CreateProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    const employee = await this.prisma.employee.findUniqueOrThrow({ where: { id: employeeId } });
    const current = this.readCurrent(employee);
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
    await this.employees.checkNationalId(employeeId, current, { ...current, ...change });
    const actorAccountId = await this.administration.getActorAccountId(user);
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
    return this.toProfileChangeRequestDto(request, current, false);
  }

  async listOwnRequests(
    query: ListProfileChangeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const employeeId = await this.requireOwnEmployeeId(user);
    return this.listRequests({ employeeId, status: query.status }, query, false);
  }

  async cancelRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    const request = await this.findRequest(id);
    if (request.employeeId !== employeeId) {
      throw new NotFoundException('No such request');
    }
    const actorAccountId = await this.administration.getActorAccountId(user);
    const cancelled = await this.prisma.$transaction(async (client) => {
      const updated = await this.closeRequest(client, request, {
        status: ProfileChangeRequestStatus.CANCELLED,
      });
      await this.recordStatusChange(client, request, updated, actorAccountId, []);
      return updated;
    });
    return this.toProfileChangeRequestDto(cancelled, null, false);
  }

  /** Every request, for HR, the pending ones first. */
  async listAllRequests(
    query: ListProfileChangeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const where: Prisma.ProfileChangeRequestWhereInput = {
      status: query.status,
      ...(query.q === undefined
        ? {}
        : {
            employee: {
              OR: [
                { fullName: { contains: query.q, mode: 'insensitive' } },
                { code: { contains: query.q, mode: 'insensitive' } },
              ],
            },
          }),
    };
    return this.listRequests(where, query, await this.administration.getApprover(user));
  }

  async approveRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const approver = await this.administration.getApprover(user);
    const request = await this.findRequest(id);
    this.refuseUndecidable(request, approver);
    const current = this.readCurrent(request.employee);
    const change = this.readStoredValues(request.proposedValues);
    const after = { ...current, ...change };
    // The profile may have changed since the request was sent.
    await this.employees.checkNationalId(request.employeeId, current, after);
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
    return this.toProfileChangeRequestDto(approved, null, approver);
  }

  async rejectRequest(
    id: string,
    input: RejectProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const approver = await this.administration.getApprover(user);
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
    return this.toProfileChangeRequestDto(rejected, null, approver);
  }

  private async listRequests(
    where: Prisma.ProfileChangeRequestWhereInput,
    query: ListProfileChangeRequestsQueryDto,
    approver: Approver | false,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const [requests, total] = await Promise.all([
      this.prisma.profileChangeRequest.findMany({
        where,
        include: WITH_EMPLOYEE,
        // PENDING sorts first in the enum.
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        ...getPageWindow(query),
      }),
      this.prisma.profileChangeRequest.count({ where }),
    ]);
    const items = requests.map((request) =>
      this.toProfileChangeRequestDto(
        request,
        request.status === ProfileChangeRequestStatus.PENDING
          ? this.readCurrent(request.employee)
          : null,
        approver,
      ),
    );
    return Paged.of(items, total, query);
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

  /** HR decides on a pending request; on their own only as the only active HR user. */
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

  private async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await this.administration.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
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

  /** The values to keep in the request: the numbers encrypted, like on the profile. */
  /** The values a request can change, as they are on the profile now. */
  private readCurrent(employee: Employee): ProfileChangeValues {
    return {
      ...readPersonalDetails(employee, this.cipher),
      startDate: formatDay(employee.startDate),
      contractType: employee.contractType,
      officialStartDate: formatOptionalDay(employee.officialStartDate),
    };
  }

  /** The contract columns of a change, refused like a profile update when they do not fit. */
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

  private readStoredValues(stored: Prisma.JsonValue): ProfileChange {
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
    const startDate = read('startDate');
    const contractType = read('contractType');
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
    return {
      ...personal,
      ...(startDate === undefined || startDate === null ? {} : { startDate }),
      ...(contractType === undefined || contractType === null || !isContractType(contractType)
        ? {}
        : { contractType }),
      ...(officialStartDate === undefined ? {} : { officialStartDate }),
    };
  }

  /** The proposed changes for the audit log, the numbers masked. */
  private listProposedChanges(current: ProfileChangeValues, change: ProfileChange): AuditChange[] {
    return maskAuditChanges(
      listGivenFields(change).map((field) => ({
        field,
        old: current[field],
        new: change[field] ?? null,
      })),
    );
  }

  /**
   * @param current the profile values now, shown next to the proposed ones; null once decided.
   * @param approver the HR user looking, to say whether they may decide; false for the requester.
   */
  private toProfileChangeRequestDto(
    request: RequestWithEmployee,
    current: ProfileChangeValues | null,
    approver: Approver | false,
  ): ProfileChangeRequestDto {
    const proposed = this.readStoredValues(request.proposedValues);
    const changes = listGivenFields(proposed).map((field): ProfileChangeDto => ({
      field,
      currentValue: current === null ? null : current[field],
      proposedValue: proposed[field] ?? null,
    }));
    const isPending = request.status === ProfileChangeRequestStatus.PENDING;
    return {
      id: request.id,
      employeeId: request.employeeId,
      employeeCode: request.employee.code,
      employeeName: request.employee.fullName,
      status: request.status,
      changes,
      rejectionReason: request.rejectionReason,
      createdAt: request.createdAt.toISOString(),
      decidedAt: request.decidedAt?.toISOString() ?? null,
      selfApproved: request.selfApproved,
      canDecide: approver !== false && isPending && canApprove(approver, request.employeeId),
    };
  }

  /**
   * Emails the users who can approve, as `listApproverContacts` picks them. A failed
   * email is logged; the request stays.
   */
  private async notifyApprovers(
    request: RequestWithEmployee,
    fields: readonly string[],
  ): Promise<void> {
    const approvers = await this.administration.listApproverContacts(request.employeeId);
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
    const requester = await this.administration.findContactOfEmployee(request.employeeId);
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
