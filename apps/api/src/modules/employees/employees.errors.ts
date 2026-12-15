/** Business error codes of the Employees module (docs/conventions/API_DESIGN.md). */
export const EmployeesErrorCode = {
  /** A department that an employee still belongs to cannot be deleted. */
  DEPARTMENT_IN_USE: 'EMPLOYEES_DEPARTMENT_IN_USE',
  /** A position that an employee still holds cannot be deleted. */
  POSITION_IN_USE: 'EMPLOYEES_POSITION_IN_USE',
  /** HR changes their own profile through a request, not directly (phase 4). */
  OWN_PROFILE: 'EMPLOYEES_OWN_PROFILE',
  /** A profile with an account ends by resignation, not by deletion. */
  HAS_ACCOUNT: 'EMPLOYEES_HAS_ACCOUNT',
  /** The employee has resigned. */
  RESIGNED: 'EMPLOYEES_RESIGNED',
  /** The national ID number does not fit the date of birth or gender. */
  NATIONAL_ID_MISMATCH: 'EMPLOYEES_NATIONAL_ID_MISMATCH',
  /** Another employee has this national ID number. */
  NATIONAL_ID_TAKEN: 'EMPLOYEES_NATIONAL_ID_TAKEN',
  /** HR manages their own documents only when they are the only active HR user. */
  OWN_DOCUMENTS: 'EMPLOYEES_OWN_DOCUMENTS',
  /** The uploaded file is missing, too large or of a type that is not allowed. */
  DOCUMENT_INVALID: 'EMPLOYEES_DOCUMENT_INVALID',
  /** The employee already has a pending profile change request. */
  CHANGE_REQUEST_PENDING_EXISTS: 'EMPLOYEES_CHANGE_REQUEST_PENDING_EXISTS',
  /** The request changes nothing. */
  CHANGE_REQUEST_EMPTY: 'EMPLOYEES_CHANGE_REQUEST_EMPTY',
  /** The request was already approved, rejected or cancelled. */
  CHANGE_REQUEST_NOT_PENDING: 'EMPLOYEES_CHANGE_REQUEST_NOT_PENDING',
  /** HR approves their own request only when they are the only active HR user. */
  CHANGE_REQUEST_OWN: 'EMPLOYEES_CHANGE_REQUEST_OWN',
  /** Only HR asks to change their own contract; HR changes an employee's on the profile. */
  CHANGE_REQUEST_CONTRACT_HR_ONLY: 'EMPLOYEES_CHANGE_REQUEST_CONTRACT_HR_ONLY',
  /** A shift ends after it starts, on the same day. */
  SHIFT_ENDS_BEFORE_START: 'EMPLOYEES_SHIFT_ENDS_BEFORE_START',
  /** A shift that employees have or had cannot be deleted. */
  SHIFT_IN_USE: 'EMPLOYEES_SHIFT_IN_USE',
  /** A new shift starts today or later; past days keep their shift. */
  SHIFT_DATE_IN_PAST: 'EMPLOYEES_SHIFT_DATE_IN_PAST',
  /** A shift that has started cannot be deleted from the employee. */
  SHIFT_ASSIGNMENT_STARTED: 'EMPLOYEES_SHIFT_ASSIGNMENT_STARTED',
  /** The contract changes from probation, so the official start date is needed. */
  OFFICIAL_START_REQUIRED: 'EMPLOYEES_OFFICIAL_START_REQUIRED',
  /** An employee on probation has no official start date yet. */
  OFFICIAL_START_ON_PROBATION: 'EMPLOYEES_OFFICIAL_START_ON_PROBATION',
  /** The official start is before the start date. */
  OFFICIAL_START_BEFORE_START: 'EMPLOYEES_OFFICIAL_START_BEFORE_START',
} as const;
export type EmployeesErrorCode = (typeof EmployeesErrorCode)[keyof typeof EmployeesErrorCode];
