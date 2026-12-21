import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  API_MODULES,
  API_ROUTES,
  type ApiRoute,
  fillParams,
  listRoutes,
} from './support/api-routes';
import { createTestApp, signToken } from './support/test-app';

function describeRoute({ method, path, roles }: Pick<ApiRoute, 'method' | 'path' | 'roles'>) {
  return `${method} ${path} [${[...roles].sort().join(', ')}]`;
}

let app: INestApplication;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

describe('AC-13.01 the API has exactly the routes of the list, each in its module', () => {
  describe('given the routes of the whole API', () => {
    it.each(API_MODULES)(
      'when the routes of the %s module are listed, then they are those of the list',
      (module) => {
        const served = listRoutes(app).filter((route) => route.module === module);

        expect(served.map(describeRoute).sort()).toEqual(
          API_ROUTES.filter((route) => route.module === module)
            .map(describeRoute)
            .sort(),
        );
      },
    );

    it('when every route is listed, then none is missing from the list', () => {
      const listed = new Set(API_ROUTES.map(({ method, path }) => `${method} ${path}`));

      const extra = listRoutes(app)
        .map(({ method, path }) => `${method} ${path}`)
        .filter((route) => !listed.has(route));

      expect(extra).toEqual([]);
    });
  });
});

describe('AC-13.02 an old URL that changed no longer answers', () => {
  describe('given an HR user, who may call most of the old routes', () => {
    const token = `Bearer ${signToken({ groups: ['HR'] })}`;

    it.each(API_ROUTES.flatMap(({ before }) => (before === undefined ? [] : [before])))(
      'when HR calls %s, then no route answers it',
      async (before) => {
        const [method, path] = before.split(' ');

        const response = await request(app.getHttpServer())
          [method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete'](fillParams(path))
          .set('Authorization', token);

        // Nest's own answer for a path no route matches; a route that finds no item says otherwise.
        expect(response.body).toMatchObject({
          error: { code: 'NOT_FOUND', message: `Cannot ${method} ${fillParams(path)}` },
        });
      },
    );
  });
});
