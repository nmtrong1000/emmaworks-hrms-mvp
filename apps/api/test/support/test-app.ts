import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@api/app.module';
import { TokenVerifier } from '@api/common/auth/token-verifier';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService } from '@api/common/files/file.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailSender } from '@api/common/mail/mail.service';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './fakes';
import { getTestDatabaseUrl } from './test-database';

const USER_POOL_ID = 'ap-southeast-1_TestPool1';
const CLIENT_ID = 'test-web-client';
const ISSUER = `https://cognito-idp.ap-southeast-1.amazonaws.com/${USER_POOL_ID}`;
const KEY_ID = 'test-key';

// Tokens are signed with this key pair; the API is given its public key instead of Cognito's.
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;

function encodeBase64Url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export interface TokenOptions {
  readonly groups?: readonly string[];
  readonly sub?: string;
  readonly expiresIn?: number;
  readonly tokenUse?: 'access' | 'id';
  readonly clientId?: string;
  readonly wrongKey?: boolean;
}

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

export interface TestFakes {
  readonly directory: FakeUserDirectory;
  readonly mail: FakeMailSender;
  readonly files: FakeFileService;
}

/** Column encryption key of the tests: 32 bytes, not a secret. */
export const TEST_COLUMN_KEY = Buffer.alloc(32, 7).toString('base64');

export function setTestSettings(): void {
  process.env['DB_URL'] = getTestDatabaseUrl();
  // As on Lambda, so a request that needs a second connection fails here too.
  process.env['DB_POOL_MAX'] = '1';
  process.env['COGNITO_USER_POOL_ID'] = USER_POOL_ID;
  process.env['COGNITO_CLIENT_ID'] = CLIENT_ID;
  process.env['COLUMN_KEY'] = TEST_COLUMN_KEY;
  process.env['DOCUMENTS_BUCKET'] = 'test-documents';
}

export async function createTestApp(
  fakes: TestFakes = {
    directory: new FakeUserDirectory(),
    mail: new FakeMailSender(),
    files: new FakeFileService(),
  },
): Promise<INestApplication> {
  setTestSettings();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(UserDirectory)
    .useValue(fakes.directory)
    .overrideProvider(MailSender)
    .useValue(fakes.mail)
    .overrideProvider(FileService)
    .useValue(fakes.files)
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

const ANNUAL_BALANCE_RULE = {
  daysPerMonth: '1',
  carryOverCap: '6',
  yearlyRules: [
    { gender: 'MALE', minServiceYears: 1, yearlyDays: '14' },
    { gender: 'FEMALE', minServiceYears: 1, yearlyDays: '16.5' },
  ],
};

export const RATES_OF_2027 = {
  employeeSocialRate: '8',
  employeeHealthRate: '1.5',
  employeeUnemploymentRate: '1',
  employerHealthRate: '3',
  employerUnemploymentRate: '1',
  unionFeeRate: '2',
  socialHealthCap: '50600000',
  unemploymentCap: '114000000',
  personalDeduction: '15500000',
  dependantDeduction: '6200000',
  taxBrackets: [
    { upTo: '10000000', rate: '5' },
    { upTo: '30000000', rate: '10' },
    { upTo: '60000000', rate: '20' },
    { upTo: '100000000', rate: '30' },
    { upTo: null, rate: '35' },
  ],
  flatTaxRate: '10',
  flatTaxThreshold: '5000000',
};

export async function clearDatabase(app: { get: INestApplication['get'] }): Promise<void> {
  const prisma = app.get(PrismaService);
  await prisma.$executeRawUnsafe(
    'TRUNCATE hrms.audit_log_entries, hrms.user_accounts, hrms.profile_change_requests, hrms.employee_documents, hrms.attendance_records, hrms.shift_assignments, hrms.employees, hrms.departments, hrms.positions, hrms.shifts, hrms.working_calendar_entries, hrms.allowance_types, hrms.company_details, hrms.contract_templates, hrms.pay_period_cut_offs, hrms.payroll_rate_sets CASCADE',
  );
  // Leave types and the balance rule of annual leave are reference data of the migration: tests
  // put them back.
  await prisma.$executeRawUnsafe('DELETE FROM hrms.leave_types WHERE code IS NULL');
  await prisma.$executeRawUnsafe('UPDATE hrms.leave_types SET active = true');
  await prisma.$executeRawUnsafe(
    "UPDATE hrms.leave_types SET color = '#c25700' WHERE code = 'SICK'",
  );
  await prisma.$executeRawUnsafe(
    `UPDATE hrms.leave_types SET balance_rule = '${JSON.stringify(ANNUAL_BALANCE_RULE)}' WHERE code = 'ANNUAL'`,
  );
  // As in the migration.
  await prisma.payrollRateSet.createMany({
    data: [
      { ...RATES_OF_2027, effectiveFrom: new Date('2027-01-01'), employerSocialRate: '17.5' },
      { ...RATES_OF_2027, effectiveFrom: new Date('2027-02-01'), employerSocialRate: '17.3' },
    ],
  });
}
