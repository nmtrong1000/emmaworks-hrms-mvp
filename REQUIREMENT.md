# Emmaworks

> Simple HR management for small companies: employee records, attendance and leave in one place.

Emmaworks is a small **HRMS (Human Resource Management System)** for companies with **fewer than 100 employees**. It replaces the spreadsheets and chat messages that small companies use to keep employee information, track working hours and handle leave requests.

---

## 1. Problem

In a company of 30–100 people:

- Employee information lives in several spreadsheets and is often out of date.
- Attendance is tracked by hand and checked at the end of the month.
- Leave requests come through chat or email, and nobody knows the real remaining balance.

Emmaworks does only these jobs, and does them simply.

## 2. Users — 3 roles

| Role | Who | What they do |
| --- | --- | --- |
| **Admin** | Company owner or office manager (1–2 people) | Manages user accounts and roles, company settings (working hours, public holidays, leave types) |
| **HR** | HR staff (1–3 people) | Manages employee records and departments, reviews attendance, approves or rejects leave, exports monthly reports |
| **Employee** | Every staff member | Views own profile, checks in and out, views own timesheet, requests leave, sees leave balance |

## 3. Features — 4 modules

### Why these 4 modules

The first three modules each solve one of the problems above. The fourth holds the settings and accounts the other three depend on.

| Module | Problem it solves | Why it cannot be left out |
| --- | --- | --- |
| **Employees** | Employee information is spread over several spreadsheets and is often out of date | It is the base of the system: attendance and leave records must belong to an employee |
| **Attendance** | Attendance is tracked by hand and checked only at the end of the month | The monthly timesheet is what the accountant uses to pay salaries |
| **Leave** | Leave requests come through chat or email, and nobody knows the real remaining balance | Approved leave changes the timesheet: a day on leave is not an absence |
| **Administration** | — (supports the other three) | Roles need accounts; Attendance needs working hours to mark late arrivals; Leave needs public holidays and leave types to count days (Friday to Monday is 2 working days); sensitive HR data needs an audit log |

These four are the minimum needed to stop using spreadsheets and chat for day-to-day HR. Payroll, recruitment, performance reviews and training are separate problems; in a company of this size they are either handled by other tools (the accountant runs payroll) or happen too rarely to need software yet.

### 3.1 Employees
- Employee profile: personal info, contact, department, position, start date, contract type, status (active / resigned).
- Departments and positions.
- Upload documents to the profile (contract, ID copy).
- Employee can view their own profile and request a change; HR applies it.

### 3.2 Attendance
- Check in / check out from the web.
- Daily attendance list for HR; HR can correct a missing check-in with a note.
- Monthly timesheet per employee: working days, late arrivals, absences.
- Export monthly timesheet to Excel for the accountant.

### 3.3 Leave
- Leave types set by Admin (annual, sick, unpaid), with yearly days per type.
- Employee submits a leave request; HR approves or rejects it.
- Leave balance updates automatically; email notification on submit and on decision.
- Leave calendar: who is off this week.

### 3.4 Administration
- User accounts: invite by email, assign role (Admin / HR / Employee), deactivate.
- Company settings: working hours, public holidays, leave types.
- Audit log: who changed what and when.

### 3.5 Permissions

| Feature | Admin | HR | Employee |
| --- | :---: | :---: | :---: |
| Manage user accounts and roles | ✓ | – | – |
| Company settings (hours, holidays, leave types) | ✓ | – | – |
| View audit log | ✓ | – | – |
| Create / edit employee profiles, departments | – | ✓ | – |
| View all employees | ✓ | ✓ | – |
| View own profile | ✓ | ✓ | ✓ |
| Check in / check out | ✓ | ✓ | ✓ |
| View and correct all attendance | – | ✓ | – |
| Request leave | ✓ | ✓ | ✓ |
| Approve / reject leave | – | ✓ | – |
| Export monthly reports | – | ✓ | – |

### 3.6 Not included

Payroll, recruitment, performance reviews, training, mobile app. The monthly timesheet export is enough for the accountant to run payroll in their own tool.

## 4. Architecture (C4 model, levels C1–C3)

Emmaworks runs **serverless**: there is no server or container running all day. The API runs on AWS Lambda and is called through Amazon API Gateway, so the company pays per request. With fewer than 100 users, that is almost nothing. The database is managed PostgreSQL on **Supabase**, and it is the only fixed cost.

| Level | Diagram | Shows |
| --- | --- | --- |
| C1 | System Context | Who uses Emmaworks and which outside systems it uses |
| C2 | Container | The app, API, functions, database and storage that make up Emmaworks |
| C3 | Component | The modules inside the API |

### 4.1 C1 — System Context

