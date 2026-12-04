---
id: adr-0014
status: accepted
date: 2026-12-04
---

# ADR 0014: Tables in the `hrms` schema, outside the Supabase Data API

## Context

Supabase serves a REST and GraphQL Data API next to PostgreSQL. It exposes the `public` schema and grants the `anon` and `authenticated` roles access to its tables; the anon key that reaches it is public by design. Prisma creates tables in `public` unless told otherwise, so in phase 3 every table of the app was readable and writable through the Data API ("Unrestricted" in Supabase). The app does not use the Data API: the API Function connects to PostgreSQL through Prisma as the owner of the tables (ADR 0003, ADR 0007).

## Decision

- Every table and enum of the app is in the schema `hrms`, declared in `schema.prisma` with `schemas = ["hrms"]` and `@@schema("hrms")`.
- `hrms` is not in the Data API's exposed schemas, and `anon` and `authenticated` get no grant on it.
- The API reaches `hrms` as before; SQL written by hand names the schema: `hrms.user_accounts`.

## Alternatives

- **Tables in `public` with row level security on and no policy:** not chosen. Every new table needs its own statement in hand-written migration SQL, and a table that misses it is open again.
- **Turning the Data API off in each Supabase project:** a manual setting per project, outside the code; tables stay open if it is turned on again.

## Consequences

- No table of the app is reachable through the Data API, including tables of later phases, without any step per table.
- The first migration creates the schema. Staging, whose tables were created in `public` in phase 3, is emptied and migrated again.
- Hand-written SQL, in the runbook and in tests, puts `hrms.` before table names.
