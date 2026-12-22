export const ROLES = {
  ADMIN: 'ADMIN',
  HR: 'HR',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
} as const;
export type Role = (typeof ROLES)[keyof typeof ROLES];

export type StaffRole = Exclude<Role, 'ADMIN'>;

/** A Manager has every HR permission. */
export function hasHrPermissions(role: Role): boolean {
  return role === ROLES.HR || role === ROLES.MANAGER;
}

export const GROUP_BY_ROLE: Readonly<Record<Role, string>> = {
  ADMIN: 'Admin',
  HR: 'HR',
  MANAGER: 'Manager',
  EMPLOYEE: 'Employee',
};

const ROLE_BY_GROUP: Readonly<Record<string, Role>> = {
  [GROUP_BY_ROLE.ADMIN]: ROLES.ADMIN,
  [GROUP_BY_ROLE.HR]: ROLES.HR,
  [GROUP_BY_ROLE.MANAGER]: ROLES.MANAGER,
  [GROUP_BY_ROLE.EMPLOYEE]: ROLES.EMPLOYEE,
};

export function getRoleFromGroups(groups: readonly string[]): Role | null {
  const roles = new Set(groups.flatMap((group) => ROLE_BY_GROUP[group] ?? []));
  const list = [...roles];
  return list.length === 1 ? list[0] : null;
}
