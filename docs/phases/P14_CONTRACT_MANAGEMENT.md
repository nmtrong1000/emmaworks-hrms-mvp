---
phase: 14
status: planned
---

# Phase 14: Contract management

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR keeps every employee's contracts and appendices within the limits of the Labour Code and is reminded before one ends; employees see their own.

## Scope

**In:** A separate Contracts module: contracts and their history, contract numbers, allowance types set by Admin, encrypted salary and allowances, legal limits and exceptions, appendices, signed scans and the lock they set, contract type and official contract start date taken from the contracts, the contract now in effect of existing employees, end of the contract at resignation, employee view of their own contracts, dashboard reminders.

**Out:** Company details, Word templates and contract files (phase 15), payroll calculation, reading a contract from a scan.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- Contracts are a module of their own, not part of Employees. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-20)
- The contract type and the official contract start date come from the contracts and are no longer edited on the profile. Reason: one source, so the profile cannot differ from the contract. (Decided by the user before PLANNING, 2026-12-20)
- HR picks the job group of a probation contract on the contract, not Admin per position. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-20)
- A contract is locked by its signed scan, not from the start. Reason: the record must match the signed paper. (Decided by the user before PLANNING, 2026-12-20)
- A new contract closes the one in effect by itself. Reason: the user's choice; no separate step for HR. (Decided by the user before PLANNING, 2026-12-20)
- For an existing employee HR enters only the contract in effect, plus the official contract start date and the number of earlier definite-term contracts. Reason: without them annual leave and the definite-term limit would be wrong. (Decided by the user before PLANNING, 2026-12-20)
- Allowances are picked from a list of types. Reason: payroll needs to know the type of each one. (Decided by the user before PLANNING, 2026-12-20)

## Deviations

None.

## Verification

None.
