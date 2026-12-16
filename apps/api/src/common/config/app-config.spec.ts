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
  describe('given the settings of a local run', () => {
    it('when local settings are read, then the defaults fill the rest', async () => {
      const config = await loadAppConfig(LOCAL);

      expect(config).toEqual({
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
    ])('when %s is missing, then the settings are refused', async (name) => {
      const config = loadAppConfig({ ...LOCAL, [name]: '' });

      await expect(config).rejects.toThrow(name);
    });

    it('when the environment name is unknown, then the settings are refused', async () => {
      const config = loadAppConfig({ ...LOCAL, APP_ENV: 'prod' });

      await expect(config).rejects.toThrow('APP_ENV');
    });

    it('when the database URL is missing, then the settings are refused', async () => {
      const config = loadAppConfig({ ...LOCAL, DB_URL: undefined });

      await expect(config).rejects.toThrow('DB_URL');
    });

    it('when no column key is given, as for the Scheduled Jobs, then it stays empty', async () => {
      const config = await loadAppConfig({ ...LOCAL, COLUMN_KEY: undefined });

      expect(config.columnEncryptionKey).toBeNull();
    });

    it.each(['0', '-1', '1.5', 'abc'])(
      'when DB_POOL_MAX is %s, then the settings are refused',
      async (value) => {
        const config = loadAppConfig({ ...LOCAL, DB_POOL_MAX: value });

        await expect(config).rejects.toThrow('DB_POOL_MAX');
      },
    );

    it('when DB_POOL_MAX is 1, the smallest pool, then it is accepted', async () => {
      const config = await loadAppConfig({ ...LOCAL, DB_POOL_MAX: '1' });

      expect(config.databasePoolMax).toBe(1);
    });
  });
});
