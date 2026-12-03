import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthError, AuthErrorCode, toAuthError } from './auth-error';
import { CognitoClient, type Session, type SignInStep } from './cognito-client';
import { type Role, getRoleFromGroups } from './role';

/** The logged-in user, from the ID token. */
export interface AuthUser {
  readonly email: string;
  readonly role: Role;
}

/** What a login screen does next. */
export type SignInResult = 'DONE' | 'NEW_PASSWORD_REQUIRED';

function toUser(session: Session | null): AuthUser | null {
  if (session === null || typeof session.idToken.email !== 'string') {
    return null;
  }
  const role = getRoleFromGroups(session.idToken.groups);
  return role === null ? null : { email: session.idToken.email, role };
}

/**
 * HLD C3 "Auth Service": login and password reset with Cognito; holds the user and the role.
 * Every error it throws is an AuthError.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly cognito = inject(CognitoClient);
  private readonly currentUser = signal<AuthUser | null>(null);
  private readonly newPasswordPending = signal(false);

  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);
  /** A login with a temporary password is waiting for a new password (AC-2.02). */
  readonly isNewPasswordPending = this.newPasswordPending.asReadonly();

  /** Runs once when the app starts: picks up a session kept in the cookies. */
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
   * The access token for an API request, renewed when needed; null when logged out.
   * A renewed token carries the user's current groups, so a role changed in Cognito reaches the
   * menu and the guards here at the same time as the API (NFR-09). A user left without exactly
   * one role is logged out.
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
    if (step === 'NEW_PASSWORD_REQUIRED') {
      this.newPasswordPending.set(true);
      return 'NEW_PASSWORD_REQUIRED';
    }
    this.newPasswordPending.set(false);
    if (step !== 'DONE') {
      await this.signOut();
      throw new AuthError(AuthErrorCode.UNKNOWN);
    }
    const user = toUser(await this.cognito.fetchSession().catch(() => null));
    if (user === null) {
      // BRD 3: every user has exactly one role. Without one, the account cannot be used.
      await this.signOut();
      throw new AuthError(AuthErrorCode.NO_ROLE);
    }
    this.currentUser.set(user);
    return 'DONE';
  }
}
