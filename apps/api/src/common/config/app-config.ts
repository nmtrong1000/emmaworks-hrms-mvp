import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

export const APP_ENVIRONMENTS = ['local', 'staging', 'production'] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

export const LOG_LEVELS = ['error', 'warn', 'info', 'debug'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface AppConfig {
  readonly environment: AppEnvironment;
  readonly port: number;
  readonly webOrigin: string | null;
  readonly logLevel: LogLevel;
  readonly databaseUrl: string;
  readonly databasePoolMax: number;
  /** User pool and web app client whose access tokens the API accepts (ADR 0012). */
  readonly cognitoUserPoolId: string;
  readonly cognitoClientId: string;
  /** Address every email is sent from, on the SES identity of the company domain. */
  readonly sesFromAddress: string;
  /** Address of the web app, used in links inside emails. */
  readonly webUrl: string;
  /** S3 bucket of employee documents (File Service). */
  readonly documentsBucket: string;
  /**
   * Master key of the column encryption, base64 (ADR 0017). Null where nothing is encrypted or
   * decrypted, such as the Scheduled Jobs.
   */
  readonly columnEncryptionKey: string | null;
}

/** Injection token of the AppConfig provider. */
export const APP_CONFIG = Symbol('APP_CONFIG');

type Environment = Readonly<Record<string, string | undefined>>;

function readRequired(env: Environment, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing setting ${name}`);
  }
  return value;
}

function parseOneOf<T extends string>(values: readonly T[], value: string, name: string): T {
  const match = values.find((item) => item === value);
  if (match === undefined) {
    throw new Error(`Setting ${name} must be one of ${values.join(', ')}`);
  }
  return match;
}

function parsePositiveInteger(value: string, name: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Setting ${name} must be a positive integer`);
  }
  return parsed;
}

async function readSecureParameter(name: string): Promise<string> {
  const ssm = new SSMClient({});
  const result = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  const value = result.Parameter?.Value;
  if (value === undefined || value === '') {
    throw new Error(`Parameter ${name} is empty`);
  }
  return value;
}

/** A setting read from Parameter Store when `<name>_PARAM` is set, else from `<name>` itself. */
async function readSecret(env: Environment, name: string): Promise<string | undefined> {
  const parameter = env[`${name}_PARAM`];
  if (parameter !== undefined && parameter !== '') {
    return readSecureParameter(parameter);
  }
  const value = env[name];
  return value === '' ? undefined : value;
}

/**
 * Reads every setting once, when the app starts. The only place that reads process.env.
 * On Lambda the secrets come from Parameter Store (DB_URL_PARAM, COLUMN_KEY_PARAM); locally
 * from DB_URL and COLUMN_KEY.
 */
export async function loadAppConfig(env: Environment = process.env): Promise<AppConfig> {
  const [databaseUrl, columnEncryptionKey] = await Promise.all([
    readSecret(env, 'DB_URL'),
    readSecret(env, 'COLUMN_KEY'),
  ]);
  if (databaseUrl === undefined) {
    throw new Error('Missing setting DB_URL');
  }

  return {
    environment: parseOneOf(APP_ENVIRONMENTS, readRequired(env, 'APP_ENV'), 'APP_ENV'),
    port: parsePositiveInteger(env['APP_PORT'] ?? '3000', 'APP_PORT'),
    webOrigin: env['APP_WEB_ORIGIN'] ?? null,
    logLevel: parseOneOf(LOG_LEVELS, env['APP_LOG_LEVEL'] ?? 'info', 'APP_LOG_LEVEL'),
    databaseUrl,
    databasePoolMax: parsePositiveInteger(env['DB_POOL_MAX'] ?? '5', 'DB_POOL_MAX'),
    cognitoUserPoolId: readRequired(env, 'COGNITO_USER_POOL_ID'),
    cognitoClientId: readRequired(env, 'COGNITO_CLIENT_ID'),
    sesFromAddress: readRequired(env, 'SES_FROM_ADDRESS'),
    webUrl: readRequired(env, 'APP_WEB_URL'),
    documentsBucket: readRequired(env, 'DOCUMENTS_BUCKET'),
    columnEncryptionKey: columnEncryptionKey ?? null,
  };
}
