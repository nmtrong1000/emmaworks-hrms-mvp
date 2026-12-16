import { execFileSync } from 'node:child_process';
import { getTestDatabaseUrl } from './test-database';

export default function setUpTestDatabase(): void {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: `${__dirname}/../..`,
    env: { ...process.env, DB_DIRECT_URL: getTestDatabaseUrl() },
    stdio: 'inherit',
  });
}
