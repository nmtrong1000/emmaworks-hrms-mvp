import type { Role } from '@api/common/auth/role';
import { TestWorld } from './support/world';

const ID = '00000000-0000-4000-8000-000000000001';

const ROUTES: readonly {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  roles: readonly Role[];
}[] = [
  { method: 'get', path: '/departments', roles: ['HR', 'ADMIN'] },
  { method: 'post', path: '/departments', roles: ['ADMIN'] },
  { method: 'patch', path: `/departments/${ID}`, roles: ['ADMIN'] },
  { method: 'delete', path: `/departments/${ID}`, roles: ['ADMIN'] },
  { method: 'get', path: '/positions', roles: ['HR', 'ADMIN'] },
  { method: 'post', path: '/positions', roles: ['ADMIN'] },
  { method: 'patch', path: `/positions/${ID}`, roles: ['ADMIN'] },
  { method: 'delete', path: `/positions/${ID}`, roles: ['ADMIN'] },
  { method: 'get', path: '/shifts', roles: ['HR', 'ADMIN'] },
  { method: 'post', path: '/shifts', roles: ['ADMIN'] },
  { method: 'patch', path: `/shifts/${ID}`, roles: ['ADMIN'] },
  { method: 'delete', path: `/shifts/${ID}`, roles: ['ADMIN'] },
  { method: 'get', path: '/employees', roles: ['HR', 'ADMIN'] },
  { method: 'get', path: `/employees/${ID}`, roles: ['HR'] },
  { method: 'post', path: '/employees', roles: ['HR'] },
  { method: 'patch', path: `/employees/${ID}`, roles: ['HR'] },
  { method: 'delete', path: `/employees/${ID}`, roles: ['HR'] },
  { method: 'post', path: `/employees/${ID}/resign`, roles: ['HR'] },
  { method: 'post', path: `/employees/${ID}/account`, roles: ['ADMIN'] },
  { method: 'get', path: '/user-accounts', roles: ['ADMIN'] },
  { method: 'post', path: '/user-accounts', roles: ['ADMIN'] },
  { method: 'patch', path: `/user-accounts/${ID}`, roles: ['ADMIN'] },
  { method: 'post', path: `/user-accounts/${ID}/deactivate`, roles: ['ADMIN'] },
  { method: 'post', path: `/user-accounts/${ID}/activate`, roles: ['ADMIN'] },
  { method: 'post', path: `/user-accounts/${ID}/resend-invitation`, roles: ['ADMIN'] },
  {
    method: 'get',
    path: '/working-calendar-entries?from=2027-01-01&to=2027-12-31',
    roles: ['ADMIN', 'HR'],
  },
  { method: 'post', path: '/working-calendar-entries', roles: ['ADMIN'] },
  { method: 'get', path: '/audit-log', roles: ['ADMIN'] },
  { method: 'get', path: '/me/profile', roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: '/me/documents', roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: `/me/documents/${ID}/download-url`, roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: '/me/profile-change-requests', roles: ['HR', 'EMPLOYEE'] },
  { method: 'post', path: '/me/profile-change-requests', roles: ['HR', 'EMPLOYEE'] },
  { method: 'post', path: `/me/profile-change-requests/${ID}/cancel`, roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: '/profile-change-requests', roles: ['HR'] },
  { method: 'post', path: `/profile-change-requests/${ID}/approve`, roles: ['HR'] },
  { method: 'post', path: `/profile-change-requests/${ID}/reject`, roles: ['HR'] },
  { method: 'post', path: `/employees/${ID}/document-uploads`, roles: ['HR'] },
  { method: 'post', path: `/employees/${ID}/documents`, roles: ['HR'] },
  { method: 'get', path: `/employees/${ID}/documents`, roles: ['HR'] },
  { method: 'get', path: `/employees/${ID}/documents/${ID}/download-url`, roles: ['HR'] },
  { method: 'delete', path: `/employees/${ID}/documents/${ID}`, roles: ['HR'] },
  { method: 'get', path: '/timesheets?month=2027-03', roles: ['HR'] },
  { method: 'get', path: '/timesheet-months/2027-03', roles: ['HR'] },
  { method: 'post', path: '/timesheet-months/2027-03/export', roles: ['HR'] },
  { method: 'get', path: `/employees/${ID}/timesheets/2027-03`, roles: ['HR'] },
  { method: 'get', path: '/me/timesheets/2027-03', roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: '/leave-types', roles: ['ADMIN', 'HR', 'EMPLOYEE'] },
  { method: 'post', path: '/leave-types', roles: ['ADMIN'] },
  { method: 'patch', path: `/leave-types/${ID}`, roles: ['ADMIN'] },
  { method: 'post', path: `/leave-types/${ID}/deactivate`, roles: ['ADMIN'] },
  { method: 'post', path: `/leave-types/${ID}/activate`, roles: ['ADMIN'] },
  { method: 'get', path: '/calendar-months/2027-09', roles: ['ADMIN', 'HR', 'EMPLOYEE'] },
  { method: 'get', path: '/leave-calendar-months/2027-09', roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: '/me/leave-balance', roles: ['HR', 'EMPLOYEE'] },
  { method: 'post', path: '/me/leave-day-count', roles: ['HR', 'EMPLOYEE'] },
  { method: 'get', path: '/me/leave-requests', roles: ['HR', 'EMPLOYEE'] },
  { method: 'post', path: '/me/leave-requests', roles: ['HR', 'EMPLOYEE'] },
  { method: 'post', path: `/me/leave-requests/${ID}/cancel`, roles: ['HR', 'EMPLOYEE'] },
  {
    method: 'post',
    path: `/me/leave-requests/${ID}/attachment-uploads`,
    roles: ['HR', 'EMPLOYEE'],
  },
  { method: 'post', path: `/me/leave-requests/${ID}/attach`, roles: ['HR', 'EMPLOYEE'] },
  {
    method: 'get',
    path: `/me/leave-requests/${ID}/attachment/download-url`,
    roles: ['HR', 'EMPLOYEE'],
  },
  { method: 'get', path: '/leave-requests', roles: ['HR'] },
  { method: 'post', path: `/leave-requests/${ID}/approve`, roles: ['HR'] },
  { method: 'post', path: `/leave-requests/${ID}/reject`, roles: ['HR'] },
  { method: 'post', path: `/leave-requests/${ID}/cancel`, roles: ['HR'] },
  { method: 'get', path: `/leave-requests/${ID}/attachment/download-url`, roles: ['HR'] },
  { method: 'get', path: '/leave-days?date=2027-09-10', roles: ['HR'] },
  { method: 'get', path: `/employees/${ID}/leave-balances/2027`, roles: ['HR'] },
  { method: 'patch', path: `/employees/${ID}/leave-balances/2027`, roles: ['HR'] },
];

const ROLES: readonly Role[] = ['ADMIN', 'HR', 'EMPLOYEE'];

const CASES = ROUTES.flatMap((route) =>
  ROLES.map((role) => ({
    name: `${route.method.toUpperCase()} ${route.path}`,
    role,
    route,
    allowed: route.roles.includes(role),
  })),
);

const world = new TestWorld();

beforeAll(() => world.start());
afterAll(() => world.stop());

function call(route: (typeof ROUTES)[number], role: Role) {
  return world
    .http()
    [route.method](route.path)
    .set('Authorization', world.tokenFor('00000000-0000-4000-8000-0000000000aa', role));
}

describe('roles on every route', () => {
  describe('given a user of each role', () => {
    it.each(CASES.filter(({ allowed }) => allowed))(
      'when $role calls $name, then it passes the role check',
      async ({ route, role }) => {
        const response = await call(route, role);

        expect([401, 403]).not.toContain(response.status);
      },
    );

    it.each(CASES.filter(({ allowed }) => !allowed))(
      'when $role calls $name, then it is forbidden',
      async ({ route, role }) => {
        const response = await call(route, role);

        expect(response.status).toBe(403);
      },
    );
  });
});