```mermaid
flowchart LR
    classDef person fill:#08427b,stroke:#052e56,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef external fill:#999,stroke:#6b6b6b,color:#fff

    ADMIN["<b>Admin</b><br/>[Person]"]:::person
    HR["<b>HR</b><br/>[Person]"]:::person
    EMP["<b>Employee</b><br/>[Person]"]:::person

    EW["<b>Emmaworks HRMS</b><br/>[Software System]<br/>Employees, Attendance,<br/>Leave, Administration"]:::system

    MAIL["<b>Email Service</b><br/>[External System]<br/>Invitations and leave notifications"]:::external

    ADMIN -- "Manages accounts, roles<br/>and company settings" --> EW
    HR -- "Manages employees, attendance,<br/>approves leave, exports reports" --> EW
    EMP -- "Checks in/out, requests leave,<br/>views own data" --> EW
    EW -- "Sends emails" --> MAIL
```

### 4.2 C2 — Container

```mermaid
flowchart TB
    classDef person fill:#08427b,stroke:#052e56,color:#fff
    classDef container fill:#438dd5,stroke:#2e6295,color:#fff
    classDef db fill:#2f6f9f,stroke:#1f4f73,color:#fff
    classDef external fill:#999,stroke:#6b6b6b,color:#fff

    USERS["<b>Admin, HR, Employee</b><br/>[Person]"]:::person

    subgraph EW["Emmaworks HRMS"]
        WEB["<b>Emmaworks Web App</b><br/>[Container: Angular SPA]<br/>S3 + CloudFront<br/>Screens shown by role"]:::container
        AUTH["<b>Amazon Cognito</b><br/>[Container: Identity]<br/>Login, roles as groups"]:::container
        GW["<b>Amazon API Gateway</b><br/>[Container: HTTP API]<br/>Routes requests,<br/>verifies JWT from Cognito"]:::container
        API["<b>API Function</b><br/>[Container: AWS Lambda, Node.js / NestJS]<br/>RESTful API, all business logic"]:::container
        JOBS["<b>Scheduled Jobs</b><br/>[Container: AWS Lambda]<br/>Yearly leave reset,<br/>missing check-out reminder"]:::container
        SCHED["<b>EventBridge Scheduler</b><br/>[Container: cron]"]:::container
        DB[("<b>Database</b><br/>[Supabase PostgreSQL]<br/>All HR data<br/>via Supavisor connection pooler")]:::db
        FILES[("<b>File Storage</b><br/>[Amazon S3]<br/>Employee documents, exports")]:::db
    end

    SES["<b>Amazon SES</b><br/>[External: email]"]:::external

    USERS -- "HTTPS" --> WEB
    WEB -- "Login" --> AUTH
    WEB -- "JSON / HTTPS + JWT" --> GW
    GW -- "JWT authorizer" --> AUTH
    API -- "Manage users, groups<br/>(AWS SDK)" --> AUTH
    GW -- "Invoke" --> API
    WEB -- "Upload / download<br/>with pre-signed URL" --> FILES
    API -- "SQL over TLS" --> DB
    API -- "Read / write files" --> FILES
    API -- "Send email" --> SES
    SCHED -- "Daily / yearly" --> JOBS
    JOBS -- "SQL over TLS" --> DB
    JOBS -- "Send email" --> SES
```

| Container | Technology | Responsibility |
| --- | --- | --- |
| Web App | Angular, hosted on S3 + CloudFront | All screens; menu and routes depend on role (Admin, HR, Employee) |
| API Gateway | Amazon API Gateway (HTTP API) with Cognito JWT authorizer | Single entry point for the API; rejects requests without a valid token |
| API Function | AWS Lambda, Node.js, NestJS, TypeScript | All business logic, RESTful API |
| Scheduled Jobs | AWS Lambda (Node.js), triggered by EventBridge Scheduler | Yearly leave reset, daily reminder emails |
| Database | Supabase (managed PostgreSQL), Singapore region | Employees, attendance, leave, users, audit log |
| File Storage | Amazon S3 | Uploaded documents, Excel exports |
| Identity | Amazon Cognito | Login, password reset, user accounts, role groups (Admin, HR, Employee) |

How the pieces connect:

- **One Lambda for the whole API.** The NestJS app is wrapped with a Lambda adapter, so the code is the same as a normal NestJS server and runs locally as one.
- **No VPC.** Supabase is reached over the internet with TLS, so the Lambda functions run outside a VPC and call S3 and SES directly. No NAT Gateway, no VPC endpoints.
- **Connection pooling.** Lambda connects through Supabase's Supavisor pooler in transaction mode (port 6543), so many short-lived Lambda instances share a small number of database connections. Database migrations use the direct connection (port 5432).
- **Secrets.** The database connection string is kept in AWS Systems Manager Parameter Store (SecureString) and read when the function starts.
- **Files go straight to S3.** The browser uploads and downloads documents with pre-signed URLs, so large files never pass through API Gateway or Lambda.
- **User accounts live in Cognito.** Admin manages them in the Web App; the API creates, updates and deactivates them in Cognito. Invitation emails are sent by the Mail Service through SES, not by Cognito.
- **Only the database is used from Supabase.** Login stays on Cognito and files stay on S3.

