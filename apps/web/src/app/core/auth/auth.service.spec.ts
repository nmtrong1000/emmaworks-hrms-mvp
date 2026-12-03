import { TestBed } from '@angular/core/testing';
import { AuthError } from './auth-error';
import { AuthService } from './auth.service';
import { CognitoClient, type Session } from './cognito-client';

function createSession(groups: readonly string[], email = 'hr@emmaworks.store'): Session {
  return { accessToken: 'access-token', idToken: { email, groups } };
}

function createCognitoError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

function setUp(cognito: Partial<Record<keyof CognitoClient, jest.Mock>>): AuthService {
  const fake = {
    signIn: jest.fn(),
    setNewPassword: jest.fn(),
    requestPasswordReset: jest.fn(),
    confirmPasswordReset: jest.fn(),
    fetchSession: jest.fn().mockResolvedValue(null),
    signOut: jest.fn().mockResolvedValue(undefined),
    ...cognito,
  };
  TestBed.configureTestingModule({ providers: [{ provide: CognitoClient, useValue: fake }] });
  return TestBed.inject(AuthService);
}

describe('AuthService', () => {
  it('AC-2.01 logs in and holds the email and the role from the ID token', async () => {
    const auth = setUp({
      signIn: jest.fn().mockResolvedValue('DONE'),
      fetchSession: jest.fn().mockResolvedValue(createSession(['HR'])),
    });

    await expect(auth.signIn('hr@emmaworks.store', 'Abc12345')).resolves.toBe('DONE');

    expect(auth.user()).toEqual({ email: 'hr@emmaworks.store', role: 'HR' });
  });

  it.each(['NotAuthorizedException', 'UserNotFoundException'])(
    'AC-2.01 gives the same error for %s',
    async (name) => {
      const auth = setUp({ signIn: jest.fn().mockRejectedValue(createCognitoError(name)) });

      await expect(auth.signIn('x@emmaworks.store', 'wrong')).rejects.toEqual(
        new AuthError('INVALID_CREDENTIALS'),
      );
      expect(auth.isLoggedIn()).toBe(false);
    },
  );

  it('AC-2.02 waits for a new password after a login with a temporary password', async () => {
    const auth = setUp({
      signIn: jest.fn().mockResolvedValue('NEW_PASSWORD_REQUIRED'),
      setNewPassword: jest.fn().mockResolvedValue('DONE'),
      fetchSession: jest.fn().mockResolvedValue(createSession(['Employee'])),
    });

    await expect(auth.signIn('e@emmaworks.store', 'Temp1234')).resolves.toBe(
      'NEW_PASSWORD_REQUIRED',
    );
    expect(auth.isNewPasswordPending()).toBe(true);
    expect(auth.isLoggedIn()).toBe(false);

    await expect(auth.setNewPassword('Abc12345')).resolves.toBe('DONE');
    expect(auth.isNewPasswordPending()).toBe(false);
    expect(auth.user()?.role).toBe('EMPLOYEE');
  });

  it.each([[[]], [['HR', 'Employee']]])(
    'refuses an account whose groups %j do not give exactly one role',
    async (groups) => {
      const signOut = jest.fn().mockResolvedValue(undefined);
      const auth = setUp({
        signIn: jest.fn().mockResolvedValue('DONE'),
        fetchSession: jest.fn().mockResolvedValue(createSession(groups)),
        signOut,
      });

      await expect(auth.signIn('x@emmaworks.store', 'Abc12345')).rejects.toEqual(
        new AuthError('NO_ROLE'),
      );
      expect(auth.isLoggedIn()).toBe(false);
      expect(signOut).toHaveBeenCalled();
    },
  );

  it('restores a session kept from an earlier visit', async () => {
    const auth = setUp({ fetchSession: jest.fn().mockResolvedValue(createSession(['Admin'])) });

    await auth.restore();

    expect(auth.user()).toEqual({ email: 'hr@emmaworks.store', role: 'ADMIN' });
  });

  it('treats a session that cannot be renewed as logged out', async () => {
    const auth = setUp({
      fetchSession: jest.fn().mockRejectedValue(createCognitoError('NotAuthorizedException')),
    });

    await auth.restore();

    expect(auth.isLoggedIn()).toBe(false);
  });

  it('AC-2.05 logs out on this device even when Cognito cannot be reached', async () => {
    const auth = setUp({
      fetchSession: jest.fn().mockResolvedValue(createSession(['HR'])),
      signOut: jest.fn().mockRejectedValue(createCognitoError('NetworkError')),
    });
    await auth.restore();

    await auth.signOut();

    expect(auth.isLoggedIn()).toBe(false);
  });

  it('takes a role changed in Cognito from the renewed token (NFR-09)', async () => {
    const sessionMock = jest.fn().mockResolvedValue(createSession(['HR']));
    const auth = setUp({ fetchSession: sessionMock });
    await auth.restore();

    sessionMock.mockResolvedValue(createSession(['Employee']));
    await expect(auth.getAccessToken()).resolves.toBe('access-token');

    expect(auth.user()?.role).toBe('EMPLOYEE');
  });

  it('logs out a user whose renewed token no longer gives a role', async () => {
    const sessionMock = jest.fn().mockResolvedValue(createSession(['HR']));
    const signOut = jest.fn().mockResolvedValue(undefined);
    const auth = setUp({ fetchSession: sessionMock, signOut });
    await auth.restore();

    sessionMock.mockResolvedValue(createSession([]));
    await expect(auth.getAccessToken()).resolves.toBeNull();

    expect(auth.isLoggedIn()).toBe(false);
    expect(signOut).toHaveBeenCalled();
  });

  it('keeps the user when the token cannot be renewed for now (no connection)', async () => {
    const sessionMock = jest.fn().mockResolvedValue(createSession(['HR']));
    const auth = setUp({ fetchSession: sessionMock });
    await auth.restore();

    sessionMock.mockRejectedValue(createCognitoError('NetworkError'));
    await expect(auth.getAccessToken()).resolves.toBeNull();

    expect(auth.user()?.role).toBe('HR');
  });

  it('AC-2.03 maps a wrong reset code to INVALID_CODE', async () => {
    const auth = setUp({
      confirmPasswordReset: jest
        .fn()
        .mockRejectedValue(createCognitoError('CodeMismatchException')),
    });

    await expect(
      auth.confirmPasswordReset('e@emmaworks.store', '123456', 'Abc12345'),
    ).rejects.toEqual(new AuthError('INVALID_CODE'));
  });
});
