---
phase: 16
status: planned
---

# Phase 16: Payroll

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today only the accountant calculates pay, and HR has nothing to compare the result with. This phase gives HR the pay of every employee for each pay period, to check against the accountant's result and lock. The monthly timesheet and its export now follow the pay period instead of the calendar month.

## In Scope

- Cut-off day and pay periods
- Timesheet and Excel export by pay period
- Rates and limits, with the date they apply from
- Tax and insurance marks on allowance types
- Dependants and insurance salary of an employee
- Gross pay
- Insurance and personal income tax
- Added items and other deductions
- Net pay and the employer's share
- Lock and reopen of a period

## Out of Scope

- Payslips in the app, as PDF and by email
- Bank payment
- Tax and insurance filing

## Tasks

### Database

None.

### API

None.

### Web

None.

### Infra

None.

### Docs

None.

## Acceptance criteria

None.

## Decisions

- The monthly timesheet and its Excel export follow the pay period. Reason: otherwise the accountant's result and the payroll cover different days.
- Allowances are always paid in full, also when an employee joins or leaves inside the period.
- Sick leave follows the paid or unpaid mark of its leave type. Reason: no special rule for one type.
- HR enters added items as well as deductions. Reason: bonuses and the 13th-month salary belong on the payslip.
- Nobody types over a calculated amount. Reason: every amount can be explained from its source.
- HR enters the pay for unused annual leave at resignation by hand.
- Admin, not HR, sets the tax and insurance marks of an allowance type. Reason: Admin already owns the list.
- The insurance salary is the contract salary plus the marked allowances. Reason: regular allowances count for insurance by law.
- A period with pending requests or missing check-outs cannot be locked. Reason: the same rule as the Excel export.

## Verification

None.
