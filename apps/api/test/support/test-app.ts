import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { createApp } from '@api/create-app';
import { TokenVerifier } from '@api/common/auth/token-verifier';

const USER_POOL_ID = 'ap-southeast-1_TestPool1';
const CLIENT_ID = 'test-web-client';
const ISSUER = `https://cognito-idp.ap-southeast-1.amazonaws.com/${USER_POOL_ID}`;
const KEY_ID = 'test-key';

// Tokens are signed with this key pair; the API is given its public key instead of Cognito's (ADR 0012).
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;

function encodeBase64Url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export interface TokenOptions {
  readonly groups?: readonly string[];
  readonly sub?: string;
  /** Seconds from now; negative for an expired token. */
  readonly expiresIn?: number;
  readonly tokenUse?: 'access' | 'id';
  readonly clientId?: string;
  /** Signs with a key the API does not know. */
  readonly wrongKey?: boolean;
}

/** A Cognito-shaped access token signed with the test key. */
export function signToken(options: TokenOptions = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url({ alg: 'RS256', kid: KEY_ID, typ: 'JWT' });
  const payload = encodeBase64Url({
    sub: options.sub ?? randomUUID(),
    'cognito:groups': options.groups ?? ['Employee'],
    iss: ISSUER,
    client_id: options.clientId ?? CLIENT_ID,
    token_use: options.tokenUse ?? 'access',
    scope: 'aws.cognito.signin.user.admin',
    auth_time: now,
    iat: now,
    exp: now + (options.expiresIn ?? 3600),
    jti: randomUUID(),
    username: randomUUID(),
  });
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${payload}`)
    .sign(options.wrongKey === true ? otherKey : privateKey)
    .toString('base64url');
  return `${header}.${payload}.${signature}`;
}

/** The app as tests use it: Cognito settings of the test pool, and the test key in place of Cognito's. */
export async function createTestApp(): Promise<INestApplication> {
  process.env['COGNITO_USER_POOL_ID'] = USER_POOL_ID;
  process.env['COGNITO_CLIENT_ID'] = CLIENT_ID;
  const app = await createApp();
  await app.init();
  const jwk = publicKey.export({ format: 'jwk' });
  app.get(TokenVerifier).jwtVerifier.cacheJwks({
    keys: [
      { ...jwk, kid: KEY_ID, alg: 'RS256', use: 'sig', kty: 'RSA', n: jwk.n ?? '', e: jwk.e ?? '' },
    ],
  });
  return app;
}
