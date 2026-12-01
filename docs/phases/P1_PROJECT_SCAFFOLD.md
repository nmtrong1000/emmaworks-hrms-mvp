---
phase: 1
status: in-progress
---

# Phase 1: Project scaffold

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

The team opens the staging home page, sees "Hello", and sees that the web app, the API and the staging database are connected.

## Scope

**In:** pnpm workspace, web app, API, ESLint and Prettier, CDK staging stacks (API Gateway, Lambda, S3, CloudFront, Parameter Store, ACM certificates), staging subdomains of `emmaworks.store`, Supabase staging project, Prisma setup with an empty schema, OpenAPI-generated types, health route, CI checks, manual staging deployment, log retention, request rate limit, database-backed staging display.

**Out:** Login (phase 2).

## Tasks

- [x] **T-1.01** `docs` Set up the pnpm workspace and package structure
  - Rule: — · Depends on: —
- [x] **T-1.02** `web` Scaffold the web app with shared lint and format configuration
  - Rule: BRD 2 · Depends on: T-1.01
- [x] **T-1.03** `api` Scaffold the API with shared lint and format configuration
  - Rule: NFR-08, NFR-14 · Depends on: T-1.01
- [x] **T-1.04** `infra` Scaffold the infrastructure project with shared lint and format configuration
  - Rule: — · Depends on: T-1.01
- [x] **T-1.05** `api` Set up Prisma with an empty schema and the database connection
  - Rule: — · Depends on: T-1.03
- [x] **T-1.06** `api` Add the health check and API contract
  - Rule: — · Depends on: T-1.03
- [x] **T-1.07** `web` Generate API types from the API contract
  - Rule: — · Depends on: T-1.06
- [x] **T-1.08** `infra` Define staging resources, subdomains and certificates, secret access, log retention and request rate limit
  - Rule: NFR-14, NFR-17, NFR-21 · Depends on: T-1.04, T-1.06
- [x] **T-1.09** `infra` Connect the staging API to the Supabase staging database
  - Rule: NFR-06 · Depends on: T-1.05, T-1.08
- [x] **T-1.10** `ci` Check changes on every pull request and push to `main` (no deploy)
  - Rule: — · Depends on: T-1.02, T-1.03, T-1.04, T-1.05, T-1.06, T-1.08, T-1.09
- [x] **T-1.11** `web` Show "Hello" and the API and database status, read through the health route, on the home page
  - Rule: — · Depends on: T-1.07, T-1.09, T-1.10
- [x] **T-1.12** `docs` Document local setup and the manual staging deployment (bootstrap, parameters, migration, deploy, smoke check)
  - Rule: — · Depends on: T-1.01, T-1.10

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-1.01 | — | The staging home page shows "Hello". | Opening `https://hrms-staging.emmaworks.store` shows "Hello". |
| AC-1.02 | — | The home page shows that the API and the staging database are reachable, read through the health route. | The home page shows API: up, Database: up and the current time returned by the staging database. |

## Open questions

None.

## Decisions

- Staging is deployed by the user from their own machine into the AWS account of their choice; CI only checks changes (lint, format, type check, build, tests) and does not deploy. The CDK app takes the account from the deployer's AWS credentials and no account ID is committed. Reason: the user wants to receive the code with CI passing and deploy it themselves. (Open question 1)
- Staging runs in `ap-southeast-1` (Singapore), per [ADR 0005](../decisions/0005_SINGAPORE_REGION.md). Reason: recommended answer. (Open question 2)
- Staging uses subdomains of `emmaworks.store`, whose DNS stays at GoDaddy: the web app at `hrms-staging.emmaworks.store`, the API at `api.hrms-staging.emmaworks.store`. The user adds the DNS records by hand. The web app takes the API URL from `environment.staging.ts` at build. Reason: the domain already exists and its main site must not change. (Open question 3, changed at HUMAN REVIEW round 1)
- Staging uses a dedicated Supabase project on the Free plan. Reason: recommended answer. (Open question 5)
- The database connection strings are stored in AWS Parameter Store as `SecureString` parameters, created by the user before deploying. Reason: recommended answer, matches [ADR 0004](../decisions/0004_LAMBDA_OUTSIDE_VPC.md). (Open question 6)
- Phase 1 has no tables and no migration: the Prisma schema is empty and the staging database stays empty. The staging page shows what the health route reads from the database (`SELECT now()`), not employee data. Reason: the user does not want a schema before it is needed; this also keeps every data route behind login. (Open question 7, round 2)
- The health route is the only API route that does not require a token; NFR-08 is updated to say so. Reason: login comes in phase 2 and a health check must work without it. (Open question 8)

## Deviations

- Staging is deployed by hand by the user, not by CI as [WORKFLOW.md](../WORKFLOW.md), [README.md](../../README.md) and [ADR 0009](../decisions/0009_AWS_CDK.md) describe; CI only checks changes. This applies to phase 1 only; deploying from CI comes in a later phase. Reason: the user wants to receive the code with CI passing and deploy it themselves (Open question 1). Accepted by the user at PLANNING.
- No Prisma model and no first migration, although the phase scope listed them; the first table comes with the phase that needs it. Reason: Open question 7, round 2. Accepted by the user at PLANNING.
- The web app's certificate is in the stack `Emmaworks-Staging-Certificate` in `us-east-1`, not in `ap-southeast-1` as the infra review checklist asks for every stack: CloudFront only uses certificates from `us-east-1`. The stack holds the certificate only. Accepted by the user at HUMAN REVIEW round 1.
- Staging is deployed from the branch `feat/project-scaffold` before the pull request is merged, not after the merge as [WORKFLOW.md](../WORKFLOW.md) orders COMMIT and DEPLOY STAGING. The pull request is merged once the smoke checks pass. Accepted by the user at HUMAN REVIEW round 1.

## Verification

None.
