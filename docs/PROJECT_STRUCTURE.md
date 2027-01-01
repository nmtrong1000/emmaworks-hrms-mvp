# Project structure

```
emmaworks-hrms/
├── apps/
│   ├── web/                                # Angular SPA (Web App container)
│   │   ├── docs/                           # docs that concern only the web app
│   │   ├── e2e/                            # Playwright tests, one file per user flow
│   │   └── src/
│   │     ├── assets/i18n/<language>/       # translation files, one per module
│   │     ├── environments/                 # build-time settings per environment
│   │     └── app/
│   │       ├── core/                       # Auth Service, API Client, HTTP Interceptor, File Transfer, Notifier, Error Reporter
│   │       │   └── api/schema.d.ts         # generated from apps/api/openapi.json, do not edit
│   │       ├── shell/                      # App Shell: layout, menu by role
│   │       ├── features/
│   │       │   └── <module-name>/          # dashboard, employees, attendance, leave, payroll, administration
│   │       │       ├── <module-name>.routes.ts   # routes and role guards of the module
│   │       │       ├── pages/              # screens opened by a route
│   │       │       ├── components/         # UI parts used by the pages
│   │       │       ├── services/           # module state, calls through the API Client
│   │       │       └── models/             # types used by the module
│   │       └── shared/                     # components, pipes, stores and models used by several modules
│   │
│   └── api/                                # NestJS (API Function and Scheduled Jobs containers)
│       ├── docs/                           # docs that concern only the API and jobs
│       ├── prisma/                         # Prisma schema and migrations
│       ├── openapi.json                    # generated OpenAPI document, source of the web app's types
│       ├── .env.example                    # every local setting, copied to .env
│       └── src/
│           ├── main.ts                     # runs locally as a normal server
│           ├── lambda.ts                   # Lambda Handler
│           ├── jobs/                       # Scheduled Jobs Lambda: leave grant, reminders, data clean-up
│           ├── modules/
│           │   └── <module-name>/          # employees, contracts, attendance, leave, payroll, administration, reports, me
│           │       ├── <module-name>.module.ts
│           │       ├── <module-name>.controller.ts   # the module's only controller: routes, roles allowed per route
│           │       ├── <topic>.service.ts            # changes: writes only this module's tables
│           │       ├── <topic>.queries.ts            # reads, never writes: may join any module's tables
│           │       ├── <module-name>.errors.ts       # business error codes of the module
│           │       ├── dto/                # request and response shapes, validation
│           │       ├── adapter/            # wrappers around an outside service the module calls
│           │       └── helpers/            # pure functions and constants of the module's rules
│           └── common/                     # Role Guard, Audit Log, Mail Service, File Service, Word templates, config, logger, exception filter
│
├── infra/                                  # AWS CDK app (TypeScript)
│   ├── docs/                               # docs that concern only the infrastructure
│   ├── cdk.json                            # tells the CDK CLI which entry point to run
│   ├── bin/                                # entry point: creates one stack per environment
│   └── lib/                                # stacks and constructs: the AWS resources of the HLD C2 containers
├── docs/                                   # project-wide docs: requirements, architecture, anything that spans more than one app
│   ├── conventions/                        # rules every app follows, one file per topic
│   ├── decisions/                          # architecture decision records, one file per decision
│   └── phases/                             # one file per phase: scope, tasks, verification
├── .github/workflows/                      # CI/CD
├── docker-compose.yml                      # PostgreSQL for local development
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```
