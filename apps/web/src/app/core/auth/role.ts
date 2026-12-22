import type { components } from '@app/core/api/schema';

export type Role = components['schemas']['Role'];
export type StaffRole = components['schemas']['StaffRole'];

export const ROLES = {
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  HR: 'HR',
  EMPLOYEE: 'EMPLOYEE',
} as const satisfies { readonly [Name in Role]: Name };

const ROLE_BY_GROUP: Readonly<Record<string, Role>> = {
  Admin: ROLES.ADMIN,
  HR: ROLES.HR,
  Manager: ROLES.MANAGER,
  Employee: ROLES.EMPLOYEE,
};

/** A Manager has every HR permission. */
export function hasHrPermissions(role: Role | undefined): boolean {
  return role === ROLES.HR || role === ROLES.MANAGER;
}

export function getRoleFromGroups(groups: readonly unknown[]): Role | null {
  const roles = new Set(
    groups.flatMap((group) => (typeof group === 'string' ? (ROLE_BY_GROUP[group] ?? []) : [])),
  );
  const list = [...roles];
  return list.length === 1 ? list[0] : null;
}
