---
id: adr-0022
status: accepted
date: 2026-12-21
---

# ADR 0022: Advisory locks for a check followed by a write

## Context

Some changes first check a rule against the saved rows, then write. Two such requests that arrive at the same time can both pass the check before either one writes:

- Two overtime requests of one employee that overlap.
- Two leave requests of one employee that together use more days than the balance.
- HR enters an opening balance while the employee sends the first leave request, so the opening balance changes after the first request.

The code already guards against this in two different ways:

- Leave requests and the working calendar take a PostgreSQL advisory lock.
- Overtime requests lock the employee's row in the Employees module's table with `SELECT ... FOR UPDATE`.

Some changes that need such a guard have none, such as the opening balance.

## Decision

- A transaction takes an advisory lock if it checks a rule against saved rows and then writes, and two requests at the same time could both pass the check.
- The lock is `pg_advisory_xact_lock`, the first statement of the transaction.
- The check runs inside that transaction, after the lock.
- The lock is held until the transaction ends.
- The lock key is two numbers:
  - The first number names the area, such as leave or overtime. Each area has its own number, and no two areas share one.
  - The second number is `hashtext` of the id the rule is about, usually the employee's id. Requests for different employees then do not wait for each other.
  - A rule about the whole area, such as the working calendar, uses the area's number alone.
- Every change that the same rule depends on takes the same key. For example, the opening balance takes the leave lock of the employee.
- A rule that a unique constraint or a conditional update already enforces needs no lock. Examples:
  - "one pending request per employee", enforced by a partial unique index;
  - "decide only a pending request", enforced by `updateMany ... where status = PENDING`.

## Alternatives

- **Lock a row with `SELECT ... FOR UPDATE`:** rejected for three reasons.
  - The row is often in another module's table, which a module does not touch.
  - It needs a row that always exists.
  - Two areas that lock the same row wait for each other for no reason.
- **`SERIALIZABLE` transactions:** rejected. PostgreSQL then refuses one of two conflicting transactions, and every caller has to retry it.
- **An exclusion constraint for overlapping periods:** rejected. It covers overlaps only, not sums such as a leave balance, and Prisma's schema cannot describe it.
- **Session advisory locks (`pg_advisory_lock`):** rejected. Supavisor's transaction mode does not keep a session, so the lock could stay on a connection after the request ends.

## Consequences

- Overtime requests change from `SELECT ... FOR UPDATE` on the employees table to an advisory lock.
- The opening balance, the freeze of a leave year and the yearly grant take the leave lock of each employee they change.
- The area numbers are listed in one file, `common/database/advisory-lock.ts`, so no two areas share one.
- A request for one employee waits only for another change of the same employee in the same area. These changes are short, so the wait is short.
- A missing lock cannot be caught by lint. The API review checklist covers it.
