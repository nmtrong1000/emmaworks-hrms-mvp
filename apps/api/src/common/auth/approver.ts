import { ROLES, type Role } from './role';

/** The logged-in user, and the HR users and Managers whose data and requests have other rules. */
export interface Approver {
  readonly accountId: string | null;
  readonly employeeId: string | null;
  readonly role: Role | null;
  /** The role of each employee who is an HR user or a Manager. */
  readonly leaders: ReadonlyMap<string, Role>;
}

export function canApprove(approver: Approver, employeeId: string): boolean {
  return (
    approver.role === ROLES.MANAGER ||
    (approver.role === ROLES.HR && !approver.leaders.has(employeeId))
  );
}

export function isSelfApproval(approver: Approver, employeeId: string): boolean {
  return employeeId === approver.employeeId;
}

/** Whether the user changes the employee's data directly, without a request. */
export function canEdit(approver: Approver, employeeId: string): boolean {
  return canResign(approver, employeeId) && approver.leaders.get(employeeId) !== ROLES.MANAGER;
}

export function canResign(approver: Approver, employeeId: string): boolean {
  return !isSelfApproval(approver, employeeId) && canApprove(approver, employeeId);
}
