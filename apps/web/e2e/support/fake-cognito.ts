import { randomBytes, randomUUID } from 'node:crypto';
import type { Page, Route } from '@playwright/test';

/**
 * Does not check passwords: SRP cannot be faked without the password, so each user says how a login
 * ends.
 */
export interface FakeUser {
  readonly email: string;
  readonly groups: readonly string[];
  readonly login?: 'ok' | 'newPasswordRequired' | 'wrongPassword' | 'deactivated';
}

export const RESET_CODE = '123456';
const CLIENT_ID = 'fake-web-client';
const ISSUER = 'https://cognito-idp.ap-southeast-1.amazonaws.com/ap-southeast-1_Fake';

function encodeBase64Url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** A token Amplify can read; it never checks the signature. */
function createToken(claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: ISSUER, iat: now, auth_time: now, exp: now + 3600, ...claims };
  return `${encodeBase64Url({ alg: 'RS256', kid: 'fake' })}.${encodeBase64Url(payload)}.signature`;
}

function createTokens(user: FakeUser, sub: string) {
  return {
    AuthenticationResult: {
      AccessToken: createToken({
        sub,
        token_use: 'access',
        client_id: CLIENT_ID,
        username: sub,
        'cognito:groups': user.groups,
      }),
      IdToken: createToken({
        sub,
        token_use: 'id',
        aud: CLIENT_ID,
        email: user.email,
        'cognito:groups': user.groups,
      }),
      RefreshToken: randomUUID(),
      ExpiresIn: 3600,
      TokenType: 'Bearer',
    },
  };
}

function reply(route: Route, body: object, errorType?: string, message = errorType): Promise<void> {
  return route.fulfill({
    status: errorType === undefined ? 200 : 400,
    contentType: 'application/x-amz-json-1.1',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'x-amzn-errortype, x-amzn-requestid',
      ...(errorType === undefined ? {} : { 'x-amzn-errortype': `${errorType}:` }),
    },
    body: JSON.stringify(errorType === undefined ? body : { __type: errorType, message }),
  });
}

function readFields(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export const USERS = {
  admin: { email: 'admin@emmaworks.store', groups: ['Admin'] },
  hr: { email: 'hr@emmaworks.store', groups: ['HR'] },
  manager: { email: 'manager@emmaworks.store', groups: ['Manager'] },
  employee: { email: 'employee@emmaworks.store', groups: ['Employee'] },
  newcomer: {
    email: 'newcomer@emmaworks.store',
    groups: ['Employee'],
    login: 'newPasswordRequired',
  },
  wrongPassword: { email: 'wrong@emmaworks.store', groups: ['HR'], login: 'wrongPassword' },
  deactivated: { email: 'locked@emmaworks.store', groups: ['HR'], login: 'deactivated' },
} as const satisfies Record<string, FakeUser>;

export async function logIn(page: Page, user: FakeUser, password = 'Abc12345'): Promise<void> {
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel(/^(Mật khẩu|Password)$/).fill(password);
  await page.getByRole('button', { name: /^(Đăng nhập|Log in)$/ }).click();
}

/**
 * The browser ends cookies by the real clock, but the app dates them by the clock of the test: a
 * test set a month back would lose its login at once.
 */
function keepCookiesByTestClock(): void {
  const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => cookie?.get?.call(document) as string,
    set: (text: string) => {
      const dated = text.replace(/; expires=([^;]+)/i, (_match, expires: string) =>
        Date.parse(expires) > Date.now() ? '' : '; expires=Thu, 01 Jan 1970 00:00:00 GMT',
      );
      cookie?.set?.call(document, dated);
    },
  });
}

export class FakeCognito {
  readonly calls: string[] = [];
  private readonly users = new Map<string, FakeUser>();
  private readonly subs = new Map<string, string>();

  constructor(users: readonly FakeUser[]) {
    for (const user of users) {
      this.users.set(user.email, user);
      this.subs.set(user.email, randomUUID());
    }
  }

  async install(page: Page): Promise<void> {
    await page.addInitScript(keepCookiesByTestClock);
    await page.route('https://cognito-idp.ap-southeast-1.amazonaws.com/**', (route) =>
      this.handle(route),
    );
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'POST',
        },
      });
    }
    const operation = (request.headers()['x-amz-target'] ?? '').split('.').pop() ?? '';
    this.calls.push(operation);
    const body = readFields(request.postDataJSON());
    const parameters = readFields(body['AuthParameters'] ?? body['ChallengeResponses']);
    const email = readText(parameters['USERNAME'] ?? body['Username']).toLowerCase();
    const user = this.users.get(email);

    switch (operation) {
      case 'InitiateAuth':
        if (body['AuthFlow'] === 'REFRESH_TOKEN_AUTH') {
          return reply(route, {}, 'NotAuthorizedException');
        }
        return reply(route, {
          ChallengeName: 'PASSWORD_VERIFIER',
          ChallengeParameters: {
            SALT: randomBytes(16).toString('hex'),
            SRP_B: `${randomBytes(255).toString('hex')}01`,
            SECRET_BLOCK: randomBytes(64).toString('base64'),
            USERNAME: email,
            USER_ID_FOR_SRP: email,
          },
        });
      case 'RespondToAuthChallenge':
        if (user === undefined || user.login === 'wrongPassword') {
          return reply(route, {}, 'NotAuthorizedException');
        }
        if (user.login === 'deactivated') {
          return reply(route, {}, 'NotAuthorizedException', 'User is disabled.');
        }
        if (body['ChallengeName'] === 'PASSWORD_VERIFIER' && user.login === 'newPasswordRequired') {
          return reply(route, {
            ChallengeName: 'NEW_PASSWORD_REQUIRED',
            Session: randomUUID(),
            ChallengeParameters: {
              USER_ID_FOR_SRP: email,
              userAttributes: JSON.stringify({ email }),
              requiredAttributes: '[]',
            },
          });
        }
        return reply(route, createTokens(user, this.subs.get(email) ?? randomUUID()));
      case 'ForgotPassword':
        return reply(route, {
          CodeDeliveryDetails: {
            Destination: 'e***@e***',
            DeliveryMedium: 'EMAIL',
            AttributeName: 'email',
          },
        });
      case 'ConfirmForgotPassword':
        return body['ConfirmationCode'] === RESET_CODE
          ? reply(route, {})
          : reply(route, {}, 'CodeMismatchException');
      case 'RevokeToken':
      case 'GlobalSignOut':
        return reply(route, {});
      default:
        return reply(route, {}, 'InvalidParameterException');
    }
  }
}
