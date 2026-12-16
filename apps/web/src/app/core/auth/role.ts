import type { components } from '@app/core/api/schema';

export type Role = components['schemas']['Role'];

const ROLE_BY_GROUP: Readonly<Record<string, Role>> = {
  Admin: 'ADMIN',
  HR: 'HR',
  Employee: 'EMPLOYEE',
};

export function getRoleFromGroups(groups: readonly unknown[]): Role | null {
  const roles = new Set(
    groups.flatMap((group) => (typeof group === 'string' ? (ROLE_BY_GROUP[group] ?? []) : [])),
  );
  const list = [...roles];
  return list.length === 1 ? list[0] : null;
}
