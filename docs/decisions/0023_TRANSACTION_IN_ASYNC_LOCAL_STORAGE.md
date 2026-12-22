---
id: adr-0023
status: accepted
date: 2026-12-22
---

# ADR 0023: Keep the open transaction in AsyncLocalStorage

## Context

Prisma runs a query in a transaction only when the query is sent through the `client` that `$transaction` gives. A query sent through the shared Prisma client takes another connection, even inside the transaction.

Services write and queries read, in separate classes. A check inside a transaction, such as the leave balance, therefore calls functions of other classes, and each of them needs the `client` as a parameter. A function that does not take it still compiles.

This failed on staging. A Lambda function has one database connection. The transaction held it, a query inside the transaction waited for another one, and the request ended with a 500 after 5 seconds. Correcting attendance, entering an opening leave balance, asking for annual leave and the yearly grant were affected. The API tests passed, because they ran with 5 connections.

## Decision

- `PrismaService` keeps the open transaction in Node's `AsyncLocalStorage`. Inside `prisma.transaction(work)`, every query sent through `PrismaService` runs in that transaction, whichever class sends it. Outside, it takes any free connection.
- No function takes a `client` parameter.
- A `transaction` inside another one joins it: both commit or neither does.
- ESLint refuses `$transaction` outside `PrismaService`.
- Each Lambda function has one database connection, and so do the API tests.
- Work started inside a transaction is awaited there. A query that runs after the transaction has ended fails.

## Alternatives

- **Pass `client` to every function, as the Prisma documentation shows:** rejected. A forgotten parameter compiles, and shows only when the function runs with one connection.
- **Two connections for each Lambda function:** rejected. It doubles the connections to the database, and a query on the second one does not see what the transaction has written.
- **Read everything before the transaction starts:** rejected. A check that depends on a lock must read after the lock is taken.
- **The `nestjs-cls` package with its transactional plugin:** rejected. It does the same with two more packages, for about 20 lines of code.

## Consequences

- Services and queries use `this.prisma` everywhere, in and out of a transaction.
- A function alone does not show whether it runs in a transaction; its caller decides. `takeLock` and the audit log say in their comments that they belong in one.
- Two requests at the same moment need two apps in an API test, as they need two Lambda instances in production.