### 4.3 C3 — Component: API Function

```mermaid
flowchart TB
    classDef container fill:#438dd5,stroke:#2e6295,color:#fff
    classDef component fill:#85bbf0,stroke:#5d82a8,color:#000
    classDef db fill:#2f6f9f,stroke:#1f4f73,color:#fff

    GW["<b>API Gateway</b><br/>[Container]<br/>JWT already verified"]:::container

    subgraph API["API Function [Container: AWS Lambda, Node.js / NestJS]"]
        HANDLER["<b>Lambda Handler</b><br/>Turns API Gateway events<br/>into NestJS requests"]:::component
        GUARD["<b>Role Guard</b><br/>Reads role from token claims"]:::component
        EMPM["<b>Employees Module</b><br/>Profiles, departments,<br/>positions, documents"]:::component
        ATTM["<b>Attendance Module</b><br/>Check-in/out, corrections,<br/>monthly timesheet"]:::component
        LEAVEM["<b>Leave Module</b><br/>Requests, approval,<br/>balances, calendar"]:::component
        ADMM["<b>Admin Module</b><br/>Users, roles, settings,<br/>holidays, leave types"]:::component
        REPM["<b>Reports Module</b><br/>Excel export"]:::component
        AUDIT["<b>Audit Log</b><br/>Records every change"]:::component
        MAILM["<b>Mail Service</b><br/>Email templates,<br/>invitations"]:::component
        FILESVC["<b>File Service</b><br/>Pre-signed URLs"]:::component
    end

    DB[("<b>Supabase PostgreSQL</b><br/>via Supavisor")]:::db
    S3[("<b>S3</b>")]:::db
    SES["<b>Amazon SES</b>"]:::container
    COG["<b>Amazon Cognito</b>"]:::container

    GW --> HANDLER --> GUARD
    GUARD --> EMPM & ATTM & LEAVEM & ADMM & REPM
    LEAVEM -- "working days,<br/>holidays" --> ADMM
    REPM --> ATTM & LEAVEM
    EMPM & ATTM & LEAVEM & ADMM --> AUDIT
    LEAVEM & ADMM --> MAILM
    EMPM & REPM --> FILESVC
    EMPM & ATTM & LEAVEM & ADMM & AUDIT --> DB
    FILESVC --> S3
    MAILM --> SES
    ADMM -- "users, groups" --> COG
```

## 5. Tech stack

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

## 6. Monthly cloud cost estimate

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

### Where the money goes
- About **80% of the bill after go-live is the Supabase Pro plan**, a flat monthly price.
- **Usage barely moves the total.** Ten times more requests (1.1M per month) would add only about 2–3 USD, for API Gateway and Lambda above the free tier.
- The Supabase **spend cap** stays on, so the bill cannot go above the plan price without an explicit change.

### Why production does not stay on the Free plan
- The Free plan has **no automatic backups**; losing contracts, leave balances or attendance records is not acceptable.
- A Free project **pauses after 7 days without activity**, for example during a long public holiday, and stays down until someone resumes it.
- There is no support when something goes wrong.

### Trade-offs to keep in mind
- **Database outside AWS**: the database is reached over the internet. It is protected by TLS and a strong password kept in Parameter Store; IP allow-listing is not used because Lambda has no fixed IP address.
- **Third-party data processor**: employee data is stored at Supabase, so its data processing agreement must be accepted before go-live.
- **Backups**: the Pro plan keeps daily backups for 7 days. Point-in-time recovery is a paid add-on and is not included.
- **Cold start**: after a quiet period, the first request can take 1–2 seconds while Lambda starts NestJS. The bundle is kept small with esbuild to reduce this.
- **Request limits**: API Gateway times out after 30 seconds and Lambda accepts up to 6 MB per request. This is why files go straight to S3 and the monthly Excel export is built once and then downloaded from S3.

These figures are estimates from published AWS and Supabase list prices and should be confirmed before launch. An AWS Budgets alert at 15 USD / month (AWS part only; Supabase is billed separately at a fixed price) warns early if real cost goes above the estimate.

## 7. Plan

The phases are done in this order; each one ends with a working release on staging.

| Phase | Deliverables |
| --- | --- |
| 1. Setup | CI/CD, AWS environments with CDK (API Gateway, Lambda, Cognito, S3), Supabase projects on the Free plan, Prisma schema and migrations, Cognito login, Admin: users and roles |
| 2. Employees | Profiles, departments, positions, documents with S3 upload |
| 3. Attendance | Check-in/out, daily list, corrections, monthly timesheet |
| 4. Leave | Leave types, requests, approval, balance, emails |
| 5. Settings and reports | Company settings, holidays, audit log, Excel export, leave calendar, scheduled jobs |
| 6. Go-live | Upgrade production to Supabase Pro and test a backup restore; load test of cold starts and connections; bug fixes; data import from existing spreadsheets; release |
