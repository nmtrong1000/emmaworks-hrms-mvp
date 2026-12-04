/** Codes the API Client sets for responses that never reached the API (docs/conventions/API_DESIGN.md). */
export const ClientErrorCode = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  NETWORK_ERROR: 'NETWORK_ERROR',
} as const;

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

/** Codes with a message in `errors.<code>` (assets/i18n/<language>/common.json). */
const TRANSLATED_CODES: ReadonlySet<string> = new Set([
  'CONFLICT',
  'NOT_FOUND',
  'FORBIDDEN',
  'VALIDATION_FAILED',
  'NETWORK_ERROR',
  'SERVICE_UNAVAILABLE',
  'TIMEOUT',
  'RATE_LIMITED',
  'EMPLOYEES_DEPARTMENT_IN_USE',
  'EMPLOYEES_POSITION_IN_USE',
  'EMPLOYEES_OWN_PROFILE',
  'EMPLOYEES_HAS_ACCOUNT',
  'EMPLOYEES_RESIGNED',
  'ADMINISTRATION_OWN_ACCOUNT',
  'ADMINISTRATION_ACCOUNT_CLOSED',
  'ADMINISTRATION_ACCOUNT_NOT_ACTIVE',
  'ADMINISTRATION_ROLE_CHANGE_NOT_ALLOWED',
  'ADMINISTRATION_INVITATION_ACCEPTED',
  'ADMINISTRATION_INVITATION_NOT_SENT',
]);

/** Translation key of the message for an error; `errors.UNKNOWN` for anything else. */
export function getErrorKey(error: unknown): string {
  return error instanceof ApiError && TRANSLATED_CODES.has(error.code)
    ? `errors.${error.code}`
    : 'errors.UNKNOWN';
}
