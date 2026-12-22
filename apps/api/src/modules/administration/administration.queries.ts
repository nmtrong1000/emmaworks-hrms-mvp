import { Injectable } from '@nestjs/common';
import { listLeaders } from '@api/common/auth/current-account';
import { ROLES } from '@api/common/auth/role';
import { type AuditChange } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { parseDay, toMomentFilter } from '@api/common/datetime/date';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { PendingRequests } from '@api/common/mail/mail.service';
import { Prisma } from '@api/generated/prisma/client';
import type { UserAccount } from '@api/generated/prisma/client';
import {
  AccountStatus,
  AuditEntityType,
  CorrectionRequestStatus,
  type Language,
  LeaveRequestStatus,
  OvertimeRequestStatus,
  ProfileChangeRequestStatus,
} from '@api/generated/prisma/enums';
import type {
  AuditLogEntryDto,
  AuditLogSortField,
  ListAuditLogQueryDto,
} from './dto/audit-log-entry.dto';
import type {
  AccountSortField,
  ListUserAccountsQueryDto,
  UserAccountDto,
} from './dto/user-account.dto';

export interface AccountContact {
  readonly accountId: string;
  readonly email: string;
  readonly language: Language;
  readonly employeeId: string | null;
}

export interface ApproverToRemind {
  readonly accountId: string;
  readonly email: string;
  readonly language: Language;
  readonly pending: PendingRequests;
}

const SORT_COLUMNS: SortColumns<AccountSortField, Prisma.UserAccountOrderByWithRelationInput> = {
  email: (direction) => ({ email: direction }),
  role: (direction) => ({ role: direction }),
  language: (direction) => ({ language: direction }),
  status: (direction) => ({ status: direction }),
};

const AUDIT_SORT_COLUMNS: SortColumns<
  AuditLogSortField,
  Prisma.AuditLogEntryOrderByWithRelationInput
> = {
  createdAt: (direction) => ({ createdAt: direction }),
  action: (direction) => ({ action: direction }),
  entityType: (direction) => ({ entityType: direction }),
};

export function toUserAccountDto(account: UserAccount): UserAccountDto {
  return {
    id: account.id,
    email: account.email,
    role: account.role,
    status: account.status,
    language: account.language,
    employeeId: account.employeeId,
    createdAt: account.createdAt.toISOString(),
  };
}

function readChanges(value: Prisma.JsonValue): AuditChange[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return [];
    }
    const field = item['field'];
    const toValue = (raw: Prisma.JsonValue | undefined) =>
      typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean' ? raw : null;
    return typeof field === 'string'
      ? [{ field, old: toValue(item['old']), new: toValue(item['new']) }]
      : [];
  });
}

