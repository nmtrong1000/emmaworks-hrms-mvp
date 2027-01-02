// Deletes the local database, runs the migrations and loads new mock data. Local only.
//
//   pnpm --filter @emmaworks/api db:reset
import { execFileSync } from 'node:child_process';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const { hostname } = new URL(process.env.DB_DIRECT_URL ?? '');
if (!LOCAL_HOSTS.includes(hostname)) {
  throw new Error('DB_DIRECT_URL is not a local database: nothing was deleted');
}

const run = (command, args, input) =>
  execFileSync(command, args, {
    input,
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
  });
const prisma = (args, input) => run('prisma', args, input);

// First, so a wrong setting stops the run before anything is deleted.
run(process.execPath, ['scripts/generate-seed.mjs']);
prisma(['db', 'execute', '--stdin'], 'DROP SCHEMA IF EXISTS hrms CASCADE;');
prisma(['migrate', 'deploy']);
prisma(['db', 'execute', '--file', 'prisma/seed.sql']);
console.log('The local database is new. Log in again with the accounts of SEED_ACCOUNTS.');
