# API design

Rules for writing an API route and its DTOs.

## URLs

- Resources are plural kebab-case nouns: `/employees`, `/leave-requests`, `/public-holidays`.
- One item: `/<resource>/{id}`, with a UUID id.
- Nest only a resource that cannot exist without its parent, one level deep: `/employees/{id}/contracts`.
- An action other than create, update or delete is a `POST` to a verb: `POST /leave-requests/{id}/approve`.
- The current user's own data is under `/me`: `/me/leave-requests`.
- No version in the URL.

## Methods and status codes

| Method | Use | Success |
| --- | --- | --- |
| `GET` | Read one item or a list | `200` |
| `POST` | Create an item | `201` with the created item |
| `POST` | Run an action | `200` with the updated item |
| `PATCH` | Change some fields | `200` with the updated item |
| `DELETE` | Delete an item | `204`, no body |

- `PUT` is not used.
- An error is never sent with `200`.

## Requests

- The body is the DTO itself, without an envelope.
- The only headers are `Authorization: Bearer <JWT>` and `Content-Type: application/json`. A new header is added here first.

## Responses

Every response with a body is an envelope:

```ts
interface SuccessResponse<T> {
  data: T;
  meta: ResponseMeta;
}

interface ErrorResponse {
  error: { code: string; message: string; details: { field: string; code: string }[] };
  meta: ResponseMeta;
}

interface ResponseMeta {
  requestId: string;
  pagination?: { page: number; pageSize: number; total: number }; // lists only
}
```

- Controllers return the DTO; the envelope is added by `common/`.

## JSON

- Field names are camelCase.
- Enum values are UPPER_SNAKE_CASE strings: `"PENDING"`.
- A field with no value is `null`, not left out.
- A calendar day is `"YYYY-MM-DD"` in Asia/Ho_Chi_Minh.
- A moment in time is ISO 8601 in UTC: `"2026-11-29T01:30:00.000Z"`.
- Money and decimals are strings: `"1500000.00"`.
- No file contents. A file is an id plus metadata.

## Lists

Every list route is paged and takes these query parameters:

| Parameter | Meaning | Default |
| --- | --- | --- |
| `page` | Page number, from 1 | `1` |
| `pageSize` | Items per page, at most 100 | `20` |
| `sort` | Field name, `-` for descending: `-createdAt` | per route |
| `q` | Free-text search | — |
| `from`, `to` | Date range, inclusive, `YYYY-MM-DD` | — |
| other | Filter by field name: `status=PENDING` | — |

- `data` is the array of items; paging is in `meta.pagination`.
- The service returns `{ items, total }`.

## Errors

| Status | `code` | When |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | The request breaks a DTO rule; `details` lists the fields |
| `401` | `UNAUTHENTICATED` | The token is missing, invalid or expired |
| `403` | `FORBIDDEN` | The role may not call this route |
| `404` | `NOT_FOUND` | The item does not exist, or belongs to another employee and the caller is an Employee |
| `409` | `CONFLICT` | The item changed, or a unique value is taken |
| `422` | business code | A business rule refuses the request |
| `500` | `INTERNAL_ERROR` | Anything unexpected |

- `message` is English and never shown to users.
- Business codes are `<MODULE>_<WHAT>` in UPPER_SNAKE_CASE: `LEAVE_BALANCE_INSUFFICIENT`, `ATTENDANCE_MONTH_CLOSED`.
- A module's business codes are one enum in `<module-name>.errors.ts`.
- A released code is never renamed or reused.
- Codes set by the web API Client for responses that never reached the API: `UNAUTHENTICATED`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `SERVICE_UNAVAILABLE`, `TIMEOUT`, `NETWORK_ERROR`.

## OpenAPI

- Every route has `@ApiOperation` with a one-line summary and the module's tag.
- Every DTO property has `@ApiProperty` with `enum`, `nullable` and `format` (`uuid`, `date`, `date-time`) where they apply.
- Enums have `enumName`.
- Responses use `@ApiOkEnvelope`, `@ApiCreatedEnvelope` or `@ApiPagedEnvelope`; errors use the `ErrorResponse` schema.
- A DTO change is committed together with the regenerated `apps/api/openapi.json` and `apps/web/src/app/core/api/schema.d.ts`.
