/** The three roles of BRD 3. Each user has exactly one. */
export const Role = { ADMIN: 'ADMIN', HR: 'HR', EMPLOYEE: 'EMPLOYEE' } as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Roles a user can be moved between; an Admin has no employee profile (BRD 3). */
export const STAFF_ROLES = [Role.HR, Role.EMPLOYEE] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Cognito group of each role (infra/lib/auth.ts). */
export const GROUP_BY_ROLE: Readonly<Record<Role, string>> = {
  ADMIN: 'Admin',
  HR: 'HR',
  EMPLOYEE: 'Employee',
};

const ROLE_BY_GROUP: Readonly<Record<string, Role>> = {
  [GROUP_BY_ROLE.ADMIN]: Role.ADMIN,
  [GROUP_BY_ROLE.HR]: Role.HR,
  [GROUP_BY_ROLE.EMPLOYEE]: Role.EMPLOYEE,
};

/** The role a user's Cognito groups give, or null unless they give exactly one role. */
export function getRoleFromGroups(groups: readonly string[]): Role | null {
  const roles = new Set(groups.flatMap((group) => ROLE_BY_GROUP[group] ?? []));
  const list = [...roles];
  return list.length === 1 ? list[0] : null;
}
