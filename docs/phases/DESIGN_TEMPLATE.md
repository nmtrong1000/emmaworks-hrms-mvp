# Design: Phase <n>

<!--
How to use this template
- At DESIGN, copy it to docs/phases/PHASE_DESIGN.md. That file is gitignored and holds the design of the phase in progress only; empty it when the phase is done.
- Keep every section, in this order, with these headings and formats. Do not add sections, columns or other formats. A section with nothing in it says "None."
- Follow the rules in each comment, then delete the comment.
- Write in English, short sentences. Name things with the BRD's words and the task IDs of the phase file.
-->

## 1. Overview

<!--
The size of the change at a glance, one line each. Counts and names only; the details are in the sections below.
-->

- Database: <n> new tables (<names>), <n> changed tables (<names>), <n> new enums (<names>).
- ADRs: <number and title of each new ADR>.
- HLD: <what changes: module, arrow, event>.
- BRD: <section and what changes>.
- New dependencies: <package, app, why>.
- New AWS resources: <resource, why>.

## 2. api

### Database

<!--
One block per new or changed table, with its Prisma model name. A changed table lists only the columns it adds, changes or drops; id, createdAt and updatedAt are left out. Rules are in docs/conventions/DATABASE.md.
-->

Migration: `<yyyyMMddHHmmss>_<name>`

#### <Model> (new | changed)

| Column | Type | Null | Default | Note |
| --- | --- | --- | --- | --- |
| <name> | <String, Int, Decimal(5,1), DateTime, enum, relation> | yes / no | <value or —> | <what it holds, foreign key, unique> |

- Indexes: <columns, unique or not, why>.
- Enums: <Name>: <VALUE_1>, <VALUE_2>.

### Routes

<!--
One row per new or changed route. Role: who may call it, from BRD v1.4.5. Request and Response: the DTO names; their fields are listed under DTOs. Rules are in docs/conventions/API_DESIGN.md.
-->

| Method | Path | Role | Request | Response | New / changed |
| --- | --- | --- | --- | --- | --- |
| <GET> | </leave-requests> | <EMPLOYEE, HR> | <DTO or —> | <DTO> | <new> |

### DTOs

<!--
One block per new or changed DTO. A changed DTO lists only the fields it adds, changes or drops.
-->

#### <DtoName> (new | changed)

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| <name> | <string, number, enum Name, DtoName[]> | yes / no | <format, min, max, or —> |

### Errors

<!--
One row per new business error code.
-->

| Code | HTTP status | When |
| --- | --- | --- |
| <MODULE_REASON> | <422> | <the case, with real values> |

### Events and email

<!--
One row per email, event or scheduled job added or changed.
-->

| Kind | Name | Trigger | Recipient | Content |
| --- | --- | --- | --- | --- |
| <email, event or job> | <name> | <what causes it> | <role or person, or —> | <what it says or does> |

## 3. web

### Screens

<!--
One row per new or changed screen.
-->

| Route | Screen | Role | Change |
| --- | --- | --- | --- |
| </leave> | <Leave> | <EMPLOYEE> | <new, or what changes> |

### Flows

<!--
One block per flow a user can do. Steps from the user's click to the result.
-->

#### <Flow name> (<role>)

1. <the user clicks or types>
2. <the screen shows or calls the route>
3. <the result the user sees>

## 4. infra

### Resources

<!--
One row per resource, environment variable, permission or schedule added or changed.
-->

| Kind | Name | Change | Why |
| --- | --- | --- | --- |
| <resource, env var, permission or schedule> | <name> | <new, or what changes> | <reason> |

## 5. Design decisions

<!--
Filled at DESIGN. One line for each question the user answered in the design questions.
Technical choices only. A question about a business rule, a task or an acceptance criterion belongs to ASK QUESTIONS: stop, ask it there and update the phase file.
-->

- Round <n>: <question>: <answer>.
