import { Injectable } from '@angular/core';
import { environment } from '@env/environment';

type AmplifyAuth = typeof import('aws-amplify/auth');

/** Days the token cookies live; the refresh token lasts 30 days. */
const COOKIE_DAYS = 30;

export const SIGN_IN_STEPS = {
  DONE: 'DONE',
  NEW_PASSWORD_REQUIRED: 'NEW_PASSWORD_REQUIRED',
  OTHER: 'OTHER',
} as const;
export type SignInStep = keyof typeof SIGN_IN_STEPS;

export interface IdTokenClaims {
  readonly email: unknown;
  readonly groups: readonly unknown[];
}

export interface Session {
  readonly accessToken: string;
  readonly idToken: IdTokenClaims;
}

function toStep(step: string): SignInStep {
  if (step === 'DONE') {
    return SIGN_IN_STEPS.DONE;
  }
  return step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED'
    ? SIGN_IN_STEPS.NEW_PASSWORD_REQUIRED
    : SIGN_IN_STEPS.OTHER;
}

async function loadAmplify(): Promise<AmplifyAuth> {
  const [{ Amplify }, auth, { cognitoUserPoolsTokenProvider }, { CookieStorage }] =
    await Promise.all([
      import('aws-amplify'),
      import('aws-amplify/auth'),
      import('aws-amplify/auth/cognito'),
      import('aws-amplify/utils'),
    ]);
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: environment.cognito.userPoolId,
        userPoolClientId: environment.cognito.userPoolClientId,
        loginWith: { email: true },
      },
    },
  });
  // Cookies, not localStorage: the ID token holds the email.
  cognitoUserPoolsTokenProvider.setKeyValueStorage(
    new CookieStorage({ secure: true, sameSite: 'strict', expires: COOKIE_DAYS }),
  );
  return auth;
}

/** Amplify is loaded on first use, outside the initial bundle. */
@Injectable({ providedIn: 'root' })
export class CognitoClient {
  private amplify: Promise<AmplifyAuth> | null = null;

  async signIn(email: string, password: string): Promise<SignInStep> {
    const auth = await this.load();
    const result = await auth.signIn({ username: email, password });
    return toStep(result.nextStep.signInStep);
  }

  async setNewPassword(password: string): Promise<SignInStep> {
    const auth = await this.load();
    const result = await auth.confirmSignIn({ challengeResponse: password });
    return toStep(result.nextStep.signInStep);
  }

  async requestPasswordReset(email: string): Promise<void> {
    const auth = await this.load();
    await auth.resetPassword({ username: email });
  }

  async confirmPasswordReset(email: string, code: string, password: string): Promise<void> {
    const auth = await this.load();
    await auth.confirmResetPassword({
      username: email,
      confirmationCode: code,
      newPassword: password,
    });
  }

  async fetchSession(): Promise<Session | null> {
    const auth = await this.load();
    const { tokens } = await auth.fetchAuthSession();
    if (tokens?.idToken === undefined) {
      return null;
    }
    const claims = tokens.idToken.payload;
    const groups = claims['cognito:groups'];
    return {
      accessToken: tokens.accessToken.toString(),
      idToken: { email: claims['email'], groups: Array.isArray(groups) ? groups : [] },
    };
  }

  async signOut(): Promise<void> {
    const auth = await this.load();
    await auth.signOut();
  }

  /** Loads and configures Amplify once. A failed load is retried on the next call. */
  private load(): Promise<AmplifyAuth> {
    this.amplify ??= loadAmplify().catch((error: unknown) => {
      this.amplify = null;
      throw error;
    });
    return this.amplify;
  }
}
