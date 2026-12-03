/** The three roles of BRD 3. Each user has exactly one. */
export const Role = { ADMIN: 'ADMIN', HR: 'HR', EMPLOYEE: 'EMPLOYEE' } as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Cognito group name of each role (infra/lib/auth.ts). */
const ROLE_BY_GROUP: Readonly<Record<string, Role>> = {
  Admin: Role.ADMIN,
  HR: Role.HR,
  Employee: Role.EMPLOYEE,
};

/** The role a user's Cognito groups give, or null unless they give exactly one role. */
export function getRoleFromGroups(groups: readonly string[]): Role | null {
  const roles = new Set(groups.flatMap((group) => ROLE_BY_GROUP[group] ?? []));
  const list = [...roles];
  return list.length === 1 ? list[0] : null;
}
