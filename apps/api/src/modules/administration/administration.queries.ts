import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { type AuditChange } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { toMomentFilter } from '@api/common/datetime/date';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type { UserAccount } from '@api/generated/prisma/client';
import { AccountStatus, AuditEntityType, type Language } from '@api/generated/prisma/enums';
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

export interface EmployeeAccount {
  readonly id: string;
  readonly role: Role;
  readonly status: AccountStatus;
}

export interface AccountContact {
  readonly accountId: string;
  readonly email: string;
  readonly language: Language;
  readonly employeeId: string | null;
}

const ACCOUNT_OF_EMPLOYEE = { id: true, role: true, status: true, employeeId: true } as const;

function toAccountsByEmployee(
  accounts: readonly Prisma.UserAccountGetPayload<{ select: typeof ACCOUNT_OF_EMPLOYEE }>[],
): Map<string, EmployeeAccount> {
  return new Map(
    accounts.flatMap(({ employeeId, ...account }) =>
      employeeId === null ? [] : [[employeeId, account]],
    ),
  );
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

export interface Approver {
  readonly accountId: string | null;
  readonly employeeId: string | null;
  readonly isOnlyActiveHr: boolean;
}

export function canApprove(approver: Approver, employeeId: string): boolean {
  return !isSelfApproval(approver, employeeId) || approver.isOnlyActiveHr;
}

export function isSelfApproval(approver: Approver, employeeId: string): boolean {
  return employeeId === approver.employeeId;
}

@Injectable()
export class AdministrationQueries {
  constructor(private readonly prisma: PrismaService) {}

  async getActorAccountId(user: CurrentUser): Promise<string | null> {
    const account = await this.prisma.userAccount.findUnique({
      where: { cognitoSub: user.id },
      select: { id: true },
    });
    return account?.id ?? null;
  }

  async getEmployeeIdOf(user: CurrentUser): Promise<string | null> {
    const account = await this.prisma.userAccount.findUnique({
      where: { cognitoSub: user.id },
      select: { employeeId: true },
    });
    return account?.employeeId ?? null;
  }

  async list(query: ListUserAccountsQueryDto): Promise<Paged<UserAccountDto>> {
    const where: Prisma.UserAccountWhereInput = {
      role: { in: query.role },
      status: { in: query.status },
      language: { in: query.language },
      id:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'user_accounts', ['email'], query.q) },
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

  async findByEmployeeIds(employeeIds: readonly string[]): Promise<Map<string, EmployeeAccount>> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: { in: [...employeeIds] } },
      select: ACCOUNT_OF_EMPLOYEE,
    });
    return toAccountsByEmployee(accounts);
  }

  async listEmployeeAccounts(): Promise<Map<string, EmployeeAccount>> {
    return toAccountsByEmployee(
      await this.prisma.userAccount.findMany({
        where: { employeeId: { not: null } },
        select: ACCOUNT_OF_EMPLOYEE,
      }),
    );
  }

  async listApproverContacts(employeeId: string): Promise<AccountContact[]> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { role: Role.HR, status: AccountStatus.ACTIVE },
      select: { id: true, email: true, language: true, employeeId: true },
      orderBy: { email: 'asc' },
    });
    return accounts
      .map(({ id, ...contact }) => ({ accountId: id, ...contact }))
      .filter((contact) => {
        const approver: Approver = { ...contact, isOnlyActiveHr: accounts.length === 1 };
        return canApprove(approver, employeeId) && !isSelfApproval(approver, employeeId);
      });
  }

  private async isOnlyActiveHr(user: CurrentUser): Promise<boolean> {
    const hrUsers = await this.prisma.userAccount.findMany({
      where: { role: Role.HR, status: AccountStatus.ACTIVE },
      select: { cognitoSub: true },
      take: 2,
    });
    return hrUsers.length === 1 && hrUsers[0]?.cognitoSub === user.id;
  }

  async getApprover(user: CurrentUser): Promise<Approver> {
    const [accountId, employeeId, isOnlyActiveHr] = await Promise.all([
      this.getActorAccountId(user),
      this.getEmployeeIdOf(user),
      this.isOnlyActiveHr(user),
    ]);
    return { accountId, employeeId, isOnlyActiveHr };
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

  async findAccountOwners(
    accountIds: readonly string[],
  ): Promise<Map<string, { employeeId: string | null; email: string }>> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { id: { in: [...accountIds] } },
      select: { id: true, employeeId: true, email: true },
    });
    return new Map(accounts.map(({ id, ...owner }) => [id, owner]));
  }

  async isEmailTaken(email: string, exceptEmployeeId?: string): Promise<boolean> {
    const account = await this.prisma.userAccount.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { employeeId: true },
    });
    return (
      account !== null &&
      (exceptEmployeeId === undefined || account.employeeId !== exceptEmployeeId)
    );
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
