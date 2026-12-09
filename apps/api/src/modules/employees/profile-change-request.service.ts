import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation, isUniqueViolationOn } from '@api/common/database/prisma-errors';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { Prisma } from '@api/generated/prisma/client';
import type { ProfileChangeRequest } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  Gender,
  ProfileChangeRequestStatus,
} from '@api/generated/prisma/enums';
import {
  type AccountContact,
  AdministrationService,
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
import {
  ENCRYPTED_FIELDS,
  type PersonalDetails,
  type PersonalDetailsChange,
  type PersonalField,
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

/** Who is asking, and what they may do (BRD 3). */
interface Decider {
  readonly accountId: string | null;
  readonly employeeId: string | null;
  readonly isOnlyActiveHr: boolean;
}

function notPending(): BusinessException {
  return new BusinessException(
    EmployeesErrorCode.CHANGE_REQUEST_NOT_PENDING,
    'The request is no longer pending',
  );
}

function pendingExists(): BusinessException {
  return new BusinessException(
    EmployeesErrorCode.CHANGE_REQUEST_PENDING_EXISTS,
    'You already have a pending profile change request',
  );
}

function nationalIdTaken(): BusinessException {
  return new BusinessException(
    EmployeesErrorCode.NATIONAL_ID_TAKEN,
    'Another employee has this national ID number',
  );
}

function isGender(value: string): value is Gender {
  return Object.values<string>(Gender).includes(value);
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'UnknownError';
}

/**
 * Profile change requests (BRD 4.1): an employee asks to change their personal details; an HR
 * user approves, and the values go on the profile at once, or rejects with a reason.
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
    const current = readPersonalDetails(employee, this.cipher);
    const change = keepChangedDetails(current, pickPersonalDetails(input));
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
      throw pendingExists();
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
          throw pendingExists();
        }
        throw error;
      });
    await this.notifyApprovers(request, Object.keys(change), actorAccountId);
    return this.toDto(request, current, false);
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
    return this.toDto(cancelled, null, false);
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
    return this.listRequests(where, query, await this.getDecider(user));
  }

  async approveRequest(id: string, user: CurrentUser): Promise<ProfileChangeRequestDto> {
    const decider = await this.getDecider(user);
    const request = await this.findRequest(id);
    this.refuseUndecidable(request, decider);
    const current = readPersonalDetails(request.employee, this.cipher);
    const change = this.readStoredValues(request.proposedValues);
    const after = { ...current, ...change };
    // The profile may have changed since the request was sent.
    await this.employees.checkNationalId(request.employeeId, current, after);
    const selfApproved = request.employeeId === decider.employeeId;
    const approved = await this.prisma
      .$transaction(async (client) => {
        const updated = await this.closeRequest(client, request, {
          status: ProfileChangeRequestStatus.APPROVED,
          decidedByAccountId: decider.accountId,
          decidedAt: new Date(),
          selfApproved,
        });
        await client.employee.update({
          where: { id: request.employeeId },
          data: toEmployeeColumns(change, this.cipher),
        });
        await this.auditLog.record(client, {
          actorAccountId: decider.accountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: request.employeeId,
          employeeId: request.employeeId,
          changes: this.listProposedChanges(current, change),
        });
        await this.recordStatusChange(client, request, updated, decider.accountId, [
          { field: 'selfApproved', old: false, new: selfApproved },
        ]);
        return updated;
      })
      .catch((error: unknown) => {
        if (isUniqueViolationOn(error, 'national_id_index')) {
          throw nationalIdTaken();
        }
        throw error;
      });
    if (!selfApproved) {
      await this.notifyRequester(approved, null);
    }
    return this.toDto(approved, null, decider);
  }

  async rejectRequest(
    id: string,
    input: RejectProfileChangeRequestDto,
    user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    const decider = await this.getDecider(user);
    const request = await this.findRequest(id);
    this.refuseUndecidable(request, decider);
    const rejected = await this.prisma.$transaction(async (client) => {
      const updated = await this.closeRequest(client, request, {
        status: ProfileChangeRequestStatus.REJECTED,
        rejectionReason: input.reason,
        decidedByAccountId: decider.accountId,
        decidedAt: new Date(),
      });
      await this.recordStatusChange(client, request, updated, decider.accountId, [
        { field: 'rejectionReason', old: null, new: input.reason },
      ]);
      return updated;
    });
    if (request.employeeId !== decider.employeeId) {
      await this.notifyRequester(rejected, input.reason);
    }
    return this.toDto(rejected, null, decider);
  }

  private async listRequests(
    where: Prisma.ProfileChangeRequestWhereInput,
    query: ListProfileChangeRequestsQueryDto,
    decider: Decider | false,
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
      this.toDto(
        request,
        request.status === ProfileChangeRequestStatus.PENDING
          ? readPersonalDetails(request.employee, this.cipher)
          : null,
        decider,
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
      throw notPending();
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

  /** HR decides on a pending request; on their own only as the only active HR user (BRD 3). */
  private refuseUndecidable(request: ProfileChangeRequest, decider: Decider): void {
    if (request.status !== ProfileChangeRequestStatus.PENDING) {
      throw notPending();
    }
    if (request.employeeId === decider.employeeId && !decider.isOnlyActiveHr) {
      throw new BusinessException(
        EmployeesErrorCode.CHANGE_REQUEST_OWN,
        'Another active HR user decides on your request',
      );
    }
  }

  private async getDecider(user: CurrentUser): Promise<Decider> {
    const [accountId, employeeId, isOnlyActiveHr] = await Promise.all([
      this.administration.getActorAccountId(user),
      this.administration.getEmployeeIdOf(user),
      this.administration.isOnlyActiveHr(user),
    ]);
    return { accountId, employeeId, isOnlyActiveHr };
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
  private toStoredValues(change: PersonalDetailsChange): Prisma.InputJsonObject {
    const stored: Record<string, string | null> = {};
    for (const field of listGivenFields(change)) {
      const value = change[field] ?? null;
      stored[field] =
        value !== null && ENCRYPTED_FIELDS.has(field) ? this.cipher.encrypt(value) : value;
    }
    return stored;
  }

  private readStoredValues(stored: Prisma.JsonValue): PersonalDetailsChange {
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
      return {};
    }
    // undefined: not in the request; null: cleared.
    const read = (field: PersonalField): string | null | undefined => {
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
    return pickPersonalDetails({
      dateOfBirth: read('dateOfBirth'),
      gender:
        gender === undefined ? undefined : gender !== null && isGender(gender) ? gender : null,
      phone: read('phone'),
      address: read('address'),
      nationalIdNumber: read('nationalIdNumber'),
      nationalIdIssueDate: read('nationalIdIssueDate'),
      nationalIdIssuePlace: read('nationalIdIssuePlace'),
      bankName: read('bankName'),
      bankAccountNumber: read('bankAccountNumber'),
      bankAccountHolder: read('bankAccountHolder'),
    });
  }

  /** The proposed changes for the audit log, the numbers masked (BRD 5.6). */
  private listProposedChanges(
    current: PersonalDetails,
    change: PersonalDetailsChange,
  ): AuditChange[] {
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
   * @param decider the HR user looking, to say whether they may decide; false for the requester.
   */
  private toDto(
    request: RequestWithEmployee,
    current: PersonalDetails | null,
    decider: Decider | false,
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
      canDecide:
        decider !== false &&
        isPending &&
        (request.employeeId !== decider.employeeId || decider.isOnlyActiveHr),
    };
  }

  /**
   * Emails the HR users who can approve (BRD 5.5): not the requester, so the only HR user gets
   * no email about their own request. A failed email is logged; the request stays.
   */
  private async notifyApprovers(
    request: RequestWithEmployee,
    fields: readonly string[],
    requesterAccountId: string | null,
  ): Promise<void> {
    const approvers = (await this.administration.listActiveHrContacts()).filter(
      (contact) => contact.accountId !== requesterAccountId,
    );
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
        fields: { accountId: recipient.accountId, errorName: errorName(error) },
      });
    }
  }
}
