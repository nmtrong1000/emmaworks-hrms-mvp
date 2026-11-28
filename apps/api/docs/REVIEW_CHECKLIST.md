# Review checklist

## Project

### Best practices

- [ ] New files are in the folder that `docs/PROJECT_STRUCTURE.md` gives them.
- [ ] Every route declares the roles allowed to call it.
- [ ] Allowed roles match the permissions table in `docs/BRD.md`.
- [ ] The user's role is read from the token.
- [ ] Requests from an Employee return only that employee's own data.
- [ ] Every create, update and delete writes an audit log entry.
- [ ] Attendance days, month close and the yearly leave reset use Asia/Ho_Chi_Minh.
- [ ] Emails are sent through the Mail Service.
- [ ] Files reach S3 through pre-signed URLs from the File Service.
- [ ] Every response sends `Cache-Control: no-store`.
- [ ] A scheduled job gives the same result when it runs twice.
- [ ] A module uses another module only where the HLD C3 shows an arrow (Leave → Admin, Reports → Attendance and Leave).
- [ ] A module uses another module through that module's service.

### Anti-patterns

- DON'T read the role from the request body or query string.
- DON'T use the UTC date as the attendance day.
- DON'T log names, emails, phone numbers, ID numbers or document contents.
- DON'T log secrets or tokens.
- DON'T put secrets in code or in committed files.
- DON'T call SES or S3 directly from a module.
- DON'T put file contents in a request or response body.
- DON'T query another module's data directly.

## TypeScript

### Best practices

- [ ] `strict` mode stays on.
- [ ] Exported functions declare their parameter and return types.
- [ ] Values of unknown type are typed `unknown` and narrowed before use.
- [ ] An object whose shape depends on a `kind` or `status` field is a discriminated union on that field.
- [ ] Data that must not change is `readonly`.
- [ ] Possibly missing values are handled with `?.` and `??`.
- [ ] Type-only imports use `import type`.
- [ ] A fixed set of values (roles, statuses) is defined once as a union type or `as const` object.
- [ ] An existing type is imported, not written again.

### Anti-patterns

- DON'T use `any`.
- DON'T use the non-null assertion `!` to silence the compiler.
- DON'T use `as` to force a type without a check.
- DON'T use `@ts-ignore` or `@ts-expect-error` without a comment explaining why.
- DON'T redefine a type in another file.

## Node.js

### Best practices

- [ ] Asynchronous code uses `async`/`await`.
- [ ] Every promise is awaited or returned.
- [ ] Independent asynchronous calls run together with `Promise.all`.
- [ ] Unexpected errors are thrown as `Error` objects.

### Anti-patterns

- DON'T throw strings.
- DON'T use synchronous calls such as `readFileSync` or `pbkdf2Sync` while handling a request.
- DON'T call `process.exit()` in application code.
- DON'T write a `catch` block that ignores the error.

## NestJS

### Best practices

- [ ] Controllers only map HTTP requests to service calls.
- [ ] Business logic lives in services.
- [ ] Every request body and query has a DTO class with class-validator rules.
- [ ] Route parameters are parsed with a pipe such as `ParseUUIDPipe`.
- [ ] The global `ValidationPipe` uses `whitelist` and `forbidNonWhitelisted`.
- [ ] Every route returns a response DTO.
- [ ] Request and response DTOs have OpenAPI decorators.
- [ ] Expected client errors are thrown as Nest HTTP exceptions such as `NotFoundException` or `ForbiddenException`.
- [ ] Dependencies are injected through the constructor.
- [ ] A module exports only the providers other modules use.

### Anti-patterns

- DON'T put business logic in a controller.
- DON'T return Prisma models directly.
- DON'T create circular dependencies between modules.
- DON'T use `forwardRef()`.
- DON'T create a provider with `new`.

## Prisma

### Best practices

- [ ] Every schema change comes with a migration.
- [ ] A migration is never edited after it is merged.
- [ ] Writes that must succeed together run in `$transaction`.
- [ ] Queries `select` only the fields they need.
- [ ] List queries use `take` and `skip`, or a cursor.
- [ ] Timestamps use `@db.Timestamptz`.
- [ ] Date-only fields use `@db.Date`.
- [ ] Columns used in `where` or `orderBy` of list queries have an `@@index`.
- [ ] One Prisma client, provided through Nest dependency injection, is shared by the whole app.

### Anti-patterns

- DON'T run a query inside a loop (N+1).
- DON'T return every row from a list query.
- DON'T run `prisma db push` against staging or production.
- DON'T pass user input to `$queryRawUnsafe`.
- DON'T `include` whole relations when a few fields are enough.

## AWS Lambda

### Best practices

- [ ] The Nest app and AWS SDK clients are created outside the handler and reused.
- [ ] Configuration and secrets are read once when the Lambda instance starts.
- [ ] Only the AWS SDK v3 clients in use are imported.
- [ ] A large library used by one route, such as the Excel writer, is loaded with `import()` where it is used.
- [ ] Logs are structured JSON with the request id.

### Anti-patterns

- DON'T import a large library at the top level when only one route uses it.
- DON'T read configuration or secrets on every request.
- DON'T cache business data such as holidays in module-level variables.
- DON'T write files outside `/tmp`.
- DON'T do work that grows with data size, such as a bulk export or many emails, inside an API request.

## Testing

### Best practices

- [ ] New service logic has a Jest unit test.
- [ ] New routes have a Supertest test.
- [ ] Route tests cover every role, allowed and forbidden.
- [ ] Date logic is tested around midnight, month end and year end.
- [ ] Tests run against the local PostgreSQL from Docker Compose.
- [ ] Each test creates its own data.

### Anti-patterns

- DON'T run tests against staging or production.
- DON'T write tests that depend on the current date or the machine's time zone.
- DON'T write tests that pass only in a certain order.
