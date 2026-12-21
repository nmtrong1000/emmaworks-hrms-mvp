import type { Role } from '@api/common/auth/role';
import { API_ROUTES, fillParams } from './support/api-routes';
import { TestWorld } from './support/world';

const ROLES: readonly Role[] = ['ADMIN', 'HR', 'EMPLOYEE'];

const CASES = API_ROUTES.filter(({ roles }) => roles.length > 0).flatMap((route) =>
  ROLES.map((role) => ({
    name: `${route.method} ${route.path}`,
    role,
    route,
    allowed: route.roles.includes(role),
  })),
);

const world = new TestWorld();

beforeAll(() => world.start());
afterAll(() => world.stop());

function call(route: (typeof API_ROUTES)[number], role: Role) {
  const method = route.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
  return world
    .http()
    [method](fillParams(route.path))
    .set('Authorization', world.tokenFor('00000000-0000-4000-8000-0000000000aa', role));
}

describe('AC-13.03 every route allows and refuses the same roles as before', () => {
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
