export const AuthErrorCode = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  PASSWORD_RESET_REQUIRED: 'PASSWORD_RESET_REQUIRED',
  INVALID_PASSWORD: 'INVALID_PASSWORD',
  INVALID_CODE: 'INVALID_CODE',
  EXPIRED_CODE: 'EXPIRED_CODE',
  TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS',
  NO_ROLE: 'NO_ROLE',
  NETWORK_ERROR: 'NETWORK_ERROR',
  UNKNOWN: 'UNKNOWN',
} as const;
export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];

const CODE_BY_COGNITO_ERROR: Readonly<Record<string, AuthErrorCode>> = {
  // A wrong email and a wrong password give the same answer.
  NotAuthorizedException: AuthErrorCode.INVALID_CREDENTIALS,
  UserNotFoundException: AuthErrorCode.INVALID_CREDENTIALS,
  PasswordResetRequiredException: AuthErrorCode.PASSWORD_RESET_REQUIRED,
  InvalidPasswordException: AuthErrorCode.INVALID_PASSWORD,
  CodeMismatchException: AuthErrorCode.INVALID_CODE,
  ExpiredCodeException: AuthErrorCode.EXPIRED_CODE,
  LimitExceededException: AuthErrorCode.TOO_MANY_ATTEMPTS,
  TooManyRequestsException: AuthErrorCode.TOO_MANY_ATTEMPTS,
  TooManyFailedAttemptsException: AuthErrorCode.TOO_MANY_ATTEMPTS,
  NetworkError: AuthErrorCode.NETWORK_ERROR,
};

export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) {
    return error;
  }
  const name = error instanceof Error ? error.name : '';
  return new AuthError(CODE_BY_COGNITO_ERROR[name] ?? AuthErrorCode.UNKNOWN);
}

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(code);
    this.name = 'AuthError';
  }
}
