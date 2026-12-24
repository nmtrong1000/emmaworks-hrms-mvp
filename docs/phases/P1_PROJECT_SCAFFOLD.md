---
phase: 1
status: done
---

# Phase 1: Project scaffold

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today there is no app: nothing to build features on and nowhere to run them. This phase puts an empty web app, API and database on staging, connected to each other, with checks on every pull request. The team opens the staging home page and sees that all three are up.

## In Scope

- Workspace with the web app, the API and the infrastructure
- Empty database schema on staging
- Health check of the API and the database
- API types generated for the web app
- Staging resources and subdomains of `emmaworks.store`
- Log retention and request rate limit
- CI checks on every pull request
- Staging deployment by hand
- Home page with the status of the system

## Out of Scope

- Login

## Tasks

### Database

- [x] **T-1.01**: Connect the API to a PostgreSQL database with an empty schema. No table exists yet; the API can only ask the database for its current time.
  - Rule: — · Depends on: T-1.02

### API

- [x] **T-1.02**: Create the API project with lint and format rules. It starts on a developer machine and reads its secrets from the environment, never from the code.
  - Rule: NFR-08, NFR-14 · Depends on: T-1.07
- [x] **T-1.03**: Add the health check and the API contract. The health check says whether the API and the database are up, returns the database time, and needs no login.
  - Rule: — · Depends on: T-1.02

### Web

- [x] **T-1.04**: Create the web app project with lint and format rules. It starts on a developer machine, with Vietnamese and English texts in separate files.
  - Rule: BRD v1.2 · Depends on: T-1.07
- [x] **T-1.05**: Generate the web app's API types from the API contract. A change to the contract that the web app does not follow fails the type check.
  - Rule: — · Depends on: T-1.03
- [x] **T-1.06**: Show "Hello" and the status of the system on the home page. The user sees whether the API and the database are up, and the database time.
  - Rule: — · Depends on: T-1.05, T-1.10, T-1.11

### Infra

- [x] **T-1.07**: Create one workspace for the web app, the API and the infrastructure. One install and one command per check cover all three.
  - Rule: — · Depends on: —
- [x] **T-1.08**: Create the infrastructure project with lint and format rules. It describes the AWS resources of an environment in code.
  - Rule: — · Depends on: T-1.07
- [x] **T-1.09**: Define the staging resources: web hosting, API, subdomains, certificates and access to secrets. Logs are deleted after 30 days, and requests over the rate limit are refused.
  - Rule: NFR-14, NFR-17, NFR-21 · Depends on: T-1.03, T-1.08
- [x] **T-1.10**: Connect the staging API to the Supabase staging database. The API reads the connection string from Parameter Store when it starts.
  - Rule: NFR-06 · Depends on: T-1.01, T-1.09
- [x] **T-1.11**: Run lint, format check, type check, build and tests on every pull request and push to `main`. A failed check shows on the pull request; nothing is deployed.
  - Rule: — · Depends on: T-1.01, T-1.02, T-1.03, T-1.04, T-1.08, T-1.09, T-1.10

### Docs

- [x] **T-1.12**: Write the local setup guide and the staging deploy runbook. A developer can run the app locally, and deploy and check staging, by following the steps in order.
  - Rule: — · Depends on: T-1.07, T-1.11

## Acceptance criteria

### AC-1.01

- **Definition**: The staging home page shows "Hello".
- **Rule**: —
- **Example**:
  - Given staging is deployed, when anyone opens `https://hrms-staging.emmaworks.store`, then the page shows "Hello".

### AC-1.02

- **Definition**: The home page shows whether the API and the staging database are up, with the current time of the database.
- **Rule**: —
- **Example**:
  - Given the API and the database are running, when anyone opens the home page, then "Trạng thái hệ thống" shows API "Hoạt động", database "Hoạt động" and the current database time.

## Decisions

- Staging is deployed by the user from their own machine into the AWS account of their choice; CI only checks changes (lint, format, type check, build, tests) and does not deploy. The CDK app takes the account from the deployer's AWS credentials and no account ID is committed. Reason: the user wants to receive the code with CI passing and deploy it themselves.
- Staging runs in `ap-southeast-1` (Singapore), per [ADR 0005](../decisions/0005_SINGAPORE_REGION.md).
- Staging uses subdomains of `emmaworks.store`, whose DNS stays at GoDaddy: the web app at `hrms-staging.emmaworks.store`, the API at `api.hrms-staging.emmaworks.store`. The user adds the DNS records by hand. The web app takes the API URL from `environment.staging.ts` at build. Reason: the domain already exists and its main site must not change.
- Staging uses a dedicated Supabase project on the Free plan.
- The database connection strings are stored in AWS Parameter Store as `SecureString` parameters, created by the user before deploying. Reason: [ADR 0004](../decisions/0004_LAMBDA_OUTSIDE_VPC.md).
- This phase has no tables and no migration: the Prisma schema is empty and the staging database stays empty. The staging page shows what the health route reads from the database (`SELECT now()`), not employee data. Reason: the user does not want a schema before it is needed; this also keeps every data route behind login.
- The health route is the only API route that does not require a token; NFR-08 is updated to say so. Reason: login comes later and a health check must work without it.
- The web app's certificate is in its own stack in `us-east-1`, not in `ap-southeast-1` like the rest. Reason: CloudFront only uses certificates from `us-east-1`.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-1.01 | ✅ | The user saw "Hello" in the browser. |
| AC-1.02 | ✅ | The user saw the API and the database as "Hoạt động", with the database time. |
