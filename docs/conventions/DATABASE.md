# Database

Rules for writing `apps/api/prisma/schema.prisma` and migrations. Names are in [NAMING.md](NAMING.md); query rules are in the API review checklist.

## Schema

- Every model and enum is in the PostgreSQL schema `hrms`: `@@schema("hrms")` ([ADR 0014](../decisions/0014_HRMS_DATABASE_SCHEMA.md)). Nothing goes in `public`.
- Every model has `id` (UUID), `createdAt` and `updatedAt`.
- Money and fractional days are `Decimal` with an explicit precision, never `Float`.
- No soft delete: no `deletedAt` column. Data that must be kept has a status.

## Migrations

- One migration per change.
- Renaming or dropping a column that deployed code uses takes two migrations in two releases: add and copy first, drop later.
- Hand-written SQL in a migration has a comment saying why.
- A migration changes the schema only. It never adds data.
