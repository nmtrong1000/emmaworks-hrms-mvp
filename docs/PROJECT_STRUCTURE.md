# Project structure

```
emmaworks-hrms/
├── apps/
│   ├── web/                                # Angular SPA (Web App container)
│   │   ├── docs/                           # docs that concern only the web app
│   │   └── src/app/
│   │       ├── core/                       # Auth Service, API Client, HTTP Interceptor, File Transfer
│   │       ├── shell/                      # App Shell: layout, menu by role
│   │       ├── features/
│   │       │   └── <module-name>/          # employees, attendance, leave, administration
│   │       │       ├── <module-name>.routes.ts   # routes and role guards of the module
│   │       │       ├── pages/              # screens opened by a route
│   │       │       ├── components/         # UI parts used by the pages
│   │       │       ├── services/           # module state, calls through the API Client
│   │       │       └── models/             # types used by the module
│   │       └── shared/                     # components and pipes used by several modules
│   │
│   └── api/                                # NestJS (API Function and Scheduled Jobs containers)
│       ├── docs/                           # docs that concern only the API and jobs
│       ├── prisma/                         # Prisma schema and migrations
│       └── src/
│           ├── main.ts                     # runs locally as a normal server
│           ├── lambda.ts                   # Lambda Handler
│           ├── jobs/                       # Scheduled Jobs Lambda: yearly leave reset, missing check-out reminder
│           ├── modules/
│           │   └── <module-name>/          # employees, attendance, leave, admin, reports
│           │       ├── <module-name>.module.ts
│           │       ├── <module-name>.controller.ts   # routes, roles allowed per route
│           │       ├── <module-name>.service.ts      # business logic, queries through Prisma
│           │       └── dto/                # request and response shapes, validation
│           └── common/                     # Role Guard, Audit Log, Mail Service, File Service
│
├── infra/                                  # AWS CDK app (TypeScript)
│   ├── cdk.json                            # tells the CDK CLI which entry point to run
│   ├── bin/                                # entry point: creates one stack per environment
│   └── lib/                                # stacks and constructs: the AWS resources of the HLD C2 containers
├── docs/                                   # project-wide docs: requirements, architecture, anything that spans more than one app
│   └── decisions/                          # architecture decision records, one file per decision
├── .github/workflows/                      # CI/CD
├── docker-compose.yml                      # PostgreSQL for local development
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```
