---
phase: 16
status: planned
---

# Phase 16: Payslips

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Each employee gets their payslip after HR locks the pay period, without asking HR.

## Scope

**In:** In the Payroll module: payslip of each employee in the app, PDF with a password, email after the lock, corrected payslips sent again after a reopened period is locked.

**Out:** Payroll calculation, lock and reopen (phase 15).

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- Payroll is split into phases 15 and 16. Reason: together they pass the limit of 15 acceptance criteria. (Decided by the user before PLANNING, 2026-12-20)
- A library makes the password-protected PDFs, payslips are stored in S3 and sent through SES, at no noticeable cost; the library needs an ADR at DESIGN. (Decided by the user before PLANNING, 2026-12-20)

## Deviations

None.

## Verification

None.
