# Database

Rules for writing `apps/api/prisma/schema.prisma`, migrations and seed scripts. Names are in [NAMING.md](NAMING.md); query rules are in the API review checklist.

## Schema

- Every model and enum is in the PostgreSQL schema `hrms`: `@@schema("hrms")` ([ADR 0014](../decisions/0014_HRMS_DATABASE_SCHEMA.md)). Nothing goes in `public`.
- Every model has `id` (UUID), `createdAt` and `updatedAt`.
- Money and fractional days are `Decimal` with an explicit precision, never `Float`.
- No soft delete: no `deletedAt` column. Data that must be kept has a status.

## Migrations

- One migration per change.
- Renaming or dropping a column that deployed code uses takes two migrations in two releases: add and copy first, drop later.
- Hand-written SQL in a migration has a comment saying why.

## Seed

- `apps/api/prisma/seed.ts` holds only the reference data every environment needs: leave types, public holidays.
- Running it twice gives the same result.
- Demo data for local development is in `apps/api/prisma/seed-demo.ts`.
