# Emmaworks

> Simple HR management for small companies: employee records, attendance and leave in one place.

Emmaworks is a small **HRMS (Human Resource Management System)** for companies with **fewer than 100 employees**. It replaces the spreadsheets and chat messages that small companies use to keep employee information, track working hours and handle leave requests.

---

Business requirements (problem, scope, roles, modules, permissions and business rules) are in [docs/BRD.md](docs/BRD.md). The architecture (C1–C3 diagrams, containers, components and trade-offs) is in [docs/HLD.html](docs/HLD.html). This document covers the tech stack, cost and plan.

## 1. Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Angular, TypeScript, Angular Material, RxJS, Angular Router with role guards, Reactive Forms |
| API | Node.js, NestJS, TypeScript, RESTful API with OpenAPI (Swagger), running on AWS Lambda through a NestJS Lambda adapter |
| API entry point | Amazon API Gateway (HTTP API) with Cognito JWT authorizer |
| Database | PostgreSQL on Supabase, Supavisor connection pooler, Prisma ORM |
| Secrets | AWS Systems Manager Parameter Store (SecureString) |
| Auth | Amazon Cognito, JWT |
| Files | Amazon S3, pre-signed URLs |
| Email | Amazon SES |
| Scheduled jobs | AWS Lambda + Amazon EventBridge Scheduler |
| Hosting | Amazon S3 + CloudFront (frontend), AWS Lambda (API and jobs) |
| Infrastructure as Code | AWS CDK (TypeScript) |
| CI/CD | GitHub + GitHub Actions: lint → test → bundle with esbuild → Prisma migrations → deploy to staging with CDK → deploy to production |
| Monitoring | Amazon CloudWatch, Supabase dashboard (database) |
| Testing | Jest (unit), Supertest (API), Playwright (end-to-end) |
| Local development | NestJS runs as a normal server; Docker Compose for PostgreSQL |

## 2. Monthly cloud cost estimate

### Assumptions
- AWS region and Supabase region: **Asia Pacific (Singapore)**, on-demand prices.
- Load: up to 100 employees, about 110,000 API requests per month (100 people × ~50 requests per day × 22 working days), < 10 GB of documents, < 2,000 emails per month.
- Two environments, **Production** and **Staging**, in one AWS account, so the Lambda free tier (1M requests and 400,000 GB-seconds per month) covers both.
- **Supabase plan by stage:**
  - During development (no real data): **Free plan** for both staging and production.
  - At go-live: production moves to the **Pro plan**, which adds daily backups (kept 7 days), no pausing and support. Staging stays on Free.
  - The upgrade is done in the Supabase dashboard on the same project; no data migration.

### Production after go-live

| Service | Configuration | Est. USD / month |
| --- | --- | ---: |
| Supabase | Pro plan, Micro compute (covered by the plan's compute credit), 8 GB database included, daily backups | 25 |
| Amazon API Gateway (HTTP API) | ~110,000 requests | 1 |
| AWS Lambda | API + jobs, ~11,000 GB-seconds (within free tier) | 0 |
| EventBridge Scheduler | A few runs per day (within free tier) | 0 |
| Amazon S3 | Angular build + documents + exports, < 10 GB | 1 |
| Amazon CloudFront | < 1 TB transfer, < 10M requests (always-free tier) | 0 |
| Amazon Cognito | < 100 monthly active users (free up to 10,000 on Lite tier) | 0 |
| Amazon SES | < 2,000 emails | 1 |
| Systems Manager Parameter Store | Standard parameters | 0 |
| Amazon CloudWatch | ~1 GB logs, 10 alarms | 2 |
| Amazon Route 53 | 1 hosted zone | 1 |
| **Production total** | | **≈ 31** |

### Staging

| Service | Configuration | Est. USD / month |
| --- | --- | ---: |
| Supabase | Free plan, 500 MB database; pauses after 7 days without activity and is resumed from the dashboard | 0 |
| Amazon API Gateway (HTTP API) | < 10,000 requests from developers and testers | 0.01 |
| AWS Lambda | API + jobs, shares the account's free tier with production | 0 |
| EventBridge Scheduler | A few runs per day (within free tier) | 0 |
| Amazon S3 | Angular build + test documents, < 1 GB | 0.03 |
| Amazon CloudFront | Shares the always-free tier with production | 0 |
| Amazon Cognito | < 10 test users (within free tier) | 0 |
| Amazon SES | Not used: emails are written to the log instead of sent | 0 |
| Systems Manager Parameter Store | Standard parameters | 0 |
| Amazon CloudWatch | ~0.5 GB logs, no alarms | 0.35 |
| Amazon Route 53 | Subdomain in the production hosted zone, no extra zone | 0 |
| **Staging total** | | **≈ 0.40** |

### Summary

| Period | USD / month |
| --- | ---: |
| During development (Supabase Free everywhere, production without real users) | ≈ 4 |
| From go-live (production on Supabase Pro) | ≈ 31.40 |
| **Per year after go-live** (12 months × 31.40) | **≈ 377 USD / year** |

Not included: domain name (~12 USD / year), GitHub (free plan, GitHub Actions within 2,000 free minutes / month), taxes.

### Why production does not stay on the Free plan
- The Free plan has **no automatic backups**; losing contracts, leave balances or attendance records is not acceptable.
- A Free project **pauses after 7 days without activity**, for example during a long public holiday, and stays down until someone resumes it.
- There is no support when something goes wrong.

These figures are estimates from published AWS and Supabase list prices and should be confirmed before launch. An AWS Budgets alert at 15 USD / month (AWS part only; Supabase is billed separately at a fixed price) warns early if real cost goes above the estimate.

## 3. Plan

The phases are done in this order; each one ends with a working release on staging.

| Phase | Deliverables |
| --- | --- |
| 1. Setup | CI/CD, AWS environments with CDK (API Gateway, Lambda, Cognito, S3), Supabase projects on the Free plan, Prisma schema and migrations, Cognito login, Admin: users and roles |
| 2. Employees | Profiles, departments, positions, documents with S3 upload, profile change requests, encrypted national ID and bank account |
| 3. Attendance | Shifts, check-in/out, daily list, correction requests, overtime, monthly timesheet |
| 4. Leave | Leave types, requests, approval, balance, emails |
| 5. Settings and reports | Company settings, holidays, audit log, Excel export, leave calendar, scheduled jobs |
| 6. Go-live | Upgrade production to Supabase Pro and test a backup restore; load test of cold starts and connections; bug fixes; data import from the Excel template, run once with a script; release |