@Injectable()
export class AdministrationQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListUserAccountsQueryDto): Promise<Paged<UserAccountDto>> {
    const where: Prisma.UserAccountWhereInput = {
      role: { in: query.role },
      status: { in: query.status },
      language: { in: query.language },
      OR:
        query.q === undefined
          ? undefined
          : [
              { id: { in: await findIdsByText(this.prisma, 'user_accounts', ['email'], query.q) } },
              {
                employeeId: {
                  in: await findIdsByText(this.prisma, 'employees', ['full_name'], query.q),
                },
              },
            ],
    };
    const [accounts, total] = await Promise.all([
      this.prisma.userAccount.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ email: 'asc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.userAccount.count({ where }),
    ]);
    return Paged.of(accounts.map(toUserAccountDto), total, query);
  }

  /**
   * The approvers with a pending request who were not reminded that day. HR is told of the requests
   * of Employees, a Manager of those of leaders, and of everyone when no HR user is active.
   */
  async listApproversToRemind(today: string): Promise<ApproverToRemind[]> {
    const [accounts, leaders, leave, profileChange, correction, overtime] = await Promise.all([
      this.prisma.userAccount.findMany({
        where: { role: { in: [ROLES.HR, ROLES.MANAGER] }, status: AccountStatus.ACTIVE },
        orderBy: { email: 'asc' },
      }),
      listLeaders(this.prisma),
      this.prisma.leaveRequest.findMany({
        where: { status: LeaveRequestStatus.PENDING },
        select: { employeeId: true },
      }),
      this.prisma.profileChangeRequest.findMany({
        where: { status: ProfileChangeRequestStatus.PENDING },
        select: { employeeId: true },
      }),
      this.prisma.correctionRequest.findMany({
        where: { status: CorrectionRequestStatus.PENDING },
        select: { employeeId: true },
      }),
      this.prisma.overtimeRequest.findMany({
        where: { status: OvertimeRequestStatus.PENDING },
        select: { employeeId: true },
      }),
    ]);
    const hasActiveHr = accounts.some(({ role }) => role === ROLES.HR);
    return accounts
      .filter(
        ({ approvalReminderSentOn }) =>
          approvalReminderSentOn?.getTime() !== parseDay(today).getTime(),
      )
      .map(({ id, email, language, role }) => {
        const count = (requests: readonly { employeeId: string }[]) =>
          requests.filter(({ employeeId }) =>
            leaders.has(employeeId) ? role === ROLES.MANAGER : role === ROLES.HR || !hasActiveHr,
          ).length;
        return {
          accountId: id,
          email,
          language,
          pending: {
            leave: count(leave),
            profileChange: count(profileChange),
            correction: count(correction),
            overtime: count(overtime),
          },
        };
      })
      .filter(({ pending }) => Object.values(pending).some((count) => count > 0));
  }

  async findContactOfEmployee(employeeId: string): Promise<AccountContact | null> {
    const account = await this.prisma.userAccount.findFirst({
      where: { employeeId, status: AccountStatus.ACTIVE },
      select: { id: true, email: true, language: true, employeeId: true },
    });
    if (account === null) {
      return null;
    }
    const { id, ...contact } = account;
    return { accountId: id, ...contact };
  }

  /** The active accounts of the employees, by employee. */
  async listContactsOfEmployees(
    employeeIds: readonly string[],
  ): Promise<Map<string, AccountContact>> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: { in: [...employeeIds] }, status: AccountStatus.ACTIVE },
      select: { id: true, email: true, language: true, employeeId: true },
    });
    return new Map(
      accounts.flatMap(({ id, ...contact }) =>
        contact.employeeId === null ? [] : [[contact.employeeId, { accountId: id, ...contact }]],
      ),
    );
  }

  async isEmailTaken(email: string): Promise<boolean> {
    const account = await this.prisma.userAccount.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true },
    });
    return account !== null;
  }

  async listAuditLog(query: ListAuditLogQueryDto): Promise<Paged<AuditLogEntryDto>> {
    const where: Prisma.AuditLogEntryWhereInput = {
      actorAccountId: { in: query.actorAccountId },
      employeeId: { in: query.employeeId },
      action: { in: query.action },
      entityType: { in: query.entityType },
      createdAt: toMomentFilter(query),
    };
    const [entries, total] = await Promise.all([
      this.prisma.auditLogEntry.findMany({
        where,
        orderBy: buildOrderBy(query.sort, AUDIT_SORT_COLUMNS, [
          { createdAt: 'desc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.auditLogEntry.count({ where }),
    ]);
    const actorIds = [...new Set(entries.flatMap(({ actorAccountId }) => actorAccountId ?? []))];
    const actors = await this.prisma.userAccount.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, email: true },
    });
    const emailById = new Map(actors.map(({ id, email }) => [id, email]));
    const items = entries.map((entry): AuditLogEntryDto => {
      // Admin sees names and work emails only: not profile values or file names.
      const hideValues =
        entry.entityType === AuditEntityType.EMPLOYEE ||
        entry.entityType === AuditEntityType.EMPLOYEE_DOCUMENT ||
        entry.entityType === AuditEntityType.PROFILE_CHANGE_REQUEST ||
        entry.entityType === AuditEntityType.SHIFT_ASSIGNMENT;
      return {
        id: entry.id,
        createdAt: entry.createdAt.toISOString(),
        actorAccountId: entry.actorAccountId,
        actorEmail:
          entry.actorAccountId === null ? null : (emailById.get(entry.actorAccountId) ?? null),
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        employeeId: entry.employeeId,
        changes: readChanges(entry.changes).map((change) =>
          hideValues ? { field: change.field, old: null, new: null } : change,
        ),
      };
    });
    return Paged.of(items, total, query);
  }
}
