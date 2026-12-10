/** Codes the API Client sets for responses that never reached the API (docs/conventions/API_DESIGN.md). */
export const ClientErrorCode = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  NETWORK_ERROR: 'NETWORK_ERROR',
  /** S3 refused or did not receive a file the browser posted (File Transfer). */
  UPLOAD_FAILED: 'UPLOAD_FAILED',
} as const;

/** A field the API refused and the rule it broke, from `error.details` of VALIDATION_FAILED. */
export interface ApiErrorDetail {
  readonly field: string;
  /** The class-validator rule, such as `isEmail` or `matches`. */
  readonly code: string;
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
  'EMPLOYEES_NATIONAL_ID_MISMATCH',
  'EMPLOYEES_NATIONAL_ID_TAKEN',
  'EMPLOYEES_OWN_DOCUMENTS',
  'EMPLOYEES_DOCUMENT_INVALID',
  'EMPLOYEES_CHANGE_REQUEST_PENDING_EXISTS',
  'EMPLOYEES_CHANGE_REQUEST_EMPTY',
  'EMPLOYEES_CHANGE_REQUEST_NOT_PENDING',
  'EMPLOYEES_CHANGE_REQUEST_OWN',
  'UPLOAD_FAILED',
  'ADMINISTRATION_OWN_ACCOUNT',
  'ADMINISTRATION_ACCOUNT_CLOSED',
  'ADMINISTRATION_ACCOUNT_NOT_ACTIVE',
  'ADMINISTRATION_ROLE_CHANGE_NOT_ALLOWED',
  'ADMINISTRATION_INVITATION_ACCEPTED',
  'ADMINISTRATION_INVITATION_NOT_SENT',
  'ADMINISTRATION_CALENDAR_ENTRY_OVERLAP',
  'ADMINISTRATION_CALENDAR_ENTRY_ENDS_BEFORE_START',
  'ADMINISTRATION_WORKING_DAY_NOT_WEEKEND',
  'EMPLOYEES_SHIFT_ENDS_BEFORE_START',
  'EMPLOYEES_SHIFT_IN_USE',
  'EMPLOYEES_SHIFT_DATE_IN_PAST',
  'EMPLOYEES_SHIFT_ASSIGNMENT_STARTED',
  'ATTENDANCE_NO_SHIFT',
  'ATTENDANCE_NOT_EMPLOYED',
  'ATTENDANCE_ALREADY_CHECKED_IN',
  'ATTENDANCE_NOT_CHECKED_IN',
  'ATTENDANCE_DATE_IN_FUTURE',
  'ATTENDANCE_CORRECTION_PENDING_EXISTS',
  'ATTENDANCE_REQUEST_NOT_PENDING',
  'ATTENDANCE_REQUEST_OWN',
  'ATTENDANCE_REQUEST_INVALID_DATE',
  'ATTENDANCE_REQUEST_INVALID_TIME',
  'ATTENDANCE_REQUEST_OVERLAP',
  'ATTENDANCE_REQUEST_NO_SHIFT',
]);

/** Translation key of the message for an error; `errors.UNKNOWN` for anything else. */
export function getErrorKey(error: unknown): string {
  return error instanceof ApiError && TRANSLATED_CODES.has(error.code)
    ? `errors.${error.code}`
    : 'errors.UNKNOWN';
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly details: readonly ApiErrorDetail[] = [],
  ) {
    super(code);
    this.name = 'ApiError';
  }
}
