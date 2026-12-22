---
phase: 18
status: planned
---

# Phase 18: Manager role

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Admin gives the Manager role; a Manager approves the requests of HR users and makes the changes an HR user cannot make on their own data.

## Scope

**In:** The Manager role with every HR permission, the approval rules for Employee, HR and Manager requests, self-approval by a Manager, the own-data rule for HR users and Managers, approval emails to everyone who can approve, the last active Manager rule, the role name "Quản lý" / "Manager", the deploy runbook's required first accounts: one Admin, one Manager and one HR user, and assigning the first Manager on staging.

**Out:** Admin permissions for a Manager, Managers of one department.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- An HR user does not change their own contracts, appendices, opening leave balance, number of dependants, insurance salary, added items or other deductions, nor cancel their own approved leave after its start date; a Manager does it. A Manager changes these on their own data directly, and the audit log records it. Reason: an HR user must not set their own pay. (Decided by the user before PLANNING, 2026-12-22)
- After the start date, an HR user or a Manager cancels an approved leave; only a Manager cancels an HR user's own. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-22)
- The deploy runbook creates three required first accounts by hand: one Admin, one Manager and one HR user, the last two with an employee record. The Manager and the HR user then complete each other's data in the app. No migration gives the role. Reason: without a Manager, nobody approves an HR user's request. (Decided by the user before PLANNING, 2026-12-22)
- A Manager has exactly the HR permissions, no Admin permission such as the audit log or user accounts. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-22)
- The role is shown as "Quản lý" in Vietnamese and "Manager" in English. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-22)

## Deviations

None.

## Verification

None.
