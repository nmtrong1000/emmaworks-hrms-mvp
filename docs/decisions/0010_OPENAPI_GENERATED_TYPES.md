---
id: adr-0010
status: accepted
date: 2026-11-29
---

# ADR 0010: Web app types generated from the API's OpenAPI document

## Context

The web app (Angular, ADR 0008) and the API (NestJS, ADR 0002) live in the same pnpm workspace and exchange JSON: request bodies, response bodies, enums such as roles and request statuses, and error codes. Both are written in TypeScript. API request and response shapes are NestJS DTO classes with `class-validator` and `@nestjs/swagger` decorators. In the web app, features call one API Client in `core/`, and the HTTP Interceptor adds the JWT.

## Decision

The API's DTOs are the only definition of the contract. The API writes its OpenAPI document to `apps/api/openapi.json`. `openapi-typescript` generates types from it into `apps/web/src/app/core/api/schema.d.ts`. The hand-written API Client in `core/` is typed against the generated `paths`, and features use the generated types. Both generated files are committed. CI regenerates them and fails if the result differs from what was committed.

## Alternatives

- **Shared workspace package (`packages/shared`) with interfaces used by both apps:** rejected. The DTO classes depend on backend libraries (`class-validator`, `@nestjs/swagger`), so the web app cannot import them. The interfaces would then be written a second time next to the DTOs, and the two copies drift apart.
- **Generated Angular services (`ng-openapi-gen` and similar):** rejected. They create one service per API tag, which skips the single API Client in `core/` that the HLD describes. They also add generated code that features depend on directly.
- **Hand-written types in the web app:** rejected. Nothing catches the web app and the API drifting apart until runtime.

## Consequences

- One place to change the contract: a DTO in the API. The web build breaks where it uses a field that changed.
- A pull request that changes the API contract shows the change in `openapi.json`, so it is easy to review.
- DTO decorators must describe the contract fully (types, enums, nullable, required), or the generated types will be wrong. The API review checklist already requires OpenAPI decorators on every DTO.
- The OpenAPI document must be generated without a database or AWS access, so CI can run it.
- Swagger UI is served at `/docs` only when the API runs locally (`main.ts`); the Lambda bundle does not include it.
- Validation rules are not generated. Client-side form rules are still written by hand to match the DTO rules, as the web review checklist requires.
