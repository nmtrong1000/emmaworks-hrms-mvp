import { Inject, Injectable } from '@nestjs/common';
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminGetUserCommand,
  AdminRemoveUserFromGroupCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';
import { GROUP_BY_ROLE, type Role } from '@api/common/auth/role';

/** Thrown by createUser when the email already has a Cognito user. */
export class UserAlreadyExistsError extends Error {}

/**
 * The user accounts in Cognito (ADR 0006). Every call after createUser names the user by its
 * `sub`, which stays the same when the email changes. A fake replaces it in tests.
 */
export abstract class UserDirectory {
  /** Creates the user with a temporary password and no Cognito email; returns its `sub`. */
  abstract createUser(email: string, temporaryPassword: string, role: Role): Promise<string>;
  abstract changeRole(sub: string, from: Role, to: Role): Promise<void>;
  /** Disables the user and revokes its refresh tokens (NFR-09). */
  abstract disableUser(sub: string): Promise<void>;
  abstract enableUser(sub: string): Promise<void>;
  abstract changeEmail(sub: string, email: string): Promise<void>;
  abstract setTemporaryPassword(sub: string, temporaryPassword: string): Promise<void>;
  /** True while the user has not set their own password yet. */
  abstract isInvitationPending(sub: string): Promise<boolean>;
  /** Deletes the user; a user that no longer exists is not an error. */
  abstract deleteUser(sub: string): Promise<void>;
}

@Injectable()
export class CognitoUserDirectory extends UserDirectory {
  private readonly client = new CognitoIdentityProviderClient({});
  private readonly userPoolId: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super();
    this.userPoolId = config.cognitoUserPoolId;
  }

  async createUser(email: string, temporaryPassword: string, role: Role): Promise<string> {
    const result = await this.client
      .send(
        new AdminCreateUserCommand({
          UserPoolId: this.userPoolId,
          Username: email,
          TemporaryPassword: temporaryPassword,
          // The Mail Service sends the invitation, not Cognito (ADR 0006).
          MessageAction: 'SUPPRESS',
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'email_verified', Value: 'true' },
          ],
        }),
      )
      .catch((error: unknown) => {
        throw error instanceof UsernameExistsException ? new UserAlreadyExistsError() : error;
      });
    const sub = result.User?.Attributes?.find((attribute) => attribute.Name === 'sub')?.Value;
    if (sub === undefined) {
      throw new Error('Cognito created a user without a sub');
    }
    await this.client.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: this.userPoolId,
        Username: sub,
        GroupName: GROUP_BY_ROLE[role],
      }),
    );
    return sub;
  }

  async changeRole(sub: string, from: Role, to: Role): Promise<void> {
    await this.client.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: this.userPoolId,
        Username: sub,
        GroupName: GROUP_BY_ROLE[to],
      }),
    );
    await this.client.send(
      new AdminRemoveUserFromGroupCommand({
        UserPoolId: this.userPoolId,
        Username: sub,
        GroupName: GROUP_BY_ROLE[from],
      }),
    );
  }

  async disableUser(sub: string): Promise<void> {
    await this.client.send(
      new AdminDisableUserCommand({ UserPoolId: this.userPoolId, Username: sub }),
    );
    await this.client.send(
      new AdminUserGlobalSignOutCommand({ UserPoolId: this.userPoolId, Username: sub }),
    );
  }

  async enableUser(sub: string): Promise<void> {
    await this.client.send(
      new AdminEnableUserCommand({ UserPoolId: this.userPoolId, Username: sub }),
    );
  }

  async changeEmail(sub: string, email: string): Promise<void> {
    await this.client.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId: this.userPoolId,
        Username: sub,
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'true' },
        ],
      }),
    );
  }

  async setTemporaryPassword(sub: string, temporaryPassword: string): Promise<void> {
    await this.client.send(
      new AdminSetUserPasswordCommand({
        UserPoolId: this.userPoolId,
        Username: sub,
        Password: temporaryPassword,
        Permanent: false,
      }),
    );
  }

  async isInvitationPending(sub: string): Promise<boolean> {
    const user = await this.client.send(
      new AdminGetUserCommand({ UserPoolId: this.userPoolId, Username: sub }),
    );
    return user.UserStatus === 'FORCE_CHANGE_PASSWORD';
  }

  async deleteUser(sub: string): Promise<void> {
    await this.client
      .send(new AdminDeleteUserCommand({ UserPoolId: this.userPoolId, Username: sub }))
      .catch((error: unknown) => {
        if (!(error instanceof UserNotFoundException)) {
          throw error;
        }
      });
  }
}
