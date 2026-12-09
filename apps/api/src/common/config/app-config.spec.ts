import { loadAppConfig } from './app-config';

const LOCAL = {
  APP_ENV: 'local',
  DB_URL: 'postgresql://user:pass@localhost:5432/db',
  COGNITO_USER_POOL_ID: 'ap-southeast-1_TestPool1',
  COGNITO_CLIENT_ID: 'test-client',
  SES_FROM_ADDRESS: 'no-reply@example.com',
  APP_WEB_URL: 'http://localhost:4200',
  DOCUMENTS_BUCKET: 'emmaworks-test-documents',
  COLUMN_KEY: 'a2V5',
};

describe('loadAppConfig', () => {
  it('reads local settings and applies defaults', async () => {
    await expect(loadAppConfig(LOCAL)).resolves.toEqual({
      environment: 'local',
      port: 3000,
      webOrigin: null,
      logLevel: 'info',
      databaseUrl: LOCAL.DB_URL,
      databasePoolMax: 5,
      cognitoUserPoolId: 'ap-southeast-1_TestPool1',
      cognitoClientId: 'test-client',
      sesFromAddress: 'no-reply@example.com',
      webUrl: 'http://localhost:4200',
      documentsBucket: 'emmaworks-test-documents',
      columnEncryptionKey: 'a2V5',
    });
  });

  it.each([
    'COGNITO_USER_POOL_ID',
    'COGNITO_CLIENT_ID',
    'SES_FROM_ADDRESS',
    'APP_WEB_URL',
    'DOCUMENTS_BUCKET',
  ])('refuses a missing %s', async (name) => {
    await expect(loadAppConfig({ ...LOCAL, [name]: '' })).rejects.toThrow(name);
  });

  it('refuses an unknown environment name', async () => {
    await expect(loadAppConfig({ ...LOCAL, APP_ENV: 'prod' })).rejects.toThrow('APP_ENV');
  });

  it('refuses a missing database URL', async () => {
    await expect(loadAppConfig({ ...LOCAL, DB_URL: undefined })).rejects.toThrow('DB_URL');
  });

  it('leaves the column key empty where none is given, as for the Scheduled Jobs', async () => {
    await expect(loadAppConfig({ ...LOCAL, COLUMN_KEY: undefined })).resolves.toMatchObject({
      columnEncryptionKey: null,
    });
  });

  it.each(['0', '-1', '1.5', 'abc'])('refuses DB_POOL_MAX=%s', async (value) => {
    await expect(loadAppConfig({ ...LOCAL, DB_POOL_MAX: value })).rejects.toThrow('DB_POOL_MAX');
  });

  it('accepts DB_POOL_MAX=1, the smallest pool', async () => {
    await expect(loadAppConfig({ ...LOCAL, DB_POOL_MAX: '1' })).resolves.toMatchObject({
      databasePoolMax: 1,
    });
  });
});
