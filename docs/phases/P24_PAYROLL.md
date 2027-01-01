---
phase: 24
status: planned
---

# Phase 24: Payroll

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today only the accountant calculates pay, and HR has nothing to compare the result with. This phase gives HR the pay of every employee for each pay period, to check against the accountant's result and lock.

## In Scope

- Gross pay
- Insurance and personal income tax
- Added items and other deductions
- Net pay and the employer's share
- List of active employees without a contract
- Lock and reopen of a period
- Requests of HR users and Managers for their own items

## Out of Scope

- Pay periods, rates and limits, dependants and insurance salary
- Payslips in the app, as PDF and by email
- Bank payment
- Tax and insurance filing

## Tasks

### Database

- [ ] **T-24.01**: Store added items and other deductions of an employee in a period, with name, amount and tax mark. Amounts are encrypted.
  - Rule: BRD v19.5.9, v19.5.6, NFR-11 · Depends on: —
- [ ] **T-24.02**: Store the locked payroll of a period: its dates, its rates and limits, and every amount of every employee, encrypted. Later changes to the sources do not touch it.
  - Rule: BRD v19.5.2, v19.5.9, NFR-11 · Depends on: —

### API

- [ ] **T-24.03**: Calculate gross pay from contracts, paid days, allowances, overtime and night hours. A salary change inside the period pays each day at the salary of that day.
  - Rule: BRD v19.5.9, v19.5.3 · Depends on: —
- [ ] **T-24.04**: Calculate the insurance of the employee and the employer, and the union fee, up to the legal caps. Probation, or 14 or more working days without pay, means no insurance.
  - Rule: BRD v19.5.9 · Depends on: T-24.03
- [ ] **T-24.05**: Calculate personal income tax with the brackets and deductions, or the flat rate for a probation contract under 3 months. Overtime and night pay within the legal hours are left out.
  - Rule: BRD v19.5.9 · Depends on: T-24.04
- [ ] **T-24.06**: Let HR add, edit and delete added items and other deductions while the period is not locked. Net pay follows at once; a calculated amount cannot be changed.
  - Rule: BRD v19.5.9, v19.3 · Depends on: T-24.01, T-24.05
- [ ] **T-24.07**: Return the payroll of a period for every employee with a contract in effect, and the active employees without one. The current period counts up to yesterday and is provisional.
  - Rule: BRD v19.5.9, v19.4.7 · Depends on: T-24.06
- [ ] **T-24.08**: Let HR lock a period after it ends and reopen it. The lock is refused while a day has a pending request or a missing check-out, and the open items are listed.
  - Rule: BRD v19.5.9 · Depends on: T-24.02, T-24.07
- [ ] **T-24.09**: Refuse a change of the cut-off day or of a set of rates that a locked period uses. HR reopens the period first.
  - Rule: BRD v19.5.9 · Depends on: T-24.08
- [ ] **T-24.10**: Accept added items and deductions of an HR user or a Manager as a request. They count only when a Manager approves it.
  - Rule: BRD v19.3 · Depends on: T-24.06
- [ ] **T-24.11**: Record added items, deductions, locks and reopens in the audit log. Amounts are never shown there.
  - Rule: BRD v19.5.6, v19.5.9, NFR-18 · Depends on: T-24.08, T-24.10

### Web

- [ ] **T-24.12**: Build the "Bảng lương" page for HR and Managers. It lists gross pay, deductions, net pay and the employer's share by employee, and the employees without a contract.
  - Rule: BRD v19.4.5, v19.5.9 · Depends on: T-24.07
- [ ] **T-24.13**: Build the payroll page of one employee in a period. It shows how each amount is made up, and HR enters added items and deductions there.
  - Rule: BRD v19.5.9 · Depends on: T-24.06, T-24.10, T-24.12
- [ ] **T-24.14**: Add lock and reopen to the "Bảng lương" page. Open items are listed with links, and a locked period has no button to change anything but "Mở lại".
  - Rule: BRD v19.5.9 · Depends on: T-24.08, T-24.12

### Infra

None.

### Docs

- [ ] **T-24.15**: Show the payroll calculation and lock in the HLD, and add payroll data to the encrypted data in NFR-11. A reader then finds what payroll reads and what is protected.
  - Rule: BRD v19.4.5, v19.5.6 · Depends on: T-24.01 to T-24.14

## Acceptance criteria

Unless a case says otherwise: the cut-off day is the end of the month, An is an Employee with an indefinite-term contract, salary 23,000,000 and no dependants, and March 2027 has 23 standard days.

### AC-24.01

- **Definition**: The payroll lists every employee with a contract in effect in the period, and apart from them the active employees without one.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given Chi is active without a contract, when Lan opens March 2027 under "Bảng lương", then An is in the payroll and Chi is in the list of employees without a contract.
  - Given Bình's last working day was 2027-02-26, when Lan opens March 2027, then he is in neither.

### AC-24.02

- **Definition**: Pay for days is the contract salary by paid days over standard days; allowances are paid in full.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given An had 1 day of unpaid leave in March 2027 and gets "Ăn trưa" 730,000, when Lan opens his payroll, then he has 22 / 23 paid days, 22,000,000 for them and 730,000 of allowances.
  - Given the day was paid leave, when Lan opens his payroll, then he has 23 / 23 paid days and 23,000,000 for them.

### AC-24.03

- **Definition**: Payroll follows the tax and insurance marks of each allowance type.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given "Ăn trưa" is tax-free and An gets 730,000, when Lan opens his payroll, then his taxable pay does not hold it.
  - Given "Trách nhiệm" is part of the insurance salary and An gets 2,000,000, when Lan opens his payroll, then his insurance salary is 25,000,000.

