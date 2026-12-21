# Naming

Error codes are named in [API_DESIGN.md](API_DESIGN.md), translation keys in [I18N.md](I18N.md), log events in [LOGGING.md](LOGGING.md), branches in [GIT.md](GIT.md).

## Files and folders

- File and folder names are kebab-case.
- Markdown file names are UPPER_SNAKE_CASE: `PROJECT_STRUCTURE.md`.
- The web app follows the current Angular style guide: components, directives and services have no type suffix; other kinds end with `-<type>`. The API follows NestJS: the file name ends with `.<type>`.

| Kind | File | Class or function |
| --- | --- | --- |
| Angular component | `leave-request-form.ts`, `.html`, `.scss` | `LeaveRequestForm` |
| Angular service | `leave-requests-store.ts` | `LeaveRequestsStore` |
| Angular directive | `autofocus.ts` | `Autofocus` |
| Angular guard | `role-guard.ts` | `roleGuard` |
| Angular interceptor | `auth-interceptor.ts` | `authInterceptor` |
| Angular pipe | `local-date-pipe.ts` | `LocalDatePipe` |
| Angular routes | `leave.routes.ts` | `LEAVE_ROUTES` |
| Web types | `models/leave-request.ts` | `LeaveRequest` |
| Nest module, controller, service, queries | `leave.module.ts`, `leave.controller.ts`, `leave.service.ts`, `leave-request.queries.ts` | `LeaveModule`, `LeaveController`, `LeaveService`, `LeaveRequestQueries` |
| Nest DTO | `create-leave-request.dto.ts`, `leave-request.dto.ts` | `CreateLeaveRequestDto`, `LeaveRequestDto` |
| Module error codes | `leave.errors.ts` | `LeaveErrorCode` |
| API types | `leave-request.types.ts` | `LeaveRequest` |
| Unit test | next to the file, `.spec.ts`: `leave-request-form.spec.ts`, `leave.service.spec.ts` | — |
| End-to-end test | `apps/web/e2e/<flow>.e2e.ts` | — |

- An Angular service is named after its role, so it does not clash with a model: `LeaveRequestsStore`, not `LeaveRequest`.

- A web page or component with styles of its own has one `.scss` file named after it: `employees-page.ts` → `employees-page.scss`. No CSS in the `.ts` file.
- Web styles used by several pages or components are in `apps/web/src/_page.scss`, which is global. Its selectors are weaker than a component's own, so where a Material or shared rule sets the same property, use two classes.

- Module folders use the module names from the BRD: `employees`, `attendance`, `leave`, `administration`, `reports`. The API also has `me`, the routes of the current user's own data. The web app also has `dashboard`, the page opened at `/`.

## Code

| Kind | Style | Example |
| --- | --- | --- |
| Class, interface, type, enum | PascalCase | `LeaveRequest`, `LeaveStatus` |
| Variable, function, method, property | camelCase | `remainingDays`, `approveRequest()` |
| Enum member and value | UPPER_SNAKE_CASE | `LeaveStatus.PENDING = 'PENDING'` |
| Module-level constant | UPPER_SNAKE_CASE | `MAX_PAGE_SIZE` |
| Boolean | starts with `is`, `has`, `can` | `isActive`, `canApprove` |
| Observable | ends with `$` | `employees$` |
| Signal | no suffix | `employees` |

- Interfaces have no `I` prefix.
- DTO classes end with `Dto`: `CreateLeaveRequestDto` (request body), `LeaveRequestDto` (response), `ListLeaveRequestsQueryDto` (list query).
- A function that reads is named after what it returns (`findById`, `listByEmployee`); one that changes data is named after the action (`approve`, `cancel`).
- A function that checks a rule and throws when it fails starts with `require` (the condition that must hold) or `refuse` (the case it stops): `requireOwnEmployeeId`, `refuseOwnRequest`.
- Function and method names start with a verb: `getRoleFromGroups`, `buildMenu`, not `roleFromGroups`, `menuFor`. These keep the name their framework or role gives them:
  - mappers named `to<Thing>`: `toUser`, `toApiError`;
  - guards, interceptors and middleware named `<purpose>Guard`, `<purpose>Interceptor`, `<purpose>Middleware`: `authGuard`, `requestIdMiddleware`;
  - decorators, in PascalCase: `@Roles`, `@Public`;
  - form validators, named after the rule they check: `required`, `passwordRules`;
  - names an interface or runtime requires: lifecycle hooks (`ngOnInit`, `onModuleDestroy`), interface methods (`canActivate`, `intercept`, the `LoggerService` methods), the Lambda `handler`.
- Business things use the BRD's words: *leave request*, *correction request*, *overtime request*, *month close*.
- Words are written in full. Allowed abbreviations: `id`, `dto`, `url`, `api`, `db`, `hr`, `ot`. They are written as words: `employeeId`, `apiClient`, not `employeeID`, `APIClient`.

## Imports

A file in the same folder or below is imported with `./`. Anything else is imported with the app's alias, never with `../`; lint enforces this.

| App | Alias | Points to | Example |
| --- | --- | --- | --- |
| web | `@app/*` | `apps/web/src/app/*` | `@app/core/auth/auth.service` |
| web | `@env/*` | `apps/web/src/environments/*` | `@env/environment` |
| api | `@api/*` | `apps/api/src/*` | `@api/common/config/app-config` |
| infra | `@infra/*` | `infra/*` | `@infra/lib/config` |

Which folder may import which is set in [eslint.boundaries.mjs](../../eslint.boundaries.mjs).

## Database

| Kind | Style | Example |
| --- | --- | --- |
| Prisma model | singular PascalCase | `LeaveRequest` |
| Prisma field | camelCase | `startDate` |
| Table (`@@map`) | plural snake_case | `leave_requests` |
| Column (`@map`) | snake_case | `start_date` |
| Foreign key column | `<singular target>_id` | `employee_id`, `approved_by_id` |
| Encrypted column | `<name>_encrypted` | `national_id_encrypted` |
| Enum | PascalCase in Prisma, snake_case in PostgreSQL | `LeaveStatus` → `leave_status` |
| Migration | snake_case, says what changes | `add_leave_requests`, `add_status_to_employees` |

- Indexes and constraints keep Prisma's default names.

## Environments and settings

| Kind | Style | Example |
| --- | --- | --- |
| Environment | exactly `local`, `staging`, `production` | — |
| Environment variable | UPPER_SNAKE_CASE with a prefix: `APP_`, `DB_`, `COGNITO_`, `S3_`, `SES_` | `COGNITO_USER_POOL_ID` |
| Variable holding a parameter name | ends with `_PARAM` | `DB_URL_PARAM` |
| Parameter Store | `/emmaworks/<environment>/<kebab-case-name>` | `/emmaworks/production/database-url` |
| Web settings file | `environment.<environment>.ts` | `environment.staging.ts` |

## AWS (CDK)

| Kind | Style | Example |
| --- | --- | --- |
| Stack | `Emmaworks-<Environment>` | `Emmaworks-Production` |
| Construct class | PascalCase, the HLD container name | `ApiFunction`, `ScheduledJobs` |
| Construct id | PascalCase, what it is for | `DocumentsBucket`, `LeaveGrantSchedule` |
| Fixed physical name (only when one is needed) | `emmaworks-<environment>-<purpose>` | `emmaworks-production-documents` |

Every resource has the tags `project=emmaworks-hrms`, `environment=<environment>`, `managed-by=cdk`.
