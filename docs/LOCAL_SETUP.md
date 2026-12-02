# Local setup

How to run Emmaworks on a developer machine.

## Needs

- Node.js 24 or later (`.nvmrc`) and pnpm (the version in `package.json`, `packageManager`), for example with `corepack enable`.
- Docker, for the local PostgreSQL.

## First run

```sh
pnpm install                      # also generates the Prisma client
cp apps/api/.env.example apps/api/.env
docker compose up -d --wait       # PostgreSQL on localhost:5432
```

## Run

In two terminals:

```sh
pnpm --filter @emmaworks/api start   # API on http://localhost:3000, Swagger UI on /docs
pnpm --filter @emmaworks/web start   # web app on http://localhost:4200
```

The web app reads the API URL from `apps/web/src/environments/environment.ts`.

## Check

The same checks as CI (`.github/workflows/ci.yml`):

| Check | Command |
| --- | --- |
| Lint | `pnpm lint` |
| Format | `pnpm format:check` (fix with `pnpm format`) |
| Types | `pnpm typecheck` |
| Build | `pnpm build` |
| Unit tests | `pnpm test` |
| API tests (needs the database) | `pnpm --filter @emmaworks/api test:api` with the settings of `.env` in the environment |
| End-to-end tests (needs the database) | `pnpm --filter @emmaworks/web e2e` (first time: `pnpm --filter @emmaworks/web exec playwright install chromium`) |

## After changing a DTO

Regenerate the API contract and the web app's types, and commit both:

```sh
pnpm --filter @emmaworks/api openapi
pnpm --filter @emmaworks/web api-types
```

## After changing `schema.prisma`

```sh
pnpm --filter @emmaworks/api exec prisma migrate dev --name <what_changes>
```

The `DB_DIRECT_URL` of `.env` must be in the environment. Rules: [conventions/DATABASE.md](conventions/DATABASE.md).
