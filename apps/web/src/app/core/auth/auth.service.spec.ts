import { TestBed } from '@angular/core/testing';
import { AuthError } from './auth-error';
import { AuthService } from './auth.service';
import { CognitoClient, type Session } from './cognito-client';

function createSession(groups: readonly string[], email = 'hr@emmaworks.store'): Session {
  return { accessToken: 'access-token', idToken: { email, groups } };
}

function createCognitoError(name: string, message = name): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

let cognito: Record<keyof CognitoClient, jest.Mock>;
let auth: AuthService;

beforeEach(() => {
  cognito = {
    signIn: jest.fn(),
    setNewPassword: jest.fn(),
    requestPasswordReset: jest.fn(),
    confirmPasswordReset: jest.fn(),
    fetchSession: jest.fn().mockResolvedValue(null),
    signOut: jest.fn().mockResolvedValue(undefined),
  };
  TestBed.configureTestingModule({ providers: [{ provide: CognitoClient, useValue: cognito }] });
  auth = TestBed.inject(AuthService);
});

describe('AC-2.01 a user logs in with email and password', () => {
  describe('given Cognito accepts the password of an HR user', () => {
    beforeEach(() => {
      cognito.signIn.mockResolvedValue('DONE');
      cognito.fetchSession.mockResolvedValue(createSession(['HR']));
    });

    it('when the user logs in, then the email and the role come from the ID token', async () => {
      const result = await auth.signIn('hr@emmaworks.store', 'Abc12345');

      expect(result).toBe('DONE');
      expect(auth.user()).toEqual({ email: 'hr@emmaworks.store', role: 'HR' });
    });
  });

  describe('given Cognito refuses the credentials', () => {
    it.each(['NotAuthorizedException', 'UserNotFoundException'])(
      'when the refusal is %s, then the error is INVALID_CREDENTIALS',
      async (name) => {
        cognito.signIn.mockRejectedValue(createCognitoError(name));

        const error: unknown = await auth
          .signIn('x@emmaworks.store', 'wrong')
          .catch((e: unknown) => e);

        expect(error).toEqual(new AuthError('INVALID_CREDENTIALS'));
        expect(auth.isLoggedIn()).toBe(false);
      },
    );
  });

  describe('given the password is right and the account is deactivated', () => {
    it('when the user logs in, then the error is ACCOUNT_DEACTIVATED', async () => {
      cognito.signIn.mockRejectedValue(
        createCognitoError('NotAuthorizedException', 'User is disabled.'),
      );

      const error: unknown = await auth
        .signIn('hr@emmaworks.store', 'Abc12345')
        .catch((e: unknown) => e);

      expect(error).toEqual(new AuthError('ACCOUNT_DEACTIVATED'));
    });
  });
});

describe('AC-2.02 a temporary password is changed at the first login', () => {
  describe('given the user has a temporary password', () => {
    beforeEach(() => {
      cognito.signIn.mockResolvedValue('NEW_PASSWORD_REQUIRED');
    });

    it('when the user logs in with it, then a new password is awaited', async () => {
      const result = await auth.signIn('e@emmaworks.store', 'Temp1234');

      expect(result).toBe('NEW_PASSWORD_REQUIRED');
      expect(auth.isNewPasswordPending()).toBe(true);
      expect(auth.isLoggedIn()).toBe(false);
    });
  });

  describe('given a login waits for a new password', () => {
    beforeEach(async () => {
      cognito.signIn.mockResolvedValue('NEW_PASSWORD_REQUIRED');
      cognito.setNewPassword.mockResolvedValue('DONE');
      cognito.fetchSession.mockResolvedValue(createSession(['Employee']));
      await auth.signIn('e@emmaworks.store', 'Temp1234');
    });

    it('when the user sets one, then they are logged in', async () => {
      const result = await auth.setNewPassword('Abc12345');

      expect(result).toBe('DONE');
      expect(auth.isNewPasswordPending()).toBe(false);
      expect(auth.user()?.role).toBe('EMPLOYEE');
    });
  });
});

describe('AC-2.03 a user resets a forgotten password', () => {
  describe('given the reset code 123456 is not the emailed one', () => {
    beforeEach(() => {
      cognito.confirmPasswordReset.mockRejectedValue(createCognitoError('CodeMismatchException'));
    });

    it('when the user resets with it, then the error is INVALID_CODE', async () => {
      const error: unknown = await auth
        .confirmPasswordReset('e@emmaworks.store', '123456', 'Abc12345')
        .catch((e: unknown) => e);

      expect(error).toEqual(new AuthError('INVALID_CODE'));
    });
  });
});

describe('AC-2.05 a user logs out', () => {
  describe('given HR is logged in and Cognito cannot be reached', () => {
    beforeEach(async () => {
      cognito.fetchSession.mockResolvedValue(createSession(['HR']));
      cognito.signOut.mockRejectedValue(createCognitoError('NetworkError'));
      await auth.restore();
    });

    it('when the user logs out, then they are logged out on this device', async () => {
      await auth.signOut();

      expect(auth.isLoggedIn()).toBe(false);
    });
  });
});

describe('AuthService', () => {
  describe('given Cognito accepts the password', () => {
    beforeEach(() => {
      cognito.signIn.mockResolvedValue('DONE');
    });

    it.each([[[]], [['HR', 'Employee']]])(
      'when the account has the groups %j, then it is refused as NO_ROLE and signed out',
      async (groups) => {
        cognito.fetchSession.mockResolvedValue(createSession(groups));

        const error: unknown = await auth
          .signIn('x@emmaworks.store', 'Abc12345')
          .catch((e: unknown) => e);

        expect(error).toEqual(new AuthError('NO_ROLE'));
        expect(auth.isLoggedIn()).toBe(false);
        expect(cognito.signOut).toHaveBeenCalled();
      },
    );
  });

  describe('given an Admin session kept from an earlier visit', () => {
    beforeEach(() => {
      cognito.fetchSession.mockResolvedValue(createSession(['Admin']));
    });

    it('when the app restores it, then the user is back', async () => {
      await auth.restore();

      expect(auth.user()).toEqual({ email: 'hr@emmaworks.store', role: 'ADMIN' });
    });
  });

  describe('given a kept session that cannot be renewed', () => {
    beforeEach(() => {
      cognito.fetchSession.mockRejectedValue(createCognitoError('NotAuthorizedException'));
    });

    it('when the app restores it, then the user is logged out', async () => {
      await auth.restore();

      expect(auth.isLoggedIn()).toBe(false);
    });
  });

  describe('given HR is logged in', () => {
    beforeEach(async () => {
      cognito.fetchSession.mockResolvedValue(createSession(['HR']));
      await auth.restore();
    });

    it('when the renewed token has another role, then the user takes it', async () => {
      cognito.fetchSession.mockResolvedValue(createSession(['Employee']));

      const token = await auth.getAccessToken();

      expect(token).toBe('access-token');
      expect(auth.user()?.role).toBe('EMPLOYEE');
    });

    it('when the renewed token gives no role, then the user is logged out', async () => {
      cognito.fetchSession.mockResolvedValue(createSession([]));

      const token = await auth.getAccessToken();

      expect(token).toBeNull();
      expect(auth.isLoggedIn()).toBe(false);
      expect(cognito.signOut).toHaveBeenCalled();
    });

    it('when the token cannot be renewed for now, then the user stays', async () => {
      cognito.fetchSession.mockRejectedValue(createCognitoError('NetworkError'));

      const token = await auth.getAccessToken();

      expect(token).toBeNull();
      expect(auth.user()?.role).toBe('HR');
    });
  });
});
