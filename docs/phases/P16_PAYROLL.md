---
phase: 16
status: planned
---

# Phase 16: Payroll

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR gets the pay of every employee for each pay period, checks it against the accountant's result and locks it.

## Scope

**In:** A separate Payroll module: cut-off day, monthly timesheet and Excel export by pay period, rates and limits with the date they apply from, tax and insurance marks on allowance types, number of dependants and insurance salary of an employee, gross pay, insurance, personal income tax, net pay, employer's share, added items and other deductions, lock and reopen.

**Out:** Payslips in the app, as PDF and by email, bank payment, tax and insurance filing.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- The monthly timesheet and its Excel export follow the pay period. Reason: otherwise the accountant's result and the payroll cover different days.
- Allowances are always paid in full, also when an employee joins or leaves inside the period. Reason: the user's choice.
- Sick leave follows the paid or unpaid mark of its leave type. Reason: no special rule for one type.
- HR enters added items as well as deductions. Reason: bonuses and the 13th-month salary belong on the payslip.
- Nobody types over a calculated amount. Reason: every amount can be explained from its source.
- HR enters the pay for unused annual leave at resignation by hand. Reason: the user's choice.
- Admin, not HR, sets the tax and insurance marks of an allowance type. Reason: Admin already owns the list.
- The insurance salary is the contract salary plus the marked allowances. Reason: regular allowances count for insurance by law.
- A period with pending requests or missing check-outs cannot be locked. Reason: the same rule as the Excel export.

## Deviations

None.

## Verification

None.
