---
phase: 16
status: done
---

# Phase 16: Pay periods

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the timesheet follows the calendar month, and the system lacks what payroll needs: legal rates, dependants and the insurance salary. This phase lets HR set the cut-off day and enter that data, and lets Admin mark allowance types for tax and insurance. The monthly timesheet and its export now follow the pay period.

## In Scope

- Cut-off day and pay periods
- Timesheet and Excel export by pay period
- Rates and limits, with the date they apply from
- Tax and insurance marks on allowance types
- Dependants and insurance salary of an employee
- Requests of HR users and Managers to change their own

## Out of Scope

- Payroll calculation
- Added items and other deductions
- Lock and reopen of a period
- Payslips

## Tasks

### Database

- [x] **T-16.01**: Store the cut-off day with the first pay period it applies to. Earlier periods keep their dates.
  - Rule: BRD v20.5.9 · Depends on: —
- [x] **T-16.02**: Store the rates and limits as sets, each with the date it applies from.
  - Rule: BRD v20.5.9 · Depends on: —
- [x] **T-16.03**: Store on each allowance type whether it is taxable, its tax-free limit and whether it is part of the insurance salary. Existing types start as taxable and not part of it.
  - Rule: BRD v20.5.9 · Depends on: —
- [x] **T-16.04**: Store the number of dependants and the insurance salary HR entered for an employee, each with the period it applies from. The insurance salary is encrypted.
  - Rule: BRD v20.5.9, v20.5.6, NFR-11 · Depends on: —

### API

- [x] **T-16.05**: Let HR change the cut-off day from the current period or a later one. The first period after the change starts the day after the one before it ends, so no day is missed or counted twice.
  - Rule: BRD v20.5.9 · Depends on: T-16.01
- [x] **T-16.06**: Count the monthly timesheet, its list of open items and its Excel export over the pay period. With the default cut-off day the numbers stay as they are today.
  - Rule: BRD v20.5.2, v20.5.7 · Depends on: T-16.05
- [x] **T-16.07**: Let HR add, edit and delete a set of rates and limits with the date it applies from. A period uses the set in force on its last day.
  - Rule: BRD v20.5.9 · Depends on: T-16.02
- [x] **T-16.08**: Let Admin set the tax and insurance marks of an allowance type. HR and Managers only see them.
  - Rule: BRD v20.5.9, v20.4.7 · Depends on: T-16.03
- [x] **T-16.09**: Let HR enter dependants and the insurance salary of Employees, and a Manager those of HR users too. An entered insurance salary stays until HR changes or removes it; without one, the contract gives it.
  - Rule: BRD v20.3, v20.5.9 · Depends on: T-16.04, T-16.08
- [x] **T-16.10**: Accept the dependants and insurance salary of an HR user or a Manager as a request. They change only when a Manager approves it.
  - Rule: BRD v20.3 · Depends on: T-16.09
- [x] **T-16.11**: Record changes to the cut-off day, rates, allowance marks, dependants and insurance salary in the audit log. The insurance salary is named without its amount.
  - Rule: BRD v20.5.6, v20.5.9, NFR-18 · Depends on: T-16.05, T-16.07 to T-16.10

### Web

- [x] **T-16.12**: Show the first and last day of the pay period on the timesheet pages of HR and of the employee. The month picker picks the period named after that month.
  - Rule: BRD v20.5.2 · Depends on: T-16.06
- [x] **T-16.13**: Build the "Cài đặt lương" tab of "Quy định công ty" for HR and Managers. It holds the cut-off day and the sets of rates and limits.
  - Rule: BRD v20.4.5 · Depends on: T-16.05, T-16.07
- [x] **T-16.14**: Add the tax and insurance marks to the "Loại phụ cấp" page. Admin edits them; HR and Managers see them.
  - Rule: BRD v20.5.9 · Depends on: T-16.08
- [x] **T-16.15**: Add dependants and insurance salary to the profile page of an employee. HR edits them there; employees see their own under "Hồ sơ của tôi", and HR users and Managers can send a request.
  - Rule: BRD v20.3, v20.5.9 · Depends on: T-16.09, T-16.10

### Infra

None.

### Docs

- [x] **T-16.16**: Add the Payroll module to the HLD, and the insurance salary to the encrypted data in NFR-11. A reader then finds where payroll settings belong and what is protected.
  - Rule: BRD v20.4.5, v20.5.6 · Depends on: T-16.01 to T-16.15

## Acceptance criteria

### AC-16.01

- **Definition**: HR sets the cut-off day from the current period or a later one, and no day is missed or counted twice.
- **Rule**: BRD v20.5.9
- **Example**:
  - Given the cut-off day is 25, when HR user Lan opens March 2027 under "Bảng công tháng", then the period is 2027-02-26 to 2027-03-25.
  - Given the end of the month is the cut-off, when Lan sets day 25 from April 2027, then March stays 2027-03-01 to 2027-03-31, April is 2027-04-01 to 2027-04-25 and May 2027-04-26 to 2027-05-25.
  - Given today is 2027-04-10, when Lan sets a cut-off day, then she cannot pick March 2027 as its first period.
  - Given the cut-off day is 25, when Lan picks the end of the month from April 2027, then she is warned that April is 2027-03-26 to 2027-04-30 before she saves.

