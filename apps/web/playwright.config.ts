import { defineConfig, devices } from '@playwright/test';

// Runs against the local stack: the PostgreSQL from Docker Compose must be up (docker compose up -d).
// Playwright starts the API and the web app itself.
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'retain-on-failure',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 780 } } },
  ],
  webServer: [
    {
      command: 'pnpm --dir ../api exec nest start',
      url: 'http://localhost:3000/health',
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
      env: {
        APP_ENV: 'local',
        APP_PORT: '3000',
        APP_WEB_ORIGIN: 'http://localhost:4200',
        APP_LOG_LEVEL: 'warn',
        DB_URL:
          process.env['DB_URL'] ?? 'postgresql://emmaworks:emmaworks@localhost:5432/emmaworks',
        // Not a real user pool: the web app's Cognito calls are faked (e2e/support/fake-cognito.ts).
        COGNITO_USER_POOL_ID: 'ap-southeast-1_Fake',
        COGNITO_CLIENT_ID: 'fake-web-client',
        // Screens of phase 3 get their API answers from e2e/support/fake-api.ts; the real API
        // serves only the health check here.
        SES_FROM_ADDRESS: 'no-reply@example.com',
        APP_WEB_URL: 'http://localhost:4200',
        // Not used: document routes are faked too.
        DOCUMENTS_BUCKET: 'fake-documents',
      },
    },
    {
      command: 'pnpm ng serve --port 4200',
      url: 'http://localhost:4200',
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
  ],
});
