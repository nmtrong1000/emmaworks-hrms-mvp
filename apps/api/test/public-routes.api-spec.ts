import { INestApplication } from '@nestjs/common';
import { listRoutes } from './support/api-routes';
import { createTestApp } from './support/test-app';

describe('public routes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('given the routes of the whole API', () => {
    it('when every route is listed, then only GET /health is public', () => {
      const routes = listRoutes(app);

      expect(routes.map(({ method, path }) => `${method} ${path}`)).toEqual(
        expect.arrayContaining(['GET /health', 'GET /me']),
      );
      expect(
        routes.filter(({ isPublic }) => isPublic).map(({ method, path }) => `${method} ${path}`),
      ).toEqual(['GET /health']);
    });
  });
});
