import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/create-app';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('GET /health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers without a token, with the API and the database up', async () => {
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

  it('answers an unknown route with the NOT_FOUND error envelope', async () => {
    const response = await request(app.getHttpServer()).get('/unknown').expect(404);

    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: expect.any(String), details: [] },
      meta: { requestId: expect.any(String) },
    });
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
