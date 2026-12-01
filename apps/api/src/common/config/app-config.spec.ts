import { loadAppConfig } from './app-config';

const LOCAL = {
  APP_ENV: 'local',
  DB_URL: 'postgresql://user:pass@localhost:5432/db',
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
    });
  });

  it('refuses an unknown environment name', async () => {
    await expect(loadAppConfig({ ...LOCAL, APP_ENV: 'prod' })).rejects.toThrow('APP_ENV');
  });

  it('refuses a missing database URL', async () => {
    await expect(loadAppConfig({ APP_ENV: 'local' })).rejects.toThrow('DB_URL');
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
