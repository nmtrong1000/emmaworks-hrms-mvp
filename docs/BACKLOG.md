# Backlog

> Requirements agreed for the next BRD version. Not in scope until that BRD is approved.

- A new requirement outside the current BRD goes here.
- A new entry is discussed first: all open questions in one round, each with a recommended answer. The entry is written only after the user agrees, and names the actors, flow, data, rules and edge cases, ready to move into the BRD as is.
- When the next BRD version is approved, `docs/BRD.md` is rewritten in full with the next `version` and a new subsection at the top of its Changelog, and the requirements it took leave this file. Older versions stay in git history.
- Each entry ends with a "Tech and cost" line. When its phase is planned, that line becomes a decision in the phase file. README.md and the ADR are updated at DESIGN, once the technology is chosen.

## Queries find the open transaction themselves

A technical change with no new behaviour. To do right after the Manager role is done, in its own pull request.

- **Problem:** a query called inside a transaction takes a second connection unless the caller passes it the transaction's `client`. With one connection per function, the two wait for each other and the request fails with a 500 after 5 seconds. Until this is done, each function has two connections.
- **Change:** the API keeps the open transaction in Node's `AsyncLocalStorage`. Services and queries read it from one place, and use the pool when no transaction is open. No function takes a `client` parameter any more, `takeLock` and the audit log included.
- **Rules:** lint refuses `$transaction` outside that one place. `DB_POOL_MAX` goes back to 1 on Lambda and in the API tests.
- **Tech and cost:** no new package or service; half the database connections.

## Fewer approval emails

To do after the entry above.

- **Actors:** the user who sends a request; the HR users and Managers who can approve it.
- **Flow:** the first request a user sends in a day is emailed to the approvers at once. Later requests of the same user on that day show only in "Duyệt yêu cầu".
- **Rules:**
  - An approver gets at most one new-request email per requester per day, leave and profile change requests together. The day is in Asia/Ho_Chi_Minh.
  - An Employee's request is emailed to HR users only; an HR user's or a Manager's to the other Managers. Who can approve does not change.
  - Decision emails to the requester do not change.
- **Edge cases:** cancelling a request and sending it again on the same day sends no second email. With no active HR user, an Employee's request is emailed to the Managers.
- **Example:** An sends 100 requests on 2027-03-01: HR users Lan and Mai get one email each, Manager Hùng none.
- **Tech and cost:** no new service; fewer emails than today.
