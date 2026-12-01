import { defineConfig } from 'prisma/config';

// The Prisma CLI (generate, migrate) runs outside Nest, so it reads the direct connection here.
// `prisma generate` does not connect, so a placeholder keeps it working without a database.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env['DB_DIRECT_URL'] ?? 'postgresql://localhost:5432/unset',
  },
});
