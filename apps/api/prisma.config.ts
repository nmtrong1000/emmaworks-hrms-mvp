import { defineConfig } from 'prisma/config';

/** The schema of every table, including Prisma's own `_prisma_migrations` (ADR 0014). */
const DATABASE_SCHEMA = 'hrms';

// The Prisma CLI (generate, migrate) runs outside Nest, so it reads the direct connection here.
// `prisma generate` does not connect, so a placeholder keeps it working without a database.
const url = new URL(process.env['DB_DIRECT_URL'] ?? 'postgresql://localhost:5432/unset');
// Without it, Prisma keeps its migration history in `public`, which the Data API exposes.
url.searchParams.set('schema', DATABASE_SCHEMA);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: url.toString() },
});
