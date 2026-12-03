import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import { PUBLIC_KEY } from '@api/common/auth/roles.decorator';
import { createTestApp } from './support/test-app';

/** Every route the app registers, as `<METHOD> /<path>`, with whether it is `@Public`. */
function listRoutes(app: INestApplication): { route: string; isPublic: boolean }[] {
  const reflector = app.get(Reflector);
  const scanner = new MetadataScanner();
  const routes: { route: string; isPublic: boolean }[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype;
      if (typeof controller !== 'function') {
        continue;
      }
      const prototype: object = controller.prototype;
      const controllerPath = reflector.get<string>(PATH_METADATA, controller);
      for (const name of scanner.getAllMethodNames(prototype)) {
        const handler: unknown = Reflect.get(prototype, name);
        if (typeof handler !== 'function') {
          continue;
        }
        const method = reflector.get<RequestMethod | undefined>(METHOD_METADATA, handler);
        if (method === undefined) {
          continue;
        }
        const path = [controllerPath, reflector.get<string>(PATH_METADATA, handler)]
          .map((part) => part.replace(/^\/+|\/+$/g, ''))
          .filter((part) => part !== '')
          .join('/');
        routes.push({
          route: `${RequestMethod[method]} /${path}`,
          isPublic: reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [handler, controller]),
        });
      }
    }
  }
  return routes;
}

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('public routes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('NFR-08 only GET /health is reachable without a token', () => {
    const routes = listRoutes(app);

    expect(routes.map(({ route }) => route)).toEqual(
      expect.arrayContaining(['GET /health', 'GET /me']),
    );
    expect(routes.filter(({ isPublic }) => isPublic).map(({ route }) => route)).toEqual([
      'GET /health',
    ]);
  });
});