### AC-24.04

- **Definition**: When the salary changes inside a period, each day is paid at the salary of that day.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given an appendix raises An's salary to 34,500,000 from 2027-03-15 and he worked every day, when Lan opens March 2027, then he has 10 days for 10,000,000 and 13 days for 19,500,000.

### AC-24.05

- **Definition**: Overtime is paid by its group, and hours between 22:00 and 06:00 get the night rates on top.
- **Rule**: BRD v19.5.9, v19.5.3
- **Example**:
  - Given An has 4 counted weekday overtime hours before 22:00, when Lan opens his payroll, then his overtime pay is 750,000.
  - Given An has counted overtime 20:00–23:00 on a weekday, when Lan opens his payroll, then overtime pay and night pay together are 625,000.

### AC-24.06

- **Definition**: Insurance is taken from the insurance salary up to the legal caps, and not at all on probation or with 14 or more working days without pay.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given An's insurance salary is 23,000,000, when Lan opens his payroll, then he pays 1,840,000 social, 345,000 health and 230,000 unemployment insurance.
  - Given Dũng's is 60,000,000 and the social and health cap is 50,600,000, when Lan opens his payroll, then he pays 4,048,000, 759,000 and 600,000.
  - Given An had 14 days of unpaid leave, when Lan opens his payroll, then he pays no insurance; with 13 days he pays it in full.

### AC-24.07

- **Definition**: Personal income tax follows the brackets after insurance and deductions, or the flat rate for a probation contract under 3 months.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given An worked all of March 2027, when Lan opens his payroll, then his tax is 5% of 5,085,000: 254,250.
  - Given the same with 1 dependant, when Lan opens his payroll, then his tax is 0.
  - Given Chi has a 2-month probation contract with taxable pay of 11,500,000 and the threshold is 5,000,000, when Lan opens her payroll, then her tax is 1,150,000.
  - Given Chi's taxable pay is 4,000,000, when Lan opens her payroll, then her tax is 0.

### AC-24.08

- **Definition**: HR enters added items and other deductions for an employee, and nobody can type over a calculated amount.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given An's net pay is 20,330,750, when Lan adds the deduction "Tạm ứng" 2,000,000, then his net pay is 18,330,750.
  - Given Lan adds "Thưởng" 1,000,000 as tax-free, when she looks at his payroll, then net pay is 1,000,000 higher and the tax is the same.
  - Given Lan looks at his insurance and tax, when she clicks them, then there is no field to change them.

### AC-24.09

- **Definition**: The payroll shows the employer's insurance and the union fee of each employee.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given An's insurance salary is 23,000,000 and the rates are 17.5%, 3%, 1% and 2%, when Lan opens his payroll, then the employer pays 4,025,000, 690,000, 230,000 and a union fee of 460,000.

### AC-24.10

- **Definition**: HR locks a period only after it ends and without open items.
- **Rule**: BRD v19.5.9
- **Example**:
  - Given today is 2027-03-31, when Lan opens March 2027, then it is marked provisional and cannot be locked.
  - Given today is 2027-04-01 and An did not check out on 2027-03-11, when Lan opens March 2027, then that day is listed and "Khóa kỳ lương" is disabled.
  - Given the day is corrected, when Lan clicks "Khóa kỳ lương", then the period shows "Đã khóa".

### AC-24.11

- **Definition**: A locked payroll does not change until HR reopens it.
- **Rule**: BRD v19.5.2, v19.5.9
- **Example**:
  - Given March 2027 is locked, when Lan corrects a day of An in it, then the timesheet changes and his payroll does not.
  - Given the same, when Lan clicks "Mở lại", then his payroll follows the correction and the period can be locked again.

### AC-24.12

- **Definition**: HR users and Managers get added items and deductions only through a request that a Manager approves, or from a Manager directly for HR users.
- **Rule**: BRD v19.3, v19.4.7
- **Example**:
  - Given Lan is an HR user, when she sends the deduction "Tạm ứng" 2,000,000 for herself, then her net pay stays the same until Manager Hùng approves it under "Duyệt yêu cầu".
  - Given Mai is another HR user, when Lan opens Mai's payroll, then she sees it and has no button to add an item.
  - Given Hùng opens Mai's payroll, when he adds an item, then it is saved.

### AC-24.13

- **Definition**: The audit log records every payroll change, lock and reopen, without pay amounts.
- **Rule**: BRD v19.5.6, v19.5.9, NFR-18
- **Example**:
  - Given Lan added a deduction for An and locked March 2027, when Admin opens "Nhật ký", then both entries show Lan and the time, and the deduction has no amount.

## Decisions

- Allowances are always paid in full, also when an employee joins or leaves inside the period.
- Sick leave follows the paid or unpaid mark of its leave type. Reason: no special rule for one type.
- HR enters added items as well as deductions. Reason: bonuses and the 13th-month salary belong on the payslip.
- Nobody types over a calculated amount. Reason: every amount can be explained from its source.
- HR enters the pay for unused annual leave at resignation by hand.
- A period with pending requests or missing check-outs cannot be locked. Reason: the same rule as the Excel export.
- HR or a Manager locks a period once for the whole company, HR users and Managers included. Reason: a lock changes nobody's amounts. BRD section 4.7 limits an HR user to Employees and has to change.
- A locked period keeps a copy of its dates and of its rates and limits, next to the amounts. Reason: a later change of the settings cannot change a locked payroll.

## Verification

None.
