---
id: adr-0021
status: accepted
date: 2026-12-21
---

# ADR 0021: Separate read and write code in each API module

## Context

The API is one NestJS app with one module per business area, and all modules share one PostgreSQL database. The API review checklist says a module does not query another module's data directly. The code does not follow it:

- The lists of leave requests, attendance requests, timesheets, employees and shift assignments join the tables of other modules. This lets the database filter, sort and page by employee name, department name or shift name.
- Since departments, positions and shifts moved to the Administration module, their lists count employees from the Employees module's tables.
- The checkout reminder job reads and writes attendance records and reads user accounts by itself.

The alternative is to call the service of the module that owns the data. A list would then load every row and sort and page in memory. The Administration module would also call the Employees module, which already calls it, so the two modules would depend on each other.

## Decision

- Each module splits its code into a write side and a read side:
  - `<thing>.service.ts` changes data. It writes only its own module's tables, and reads them only to check and save a change. To read another module's data it calls that module's queries; to change it, that module's service.
  - `<thing>.queries.ts` only reads. It reads the tables of any module with Prisma itself, and joins them through Prisma relations to filter, sort and page in the database. It never calls the queries or the service of another module.
- `common/` holds what the queries of several modules share and no module owns: who the logged-in user is and whose requests they may approve, and calculations without a database read, such as which days of a period are working days.
- A route that changes nothing calls queries. A route that changes data calls a service, which builds the response with its own module's queries.
- Departments, positions and shifts in use are protected by the database: their foreign keys are `ON DELETE RESTRICT`. The service turns Prisma's error `P2003` into the module's `*_IN_USE` error, so it does not count the rows of another module.
- ESLint checks that:
  - queries never create, update or delete;
  - queries never import the queries or the service of another module;
  - a service or a job never calls Prisma on another module's model;
  - no file writes another module's model.
  A join in a service cannot be checked by ESLint, so the review checklist covers it.

## Alternatives

- **Keep the rule and read through the owning module's service:** rejected. Lists would sort and page in memory, and Administration and Employees would depend on each other.
- **Read models: each module keeps copies of the data it shows, updated by events:** rejected. It needs events, a copy per table, a first fill and handling of late updates. That is too much for one company with fewer than 100 employees on one database.
- **Queries call the queries of the module that owns the data:** rejected. Attendance, Leave and Employees would import each other's code for every list.
- **All shared read code in `common/`:** rejected. Reads that one module uses, such as which shift an employee works today for Attendance, would sit outside that module.
- **Keep the code as it is and list the joins as exceptions:** rejected. Nothing would tell which reads are allowed.

## Consequences

- Renaming a column breaks the queries of other modules that read it. The Prisma types make TypeScript show each of them.
- Moving one module to its own database later means rewriting every query that joins its tables. They are easy to find: only `*.queries.ts` files read other modules' tables.
- The unit tests that mock a service also mock its queries.
