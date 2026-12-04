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
} as const;
export type EmployeesErrorCode = (typeof EmployeesErrorCode)[keyof typeof EmployeesErrorCode];
