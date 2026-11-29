# Logging

Rules for writing a log line in the API and the jobs. What must never be logged is in the API review checklist.

## Format

- Log through the logger in `apps/api/src/common/`, never `console.log`.
- One JSON object per line:

| Field | Required | Value |
| --- | --- | --- |
| `level` | yes | `error`, `warn`, `info`, `debug` |
| `time` | yes | ISO 8601 in UTC |
| `requestId` | yes | Request id; for a job, the job run id |
| `userId` | when logged in | Cognito `sub` |
| `module` | yes | Module name, or `job:<job-name>` |
| `event` | `info` and above | `<thing>.<what_happened>` in snake_case: `leave_request.approved`, `job.leave_grant.finished` |
| `message` | yes | Short English sentence |
| other | no | Ids and counts only: `leaveRequestId`, `count`, `durationMs` |

## Levels

| Level | When |
| --- | --- |
| `error` | Failed and needs a person: unexpected exception, AWS or database call failed. Include name, message and stack |
| `warn` | Went wrong but was handled: retry, rare refused rule |
| `info` | Business event, job start and finish |
| `debug` | Development detail |

- `400`, `403`, `404` and `422` are not `error`.
