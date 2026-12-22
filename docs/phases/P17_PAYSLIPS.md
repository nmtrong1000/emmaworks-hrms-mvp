---
phase: 17
status: planned
---

# Phase 17: Payslips

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Each employee gets their payslip after HR locks the pay period, without asking HR.

## Scope

**In:** In the Payroll module: payslip of each employee in the app, PDF with a password, email after the lock, corrected payslips sent again after a reopened period is locked.

**Out:** Payroll calculation, lock and reopen.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- Payroll is split into two phases: payroll and payslips. Reason: together they pass the limit of 15 acceptance criteria.
- A library makes the password-protected PDFs, payslips are stored in S3 and sent through SES, at no noticeable cost; the library needs an ADR at DESIGN.

## Deviations

None.

## Verification

None.
