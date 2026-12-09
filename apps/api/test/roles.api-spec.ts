import type { Role } from '@api/common/auth/role';
import { TestWorld } from './support/world';

const ID = '00000000-0000-4000-8000-000000000001';

/** Every route with the roles BRD 4.5 allows. */
const ROUTES: readonly {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  roles: readonly Role[];
}[] = [
  { method: 'get', path: '/departments', roles: ['HR'] },
  { method: 'post', path: '/departments', roles: ['HR'] },
  { method: 'patch', path: `/departments/${ID}`, roles: ['HR'] },
  { method: 'delete', path: `/departments/${ID}`, roles: ['HR'] },
  { method: 'get', path: '/positions', roles: ['HR'] },
  { method: 'post', path: '/positions', roles: ['HR'] },
  { method: 'patch', path: `/positions/${ID}`, roles: ['HR'] },
  { method: 'delete', path: `/positions/${ID}`, roles: ['HR'] },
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
];

const ROLES: readonly Role[] = ['ADMIN', 'HR', 'EMPLOYEE'];

const CASES = ROUTES.flatMap((route) =>
  ROLES.map((role) => [`${route.method.toUpperCase()} ${route.path}`, role, route] as const),
);

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('roles on every route (BRD 4.5)', () => {
  const world = new TestWorld();

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  it.each(CASES)('BRD 4.5 %s as %s', async (_name, role, route) => {
    const response = await world
      .http()
      [route.method](route.path)
      .set('Authorization', world.tokenFor('00000000-0000-4000-8000-0000000000aa', role));

    if (route.roles.includes(role)) {
      // Allowed: past the Role Guard, so any answer but 401 or 403.
      expect([401, 403]).not.toContain(response.status);
    } else {
      expect(response.status).toBe(403);
    }
  });
});
