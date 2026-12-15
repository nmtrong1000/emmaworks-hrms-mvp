import { randomInt } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role, type StaffRole } from '@api/common/auth/role';
import {
  type AuditChange,
  AuditLogService,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { getStartOfDay, getStartOfNextDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { Prisma } from '@api/generated/prisma/client';
import type { UserAccount } from '@api/generated/prisma/client';
import {
  AccountStatus,
  AuditAction,
  AuditEntityType,
  type Language,
} from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import type { AuditLogEntryDto, ListAuditLogQueryDto } from './dto/audit-log-entry.dto';
import type { ListUserAccountsQueryDto, UserAccountDto } from './dto/user-account.dto';
import { UserAlreadyExistsError, UserDirectory } from './adapter/user-directory';

/** Days a temporary password is valid: tempPasswordValidity in infra/lib/auth.ts. */
export const TEMPORARY_PASSWORD_VALID_DAYS = 7;

// No look-alike characters (0/O, 1/l/I), so the password can be typed from the email.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const LENGTH = 12;

function pick(characters: string): string {
  return characters[randomInt(characters.length)];
}

/** A random password that meets the user pool policy (NFR-15). */
export function generateTemporaryPassword(): string {
  const all = UPPER + LOWER + DIGITS;
  const characters = [pick(UPPER), pick(LOWER), pick(DIGITS)];
  while (characters.length < LENGTH) {
    characters.push(pick(all));
  }
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [characters[index], characters[other]] = [characters[other], characters[index]];
  }
  return characters.join('');
}

export interface InvitationInput {
  readonly email: string;
  readonly role: Role;
  readonly language: Language;
  /** Required for HR and Employee, null for Admin. */
  readonly employeeId: string | null;
}

/** What another module needs to know about the account of an employee. */
export interface EmployeeAccount {
  readonly id: string;
  readonly role: Role;
  readonly status: AccountStatus;
}

/** Where another module sends an email to a user (NFR-23). */
export interface AccountContact {
  readonly accountId: string;
  readonly email: string;
  readonly language: Language;
  /** Null for Admin. */
  readonly employeeId: string | null;
}

function toUserAccountDto(account: UserAccount): UserAccountDto {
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

/** The account fields the audit log records. */
function toAuditSnapshot(account: UserAccount) {
  return {
    email: account.email,
    role: account.role,
    status: account.status,
    language: account.language,
    employeeId: account.employeeId,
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

/** The logged-in HR user as the one who approves requests and changes employee records. */
export interface Approver {
  /** For the audit log; null without an account. */
  readonly accountId: string | null;
  /** Their own employee profile; null for Admin. */
  readonly employeeId: string | null;
  readonly isOnlyActiveHr: boolean;
}

/**
 * The one place that says whose records an HR user may act on: approving a request, or
 * changing attendance, a shift or documents. Another employee's always; their own only as the only
 * active HR user, which the audit log marks as self-approved.
 */
export function canApprove(approver: Approver, employeeId: string): boolean {
  return !isSelfApproval(approver, employeeId) || approver.isOnlyActiveHr;
}

/** True when the approver acts on their own record; the audit log marks it as self-approved. */
export function isSelfApproval(approver: Approver, employeeId: string): boolean {
  return employeeId === approver.employeeId;
}

/**
 * User accounts and roles, and the audit log view.
 * Cognito is changed first, then the database: a failure in between leaves the user no more
 * access than the database says, and repeating the action completes it.
 */
@Injectable()
export class AdministrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly directory: UserDirectory,
    private readonly auditLog: AuditLogService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
  ) {}

  /** The account id of the logged-in user, for the audit log; null if they have none. */
  async getActorAccountId(user: CurrentUser): Promise<string | null> {
    const account = await this.prisma.userAccount.findUnique({
      where: { cognitoSub: user.id },
      select: { id: true },
    });
    return account?.id ?? null;
  }

  /** The employee profile id of the logged-in user; null for Admin or without an account. */
  async getEmployeeIdOf(user: CurrentUser): Promise<string | null> {
    const account = await this.prisma.userAccount.findUnique({
      where: { cognitoSub: user.id },
      select: { employeeId: true },
    });
    return account?.employeeId ?? null;
  }

  async list(query: ListUserAccountsQueryDto): Promise<Paged<UserAccountDto>> {
    const where: Prisma.UserAccountWhereInput = {
      role: query.role,
      status: query.status,
      ...(query.q === undefined ? {} : { email: { contains: query.q, mode: 'insensitive' } }),
    };
    const [accounts, total] = await Promise.all([
      this.prisma.userAccount.findMany({
        where,
        orderBy: { email: 'asc' },
        ...getPageWindow(query),
      }),
      this.prisma.userAccount.count({ where }),
    ]);
    return Paged.of(accounts.map(toUserAccountDto), total, query);
  }

  /** Creates the Cognito user and the account, then emails the invitation. */
  async invite(input: InvitationInput, actor: CurrentUser): Promise<UserAccountDto> {
    const email = input.email.trim().toLowerCase();
    if ((input.role === Role.ADMIN) !== (input.employeeId === null)) {
      throw new Error('An Admin account has no employee profile; others have exactly one');
    }
    if (await this.isEmailTaken(email)) {
      throw new ConflictException('The email already has an account');
    }
    const actorAccountId = await this.getActorAccountId(actor);
    const temporaryPassword = generateTemporaryPassword();
    const sub = await this.directory
      .createUser(email, temporaryPassword, input.role)
      .catch((error: unknown) => {
        throw error instanceof UserAlreadyExistsError
          ? new ConflictException('The email already has a Cognito user')
          : error;
      });

    const account = await this.prisma
      .$transaction(async (client) => {
        const created = await client.userAccount.create({
          data: {
            cognitoSub: sub,
            email,
            role: input.role,
            language: input.language,
            employeeId: input.employeeId,
          },
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.USER_ACCOUNT,
          entityId: created.id,
          employeeId: created.employeeId,
          changes: listChanges(null, toAuditSnapshot(created)),
        });
        return created;
      })
      .catch(async (error: unknown) => {
        // Without the account the Cognito user could never be managed: remove it again.
        await this.directory.deleteUser(sub);
        const isUniqueViolation =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        throw isUniqueViolation ? new ConflictException('The account exists already') : error;
      });

    await this.sendInvitation(account, temporaryPassword);
    return toUserAccountDto(account);
  }

  /** A new temporary password and a new invitation email, while the user has not logged in. */
  async resendInvitation(id: string, actor: CurrentUser): Promise<UserAccountDto> {
    const account = await this.findAccount(id);
    if (account.status !== AccountStatus.ACTIVE) {
      throw new BusinessException(
        AdministrationErrorCode.ACCOUNT_NOT_ACTIVE,
        'Only an active account can be invited again',
      );
    }
    if (!(await this.directory.isInvitationPending(account.cognitoSub))) {
      throw new BusinessException(
        AdministrationErrorCode.INVITATION_ACCEPTED,
        'The user has already set their own password',
      );
    }
    const temporaryPassword = generateTemporaryPassword();
    await this.directory.setTemporaryPassword(account.cognitoSub, temporaryPassword);
    // Recorded without the password: who sent the invitation again, and when.
    const actorAccountId = await this.getActorAccountId(actor);
    await this.prisma.$transaction((client) =>
      this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.USER_ACCOUNT,
        entityId: account.id,
        employeeId: account.employeeId,
        changes: [{ field: 'invitation', old: null, new: null }],
      }),
    );
    await this.sendInvitation(account, temporaryPassword);
    return toUserAccountDto(account);
  }

  /** Moves a user between HR and Employee; applies when their token is renewed (NFR-09). */
  async changeRole(id: string, role: StaffRole, actor: CurrentUser): Promise<UserAccountDto> {
    const account = await this.findAccount(id);
    this.refuseOwnAccount(account, actor);
    if (account.status === AccountStatus.CLOSED) {
      throw new BusinessException(
        AdministrationErrorCode.ACCOUNT_CLOSED,
        'The account of a resigned employee cannot change',
      );
    }
    if (account.role === Role.ADMIN) {
      throw new BusinessException(
        AdministrationErrorCode.ROLE_CHANGE_NOT_ALLOWED,
        'A role changes only between HR and Employee',
      );
    }
    if (account.role === role) {
      return toUserAccountDto(account);
    }
    await this.directory.changeRole(account.cognitoSub, account.role, role);
    return this.update(account, { role }, await this.getActorAccountId(actor));
  }

  /** The user cannot log in again and loses access within 1 hour (NFR-09). */
  async deactivate(id: string, actor: CurrentUser): Promise<UserAccountDto> {
    const account = await this.findAccount(id);
    this.refuseOwnAccount(account, actor);
    if (account.status !== AccountStatus.ACTIVE) {
      return toUserAccountDto(account);
    }
    await this.directory.disableUser(account.cognitoSub);
    return this.update(
      account,
      { status: AccountStatus.DEACTIVATED },
      await this.getActorAccountId(actor),
    );
  }

  /** Activates a deactivated account again, except the account of a resigned employee. */
  async activate(id: string, actor: CurrentUser): Promise<UserAccountDto> {
    const account = await this.findAccount(id);
    if (account.status === AccountStatus.CLOSED) {
      throw new BusinessException(
        AdministrationErrorCode.ACCOUNT_CLOSED,
        'The account of a resigned employee cannot be activated',
      );
    }
    if (account.status === AccountStatus.ACTIVE) {
      return toUserAccountDto(account);
    }
    await this.directory.enableUser(account.cognitoSub);
    return this.update(
      account,
      { status: AccountStatus.ACTIVE },
      await this.getActorAccountId(actor),
    );
  }

  /** The accounts of these employees, by employee id. */
  async findByEmployeeIds(employeeIds: readonly string[]): Promise<Map<string, EmployeeAccount>> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: { in: [...employeeIds] } },
      select: { id: true, role: true, status: true, employeeId: true },
    });
    return new Map(
      accounts.flatMap(({ employeeId, ...account }) =>
        employeeId === null ? [] : [[employeeId, account]],
      ),
    );
  }

  /** Ids of the employees that have an account. */
  async listLinkedEmployeeIds(): Promise<string[]> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: { not: null } },
      select: { employeeId: true },
    });
    return accounts.flatMap(({ employeeId }) => employeeId ?? []);
  }

  /**
   * Who to tell about a new request of an employee: the users who may approve it by
   * `canApprove`, except the requester, who knows already.
   */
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

  /** True when the logged-in user is the only active HR user: they approve their own requests. */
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

  /** The active account of an employee, to email them; null without one. */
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

  /** The employee and email of each account, to show who acted on a request. */
  async findAccountOwners(
    accountIds: readonly string[],
  ): Promise<Map<string, { employeeId: string | null; email: string }>> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { id: { in: [...accountIds] } },
      select: { id: true, employeeId: true, email: true },
    });
    return new Map(accounts.map(({ id, ...owner }) => [id, owner]));
  }

  /** True if an account, other than the one of `exceptEmployeeId`, uses this email. */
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

  /** Called by Employees when the employee resigns: the account is deactivated for good. */
  async closeForEmployee(employeeId: string, actorAccountId: string | null): Promise<void> {
    const account = await this.prisma.userAccount.findUnique({ where: { employeeId } });
    if (account === null || account.status === AccountStatus.CLOSED) {
      return;
    }
    await this.directory.disableUser(account.cognitoSub);
    await this.update(account, { status: AccountStatus.CLOSED }, actorAccountId);
  }

  /** Called by Employees when HR changes the work email: the login email follows. */
  async changeEmailForEmployee(
    employeeId: string,
    email: string,
    actorAccountId: string | null,
  ): Promise<void> {
    const account = await this.prisma.userAccount.findUnique({ where: { employeeId } });
    const normalized = email.trim().toLowerCase();
    if (account === null || account.email === normalized) {
      return;
    }
    await this.directory.changeEmail(account.cognitoSub, normalized);
    await this.update(account, { email: normalized }, actorAccountId);
  }

  /** Called by the clean-up job: deletes the Cognito users and the accounts. */
  async deleteForEmployees(employeeIds: readonly string[]): Promise<void> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: { in: [...employeeIds] } },
      select: { id: true, cognitoSub: true, employeeId: true },
    });
    // Cognito has no bulk delete: one call per user, fewer than 100 users in all.
    for (const account of accounts) {
      await this.directory.deleteUser(account.cognitoSub);
    }
    await this.prisma.$transaction(async (client) => {
      await client.userAccount.deleteMany({ where: { id: { in: accounts.map(({ id }) => id) } } });
      await this.auditLog.recordMany(
        client,
        accounts.map((account) => ({
          actorAccountId: null,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.USER_ACCOUNT,
          entityId: account.id,
          employeeId: account.employeeId,
          changes: [],
        })),
      );
    });
  }

  /** The audit log for Admin; employee profile values are left out. */
  async listAuditLog(query: ListAuditLogQueryDto): Promise<Paged<AuditLogEntryDto>> {
    const where: Prisma.AuditLogEntryWhereInput = {
      actorAccountId: query.actorAccountId,
      createdAt: {
        ...(query.from === undefined ? {} : { gte: getStartOfDay(query.from) }),
        ...(query.to === undefined ? {} : { lt: getStartOfNextDay(query.to) }),
      },
    };
    const [entries, total] = await Promise.all([
      this.prisma.auditLogEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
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

  private async findAccount(id: string): Promise<UserAccount> {
    const account = await this.prisma.userAccount.findUnique({ where: { id } });
    if (account === null) {
      throw new NotFoundException('No such user account');
    }
    return account;
  }

  private refuseOwnAccount(account: UserAccount, actor: CurrentUser): void {
    if (account.cognitoSub === actor.id) {
      throw new BusinessException(
        AdministrationErrorCode.OWN_ACCOUNT,
        'Admin cannot deactivate or change their own account',
      );
    }
  }

  private async update(
    account: UserAccount,
    data: Partial<Pick<UserAccount, 'role' | 'status' | 'email'>>,
    actorAccountId: string | null,
  ): Promise<UserAccountDto> {
    return this.prisma.$transaction(async (client) => {
      const updated = await client.userAccount.update({ where: { id: account.id }, data });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.USER_ACCOUNT,
        entityId: account.id,
        employeeId: account.employeeId,
        changes: listChanges(toAuditSnapshot(account), toAuditSnapshot(updated)),
      });
      return toUserAccountDto(updated);
    });
  }

  private async sendInvitation(account: UserAccount, temporaryPassword: string): Promise<void> {
    try {
      await this.mail.sendInvitation({
        to: account.email,
        language: account.language,
        role: account.role,
        temporaryPassword,
        validDays: TEMPORARY_PASSWORD_VALID_DAYS,
      });
    } catch (error) {
      // Only the error name: SES messages can quote the recipient's address.
      this.logger.writeLogEntry('error', {
        module: 'administration',
        event: 'invitation.not_sent',
        message: 'The invitation email could not be sent',
        fields: {
          userAccountId: account.id,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
      });
      throw new BusinessException(
        AdministrationErrorCode.INVITATION_NOT_SENT,
        'The account was created but the invitation email could not be sent',
      );
    }
  }
}
