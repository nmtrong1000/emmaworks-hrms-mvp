import { execFileSync } from 'node:child_process';
import { getTestDatabaseUrl } from './test-database';

/** Creates the test database if needed and applies the migrations, once before all API tests. */
export default function setUpTestDatabase(): void {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: `${__dirname}/../..`,
    env: { ...process.env, DB_DIRECT_URL: getTestDatabaseUrl() },
    stdio: 'inherit',
  });
}
