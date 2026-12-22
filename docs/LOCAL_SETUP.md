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

Apply the migrations the local database does not have yet, after the first run and after every pull that adds one to `apps/api/prisma/migrations/`:

```sh
(cd apps/api && set -a && . ./.env && set +a && pnpm exec prisma migrate deploy)
```

Without them, the API fails with "The column … does not exist in the current database".

Then, in two terminals:

```sh
pnpm --filter @emmaworks/api start   # API on http://localhost:3000, Swagger UI on /docs
pnpm --filter @emmaworks/web start   # web app on http://localhost:4200
```

The web app reads the API URL and the user pool from `apps/web/src/environments/environment.ts`.

## Log in

There is no local user pool: the web app logs in to the **staging** user pool, and the API accepts its tokens.

1. In `apps/api/.env`, set `COGNITO_USER_POOL_ID` and `COGNITO_CLIENT_ID` to the stack outputs `UserPoolId` and `UserPoolClientId` of staging ([DEPLOY_RUNBOOK.md B5](DEPLOY_RUNBOOK.md#b5-get-the-outputs)). `environment.ts` already holds the same two values.
2. Log in at http://localhost:4200 with a staging user. The first users are created with [DEPLOY_RUNBOOK.md H](DEPLOY_RUNBOOK.md#h-create-the-first-users); that Admin invites the others in the app.
3. To give the user an account in the local database, insert it as in [DEPLOY_RUNBOOK.md H2](DEPLOY_RUNBOOK.md#h2-create-the-admin-account) for an Admin, or [H3](DEPLOY_RUNBOOK.md#h3-create-the-manager-and-the-hr-user) for a Manager and an HR user, with `psql postgresql://emmaworks:emmaworks@localhost:5432/emmaworks`.

Inviting, deactivating and changing roles from the local API change the **staging** user pool and send email through the **staging** SES; downloading and deleting documents and exporting the monthly timesheet use the **staging** documents bucket (`DOCUMENTS_BUCKET`). Uploading does not work locally: the bucket accepts uploads only from the staging web app. They need the developer's AWS profile in the environment of the API: `AWS_PROFILE=<profile name> AWS_REGION=ap-southeast-1`. The profile needs the Cognito, SES and S3 actions of the API function (`infra/lib/api-function.ts`).

Automated tests need no user pool and no SES: API tests sign their own tokens and fake the Cognito admin calls and SES (`apps/api/test/support/`); end-to-end tests fake Cognito (`apps/web/e2e/support/fake-cognito.ts`) and the API routes of the screens (`apps/web/e2e/support/fake-api.ts`).

## Check

The same checks as CI (`.github/workflows/ci.yml`):

| Check | Command |
| --- | --- |
| Lint | `pnpm lint` |
| Format | `pnpm format:check` (fix with `pnpm format`) |
| Types | `pnpm typecheck` |
| Build | `pnpm build` |
| Unit tests | `pnpm test` |
| API tests (needs the database) | `pnpm --filter @emmaworks/api test:api` with the settings of `.env` in the environment. They create, migrate and empty their own database `emmaworks_test` (or `DB_TEST_URL`), and refuse a database whose name does not end in `_test` |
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
