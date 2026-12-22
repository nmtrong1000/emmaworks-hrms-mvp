import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, signToken } from './support/test-app';

describe('AC-2.04 the API knows who is logged in and with which role', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('given the API runs with the test Cognito keys', () => {
    it.each([
      ['Admin', 'ADMIN'],
      ['HR', 'HR'],
      ['Manager', 'MANAGER'],
      ['Employee', 'EMPLOYEE'],
    ])(
      'when a logged-in %s calls GET /me, then it answers their id and role',
      async (group, role) => {
        const sub = '8f0d6b1e-2c3a-4b5d-9e7f-1a2b3c4d5e6f';

        const response = await request(app.getHttpServer())
          .get('/me')
          .set('Authorization', `Bearer ${signToken({ sub, groups: [group] })}`)
          .expect(200);

        expect(response.body).toEqual({
          data: { id: sub, role },
          meta: { requestId: expect.any(String) },
        });
      },
    );

    it.each([
      ['no token', undefined],
      ['an expired token', `Bearer ${signToken({ expiresIn: -60 })}`],
      ['a token signed with another key', `Bearer ${signToken({ wrongKey: true })}`],
      ['an ID token', `Bearer ${signToken({ tokenUse: 'id' })}`],
      ['a token of another app client', `Bearer ${signToken({ clientId: 'other-client' })}`],
      ['a malformed header', 'Token abc'],
    ])(
      'when GET /me is called with %s, then it is unauthenticated',
      async (_case, authorization) => {
        const call = request(app.getHttpServer()).get('/me');
        const response = await (
          authorization === undefined ? call : call.set('Authorization', authorization)
        ).expect(401);

        expect(response.body).toEqual({
          error: { code: 'UNAUTHENTICATED', message: expect.any(String), details: [] },
          meta: { requestId: expect.any(String) },
        });
      },
    );

    it.each([
      ['no group', []],
      ['two roles', ['HR', 'Employee']],
      ['an unknown group', ['Director']],
    ])('when a user with %s calls GET /me, then it is forbidden', async (_case, groups) => {
      const response = await request(app.getHttpServer())
        .get('/me')
        .set('Authorization', `Bearer ${signToken({ groups })}`)
        .expect(403);

      expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
    });
  });
});
