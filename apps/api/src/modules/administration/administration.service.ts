import { randomInt } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { ROLES, type Role, type StaffRole } from '@api/common/auth/role';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';
import { PrismaService } from '@api/common/database/prisma.service';
import { parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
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
import type { UserAccountDto } from './dto/user-account.dto';
import { UserAlreadyExistsError, UserDirectory } from './adapter/user-directory';
import { AdministrationQueries, toUserAccountDto } from './administration.queries';

/** Days a temporary password is valid; must match the user pool's setting. */
export const TEMPORARY_PASSWORD_VALID_DAYS = 7;

// No look-alike characters (0/O, 1/l/I), so the password can be typed from the email.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const LENGTH = 12;

function pick(characters: string): string {
  return characters[randomInt(characters.length)];
}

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
  readonly employeeId: string | null;
}

function toAuditSnapshot(account: UserAccount) {
  return {
    email: account.email,
    role: account.role,
    status: account.status,
    language: account.language,
    employeeId: account.employeeId,
  };
}

/**
 * Cognito is changed first, then the database: a failure in between leaves the user no more access
 * than the database says, and repeating the action completes it.
 */

@Injectable()
export class AdministrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly directory: UserDirectory,
    private readonly auditLog: AuditLogService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
    private readonly administrationQueries: AdministrationQueries,
  ) {}

  async invite(input: InvitationInput, actor: CurrentUser): Promise<UserAccountDto> {
    const email = input.email.trim().toLowerCase();
    if ((input.role === ROLES.ADMIN) !== (input.employeeId === null)) {
      throw new Error('An Admin account has no employee profile; others have exactly one');
    }
    if (await this.administrationQueries.isEmailTaken(email)) {
      throw new ConflictException('The email already has an account');
    }
    const actorAccountId = await findAccountId(this.prisma, actor);
    const temporaryPassword = generateTemporaryPassword();
    const sub = await this.directory
      .createUser(email, temporaryPassword, input.role)
      .catch((error: unknown) => {
        throw error instanceof UserAlreadyExistsError
          ? new ConflictException('The email already has a Cognito user')
          : error;
      });

    const account = await this.prisma
      .transaction(async () => {
        const created = await this.prisma.userAccount.create({
          data: {
            cognitoSub: sub,
            email,
            role: input.role,
            language: input.language,
            employeeId: input.employeeId,
          },
        });
        await this.auditLog.record({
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
    const actorAccountId = await findAccountId(this.prisma, actor);
    await this.prisma.transaction(() =>
      this.auditLog.record({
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

  /** Whether an active user still has to set their own password; false when Cognito cannot tell. */
  async isInvitationPending(id: string): Promise<boolean> {
    const account = await this.findAccount(id);
    if (account.status !== AccountStatus.ACTIVE) {
      return false;
    }
    try {
      return await this.directory.isInvitationPending(account.cognitoSub);
    } catch (error) {
      this.logger.writeLogEntry('warn', {
        module: 'administration',
        event: 'invitation.status_unknown',
        message: 'The state of the invitation could not be read',
        fields: {
          userAccountId: id,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
      });
      return false;
    }
  }

  /** Moves a user between Employee, HR and Manager; applies when their token is renewed. */
  async changeRole(id: string, role: StaffRole, actor: CurrentUser): Promise<UserAccountDto> {
    const account = await this.findAccount(id);
    this.refuseOwnAccount(account, actor);
    if (account.status === AccountStatus.CLOSED) {
      throw new BusinessException(
        AdministrationErrorCode.ACCOUNT_CLOSED,
        'The account of a resigned employee cannot change',
      );
    }
    if (account.role === ROLES.ADMIN) {
      throw new BusinessException(
        AdministrationErrorCode.ROLE_CHANGE_NOT_ALLOWED,
        'The role of an Admin does not change',
      );
    }
    if (account.role === role) {
      return toUserAccountDto(account);
    }
    return this.update(account, { role }, await findAccountId(this.prisma, actor), () =>
      this.directory.changeRole(account.cognitoSub, account.role, role),
    );
  }

  /** The user cannot log in again and loses access within 1 hour. */
  async deactivate(id: string, actor: CurrentUser): Promise<UserAccountDto> {
    const account = await this.findAccount(id);
    this.refuseOwnAccount(account, actor);
    if (account.status !== AccountStatus.ACTIVE) {
      return toUserAccountDto(account);
    }
    return this.update(
      account,
      { status: AccountStatus.DEACTIVATED },
      await findAccountId(this.prisma, actor),
      () => this.directory.disableUser(account.cognitoSub),
    );
  }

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
      await findAccountId(this.prisma, actor),
    );
  }

  async closeForEmployee(employeeId: string, actorAccountId: string | null): Promise<void> {
    const account = await this.prisma.userAccount.findUnique({ where: { employeeId } });
    if (account === null || account.status === AccountStatus.CLOSED) {
      return;
    }
    await this.update(account, { status: AccountStatus.CLOSED }, actorAccountId, () =>
      this.directory.disableUser(account.cognitoSub),
    );
  }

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

  async deleteForEmployees(employeeIds: readonly string[]): Promise<void> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: { in: [...employeeIds] } },
      select: { id: true, cognitoSub: true, employeeId: true },
    });
    // Cognito has no bulk delete: one call per user, fewer than 100 users in all.
    for (const account of accounts) {
      await this.directory.deleteUser(account.cognitoSub);
    }
    await this.prisma.transaction(async () => {
      await this.prisma.userAccount.deleteMany({
        where: { id: { in: accounts.map(({ id }) => id) } },
      });
      await this.auditLog.recordMany(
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

  async markApprovalReminderSent(accountId: string, day: string): Promise<void> {
    await this.prisma.userAccount.update({
      where: { id: accountId },
      data: { approvalReminderSentOn: parseDay(day) },
    });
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

  private async refuseLastManager(account: UserAccount): Promise<void> {
    if (account.role !== ROLES.MANAGER || account.status !== AccountStatus.ACTIVE) {
      return;
    }
    await takeLock(this.prisma, LockArea.MANAGERS);
    const others = await this.prisma.userAccount.count({
      where: { role: ROLES.MANAGER, status: AccountStatus.ACTIVE, id: { not: account.id } },
    });
    if (others === 0) {
      throw new BusinessException(
        AdministrationErrorCode.LAST_MANAGER,
        'Another user must be a Manager first',
      );
    }
  }

  private async update(
    account: UserAccount,
    data: Partial<Pick<UserAccount, 'role' | 'status' | 'email'>>,
    actorAccountId: string | null,
    changeDirectory?: () => Promise<void>,
  ): Promise<UserAccountDto> {
    return this.prisma.transaction(async () => {
      if (data.role !== undefined || data.status !== undefined) {
        await this.refuseLastManager(account);
      }
      await changeDirectory?.();
      const updated = await this.prisma.userAccount.update({ where: { id: account.id }, data });
      await this.auditLog.record({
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
