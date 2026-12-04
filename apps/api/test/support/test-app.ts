import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@api/app.module';
import { TokenVerifier } from '@api/common/auth/token-verifier';
import { PrismaService } from '@api/common/database/prisma.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailSender } from '@api/common/mail/mail.service';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeMailSender, FakeUserDirectory } from './fakes';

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

/** Cognito and SES as API tests see them. */
export interface TestFakes {
  readonly directory: FakeUserDirectory;
  readonly mail: FakeMailSender;
}

/** Settings of the test user pool; tests sign their own tokens (ADR 0012). */
export function setTestSettings(): void {
  process.env['COGNITO_USER_POOL_ID'] = USER_POOL_ID;
  process.env['COGNITO_CLIENT_ID'] = CLIENT_ID;
}

/**
 * The app as tests use it: Cognito settings of the test pool, the test key in place of
 * Cognito's, and fakes in place of the Cognito admin calls and SES.
 */
export async function createTestApp(
  fakes: TestFakes = { directory: new FakeUserDirectory(), mail: new FakeMailSender() },
): Promise<INestApplication> {
  setTestSettings();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(UserDirectory)
    .useValue(fakes.directory)
    .overrideProvider(MailSender)
    .useValue(fakes.mail)
    .compile();
  const app = moduleRef.createNestApplication({ logger: new JsonLogger('warn') });
  app.useLogger(app.get(JsonLogger));
  await app.init();
  const jwk = publicKey.export({ format: 'jwk' });
  app.get(TokenVerifier).jwtVerifier.cacheJwks({
    keys: [
      { ...jwk, kid: KEY_ID, alg: 'RS256', use: 'sig', kty: 'RSA', n: jwk.n ?? '', e: jwk.e ?? '' },
    ],
  });
  return app;
}

/** Empties the tables of phase 3, so each test starts from nothing. */
export async function clearDatabase(app: { get: INestApplication['get'] }): Promise<void> {
  await app
    .get(PrismaService)
    .$executeRawUnsafe(
      'TRUNCATE hrms.audit_log_entries, hrms.user_accounts, hrms.employees, hrms.departments, hrms.positions CASCADE',
    );
}