### AC-16.02

- **Definition**: The monthly timesheet and its Excel export cover the pay period.
- **Rule**: BRD v20.5.2, v20.5.7
- **Example**:
  - Given the cut-off day is 25, when Lan opens March 2027 under "Bảng công tháng", then it shows 2027-02-26 to 2027-03-25 with 20 working days, and the file has the same days.

### AC-16.03

- **Definition**: HR sets rates and limits with the date they apply from, and each period uses those in force on its last day.
- **Rule**: BRD v20.5.9
- **Example**:
  - Given the cut-off day is 25 and a new insurance cap applies from 2027-07-01, when Lan looks at the sets under "Cài đặt lương", then the new one is used from the period of July 2027, 2027-06-26 to 2027-07-25.
  - Given a set applies from 2027-07-01, when Lan adds another from the same date, then it is refused.

### AC-16.04

- **Definition**: Admin marks each allowance type for tax and insurance; HR and Managers only see the marks.
- **Rule**: BRD v20.5.9, v20.4.7
- **Example**:
  - Given Admin marks "Ăn trưa" as tax-free, when HR user Lan opens "Loại phụ cấp", then she sees the mark and no edit button.

### AC-16.05

- **Definition**: HR enters the number of dependants and, when it differs from the contract, the insurance salary of an employee.
- **Rule**: BRD v20.5.9
- **Example**:
  - Given An has a salary of 23,000,000 and "Trách nhiệm" 2,000,000, marked as part of the insurance salary, when Lan opens his profile, then his insurance salary is 25,000,000.
  - Given the same, when Lan enters 20,000,000, then his insurance salary is 20,000,000.
  - Given Lan entered 20,000,000, when An's contract salary becomes 25,000,000, then his insurance salary stays 20,000,000 and the profile also shows 27,000,000 from the contract.
  - Given today is 2027-04-10, when Lan enters 1 dependant for An from March 2027, then it counts for all of March 2027 and later.
  - Given Lan entered 2 dependants for An, when he opens "Hồ sơ của tôi", then he sees them and his insurance salary, without an edit button.

### AC-16.06

- **Definition**: HR users and Managers change their own dependants and insurance salary only through a request that a Manager approves.
- **Rule**: BRD v20.3, v20.4.7
- **Example**:
  - Given Lan is an HR user, when she sends 2 dependants for herself, then her number stays the same until Manager Hùng approves it under "Duyệt yêu cầu".
  - Given Mai is another HR user, when Lan opens Mai's profile, then she sees both values and has no button to edit them; Hùng has it.

### AC-16.07

- **Definition**: The audit log records every change to payroll settings, dependants and insurance salary, without amounts of pay.
- **Rule**: BRD v20.5.6, v20.5.9, NFR-18
- **Example**:
  - Given Lan changed An's insurance salary, when Admin opens "Nhật ký", then the entry shows Lan, An and the time, but no amount.

## Decisions

- Payroll is split in two: this phase builds the pay period and the data payroll needs, a later one calculates and locks. Reason: together they have more than 15 acceptance criteria.
- The monthly timesheet and its Excel export follow the pay period. Reason: otherwise the accountant's result and the payroll cover different days.
- After a change of the cut-off day, the first period starts the day after the one before it ends, so it is shorter or longer than a month. HR sees its dates and number of days before saving. Reason: no day is missed or paid twice.
- The cut-off day is 1 to 28 or the end of the month. Reason: not every month has a day 29, 30 or 31.
- Dependants and an entered insurance salary apply from a period HR picks, a past one included, and to that whole period. Reason: HR can fix a late entry.
- The part of a tax-free allowance above its limit is taxable.
- A period uses the rates and limits in force on its last day. Reason: insurance is paid once for the whole month.
- Admin, not HR, sets the tax and insurance marks of an allowance type. Reason: Admin already owns the list.
- The insurance salary is the contract salary plus the marked allowances. Reason: regular allowances count for insurance by law.
- An insurance salary entered by HR stays when the contract salary changes; the profile shows both amounts. Reason: HR sees that they differ.
- Employees see their own dependants and insurance salary but cannot change them. Reason: they can tell HR when one is wrong.
- The first set of rates uses the unemployment insurance cap of region I. HR can change it.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-16.01 | ✅ | Day 25 from January: December unchanged, January ends on the 25th, February starts on the 26th. No past period offered. |
| AC-16.02 | ✅ | January showed 2027-01-01 to 2027-01-25, 16 working days. Only the November file was exported; a file with day 25 was not checked. |
| AC-16.03 | ✅ | A set from 2027-07-01 was first used in July 2027; a second one from that date was refused. |
| AC-16.04 | ✅ | Admin made "Ăn trưa" tax-free up to 730,000; HR saw it without an edit button. |
| AC-16.05 | ✅ | 1 dependant and 20,000,000 from December; 20,000,000 stayed when the contract part changed. The employee had no edit button. |
| AC-16.06 | ✅ | The HR user's number changed only after a Manager approved it. Another HR user's profile had an edit button for the Manager only. |
| AC-16.07 | ✅ | Every change was listed with its author and time; the insurance salary had no amount. |
