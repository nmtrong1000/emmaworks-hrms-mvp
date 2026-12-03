import type { components } from '@app/core/api/schema';

/** The three roles of BRD 3, as the API names them. */
export type Role = components['schemas']['Role'];

/** Cognito group name of each role (infra/lib/auth.ts). */
const ROLE_BY_GROUP: Readonly<Record<string, Role>> = {
  Admin: 'ADMIN',
  HR: 'HR',
  Employee: 'EMPLOYEE',
};

/** The role a user's Cognito groups give, or null unless they give exactly one role. */
export function getRoleFromGroups(groups: readonly unknown[]): Role | null {
  const roles = new Set(
    groups.flatMap((group) => (typeof group === 'string' ? (ROLE_BY_GROUP[group] ?? []) : [])),
  );
  const list = [...roles];
  return list.length === 1 ? list[0] : null;
}
