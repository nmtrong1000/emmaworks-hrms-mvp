---
id: adr-0007
status: accepted
date: 2026-11-29
---

# ADR 0007: Prisma as the ORM

## Context

The API is one NestJS application on Lambda (ADR 0002) that talks to PostgreSQL on Supabase through the Supavisor pooler in transaction mode (ADR 0003). The data model is relational: employees, departments, positions, contracts, attendance, leave, holidays and the audit log. The schema will change often during development, and every change must reach staging and production through CI as a migration. Each module adds to the Lambda bundle and to start-up time, and the first request after a quiet period must answer in 2 s or less.

## Decision

Use Prisma for the schema, the migrations and the queries. `schema.prisma` is the single source of truth for the data model. Migrations are generated with `prisma migrate dev` and applied in CI with `prisma migrate deploy` over the direct connection (port 5432). The Lambda functions query through the Supavisor pooler (port 6543). The client is bundled with esbuild using the TypeScript query compiler and the `pg` driver adapter, so no native query engine binary is shipped.

## Alternatives

- **TypeORM:** rejected. Entity decorators fit NestJS, but query results are less strictly typed, and generated migrations often need manual fixes.
- **Drizzle:** rejected. Lighter and close to SQL, but its migration tooling is less mature, and the schema is spread across TypeScript files instead of one readable model.
- **Kysely or plain SQL:** rejected. Good typing and control, but no schema or migration tooling, so we would build and maintain that ourselves.

## Consequences

- Query results are fully typed from the schema, so a renamed column breaks the build instead of production.
- One schema file is easy to review in pull requests and to compare with the BRD.
- Cold start must be measured. If the client pushes the first request over 2 s, the fix is the bundle and the client setup, not the ORM choice.
- Transaction mode on Supavisor does not keep a session, so session features (session `SET`, advisory locks held across queries, `LISTEN`) cannot be used.
- Column-level encryption of national ID numbers and bank accounts, and writing the audit log, are done in the application through Prisma client extensions, not by the database.
- Complex report queries can fall back to `$queryRaw` with typed results where the Prisma query API is not enough.
