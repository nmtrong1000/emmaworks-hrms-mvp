import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './support/test-app';

describe('GET /health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('given the API and the test database are up', () => {
    it('when GET /health is called without a token, then the API and the database are up and nothing is cached', async () => {
      const response = await request(app.getHttpServer()).get('/health').expect(200);

      expect(response.body).toEqual({
        data: {
          status: 'UP',
          database: { status: 'UP', serverTime: expect.stringMatching(/Z$/) },
        },
        meta: { requestId: expect.any(String) },
      });
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('when an unknown route is called, then the answer is the NOT_FOUND error envelope', async () => {
      const response = await request(app.getHttpServer()).get('/unknown').expect(404);

      expect(response.body).toEqual({
        error: { code: 'NOT_FOUND', message: expect.any(String), details: [] },
        meta: { requestId: expect.any(String) },
      });
      expect(response.headers['cache-control']).toBe('no-store');
    });
  });
});
