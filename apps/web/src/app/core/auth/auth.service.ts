import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthError, AuthErrorCode, toAuthError } from './auth-error';
import { CognitoClient, SIGN_IN_STEPS, type Session, type SignInStep } from './cognito-client';
import { type Role, getRoleFromGroups } from './role';

export interface AuthUser {
  readonly email: string;
  readonly role: Role;
}

export type SignInResult = Exclude<SignInStep, 'OTHER'>;

function toUser(session: Session | null): AuthUser | null {
  if (session === null || typeof session.idToken.email !== 'string') {
    return null;
  }
  const role = getRoleFromGroups(session.idToken.groups);
  return role === null ? null : { email: session.idToken.email, role };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly cognito = inject(CognitoClient);
  private readonly currentUser = signal<AuthUser | null>(null);
  private readonly newPasswordPending = signal(false);
  private readonly lastSignInEmail = signal('');

  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);
  readonly isNewPasswordPending = this.newPasswordPending.asReadonly();
  /** The email of the last login, which the new password page belongs to. */
  readonly signInEmail = this.lastSignInEmail.asReadonly();

  async restore(): Promise<void> {
    // A session that cannot be renewed (refresh token expired or revoked) means logged out.
    const session = await this.cognito.fetchSession().catch(() => null);
    const user = toUser(session);
    if (session !== null && user === null) {
      // Tokens without exactly one role are of no use; clear them so a new login can start.
      await this.cognito.signOut().catch(() => undefined);
    }
    this.currentUser.set(user);
  }

  async signIn(email: string, password: string): Promise<SignInResult> {
    this.lastSignInEmail.set(email);
    return this.finish(() => this.cognito.signIn(email, password));
  }

  async setNewPassword(password: string): Promise<SignInResult> {
    return this.finish(() => this.cognito.setNewPassword(password));
  }

  async requestPasswordReset(email: string): Promise<void> {
    await this.cognito.requestPasswordReset(email).catch((error: unknown) => {
      throw toAuthError(error);
    });
  }

  async confirmPasswordReset(email: string, code: string, password: string): Promise<void> {
    await this.cognito.confirmPasswordReset(email, code, password).catch((error: unknown) => {
      throw toAuthError(error);
    });
  }

  /**
   * A renewed token carries the user's current groups, so a role change reaches the menu and the
   * guards together with the API.
   */
  async getAccessToken(): Promise<string | null> {
    const session = await this.cognito.fetchSession().catch(() => null);
    if (session === null) {
      return null;
    }
    const user = toUser(session);
    if (user === null) {
      await this.signOut();
      return null;
    }
    const current = this.currentUser();
    if (current?.email !== user.email || current.role !== user.role) {
      this.currentUser.set(user);
    }
    return session.accessToken;
  }

  /** Ends the session on this device. The user is logged out here even if Cognito cannot be reached. */
  async signOut(): Promise<void> {
    this.currentUser.set(null);
    this.newPasswordPending.set(false);
    await this.cognito.signOut().catch(() => undefined);
  }

  private async finish(call: () => Promise<SignInStep>): Promise<SignInResult> {
    let step: SignInStep;
    try {
      step = await call();
    } catch (error: unknown) {
      throw toAuthError(error);
    }
    if (step === SIGN_IN_STEPS.NEW_PASSWORD_REQUIRED) {
      this.newPasswordPending.set(true);
      return SIGN_IN_STEPS.NEW_PASSWORD_REQUIRED;
    }
    this.newPasswordPending.set(false);
    if (step !== SIGN_IN_STEPS.DONE) {
      await this.signOut();
      throw new AuthError(AuthErrorCode.UNKNOWN);
    }
    const user = toUser(await this.cognito.fetchSession().catch(() => null));
    if (user === null) {
      await this.signOut();
      throw new AuthError(AuthErrorCode.NO_ROLE);
    }
    this.currentUser.set(user);
    return SIGN_IN_STEPS.DONE;
  }
}
