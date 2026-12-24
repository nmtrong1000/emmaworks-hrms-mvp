---
phase: 14
status: done
---

# Phase 14: Contract management

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today HR keeps contracts on paper, and the system knows only the contract type. This phase lets HR keep every contract and appendix within the limits of the Labour Code; employees see their own. The contract type and official start date now come from the contract, not the profile.

## In Scope

- Contracts and their history, with contract numbers
- A menu for the contracts of all employees, and a page for each contract
- Allowance types, set by Admin
- Salary and allowances, stored encrypted
- Legal limits and their exceptions
- Appendices
- Signed copies, which lock the contract
- Contract type and official start date taken from the contract
- Contract now in effect of existing employees
- End of the contract at resignation
- Own contracts for employees
- Requests of HR users and Managers to change their own contracts

## Out of Scope

- Company details
- Word templates and contract files
- Reminders before a contract ends
- Payroll calculation
- Reading a contract from a scan

## Tasks

### Database

- [x] **T-14.01**: Store allowance types with their name and whether they are in use. Two types cannot have the same name.
  - Rule: BRD v14.4.4 · Depends on: —
- [x] **T-14.02**: Store contracts with number, type, dates and legal exception, and their terms: job title, salary, allowances and signed copy. Amounts are encrypted, and two contracts cannot share a number.
  - Rule: BRD v14.5.8, v14.5.6, ADR 0017 · Depends on: T-14.01
- [x] **T-14.03**: Store each appendix as a new set of terms of its contract, with its date and signed copy. The terms of any day are the latest ones on or before it.
  - Rule: BRD v14.5.8, v14.5.6, ADR 0017 · Depends on: T-14.02
- [x] **T-14.04**: Let a profile have no contract type. Existing profiles keep their contract type and official contract start date until HR enters a contract.
  - Rule: BRD v14.5.8 · Depends on: —
- [x] **T-14.05**: Store contract changes in a profile change request: a contract or appendix to add, edit or delete, or a signed copy. Proposed amounts are encrypted.
  - Rule: BRD v14.3, v14.5.6, ADR 0017 · Depends on: T-14.02, T-14.03

### API

- [x] **T-14.06**: Let Admin add, rename and deactivate allowance types. A deactivated type stays on old contracts and cannot be picked on a new one.
  - Rule: BRD v14.4.4, v14.4.7 · Depends on: T-14.01
- [x] **T-14.07**: Let HR create a contract, with a proposed number such as `012/2027/HĐLĐ`. One sequence serves all types and restarts at 001 each year; a number already used is refused.
  - Rule: BRD v14.5.8 · Depends on: T-14.02, T-14.06
- [x] **T-14.08**: Check the legal limits when a contract is saved. A definite term too long, a third definite term, a second probation or a probation too long is refused; an exception with a reason lifts only the definite-term limits.
  - Rule: BRD v14.5.8 · Depends on: T-14.07
- [x] **T-14.09**: Close the current contract when a new one starts before it ends. It then ends on the day before; deleting the new one gives it back its old end date.
  - Rule: BRD v14.5.8 · Depends on: T-14.07
- [x] **T-14.10**: Accept the first contract of an existing employee with the official contract start date and the number of earlier definite-term contracts. That number counts towards the legal limit.
  - Rule: BRD v14.5.8 · Depends on: T-14.08
- [x] **T-14.11**: Accept, return and delete the signed copy of a contract or appendix. While a signed copy is there, editing and deleting the contract or appendix is refused.
  - Rule: BRD v14.5.8, NFR-12, NFR-13 · Depends on: T-14.07, T-14.12
- [x] **T-14.12**: Let HR create, edit and delete appendices with changed terms and the date they apply from. A change to the dates of the contract is refused.
  - Rule: BRD v14.5.8 · Depends on: T-14.03, T-14.07
- [x] **T-14.13**: Take the contract type and official contract start date from the contracts, signed or not. The profile, its change request and the employee form no longer accept them.
  - Rule: BRD v14.4.4, v14.5.8 · Depends on: T-14.04, T-14.09, T-14.10
- [x] **T-14.14**: Use the contracts when annual leave is calculated and requested. An employee without a contract is refused annual leave; a new official contract start date recalculates the current year.
  - Rule: BRD v14.5.4 · Depends on: T-14.13
- [x] **T-14.15**: End the contract in effect on the last working day when HR marks an employee as resigned. The daily clean-up deletes contracts and signed copies with the employee's data after 5 years.
  - Rule: BRD v14.5.6, NFR-20 · Depends on: T-14.11
- [x] **T-14.16**: Check whose contract is read or changed. HR changes those of Employees, a Manager also those of HR users; an employee reads only their own.
  - Rule: BRD v14.3, v14.4.7 · Depends on: T-14.11, T-14.12
- [x] **T-14.17**: Accept contract changes in the profile change request of an HR user or a Manager. Contracts change only when a Manager approves; the same checks as a direct change apply.
  - Rule: BRD v14.3 · Depends on: T-14.05, T-14.16
- [x] **T-14.18**: Remove the document types for contracts and appendices from the profile documents, on the upload screen too. Files of these types already there are deleted; HR uploads signed copies to the contract.
  - Rule: BRD v14.4.1 · Depends on: T-14.11
- [x] **T-14.19**: Record every change to contracts, appendices, signed copies and allowance types in the audit log. A changed salary or allowance is named without its amounts.
  - Rule: BRD v14.5.6, NFR-18 · Depends on: T-14.06, T-14.11, T-14.12

### Web

- [x] **T-14.21**: Build the "Loại phụ cấp" page for Admin. Admin adds, renames and deactivates types; HR and Managers view them with the other company settings.
  - Rule: BRD v14.4.4, v14.4.7 · Depends on: T-14.06
- [x] **T-14.22**: Build the menu "Hợp đồng" for HR and Managers. It lists the contracts of all employees, with search and filters, and opens the page of a contract with its appendices.
  - Rule: BRD v14.4.4 · Depends on: T-14.16
- [x] **T-14.23**: Build the contract form on the pages to add and to open a contract, and the appendix form. A new contract starts with a list of employees and their latest contract. The contract form shows the job group for probation, the exception for definite term, and the extra fields for an existing employee.
  - Rule: BRD v14.5.8 · Depends on: T-14.22, T-14.08, T-14.10, T-14.12
- [x] **T-14.24**: Add upload, download and delete of the signed copy. A signed contract or appendix shows "Đã ký" and has no edit or delete button.
  - Rule: BRD v14.5.8 · Depends on: T-14.22, T-14.11
- [x] **T-14.25**: Remove contract type and official contract start date from the employee form and the change request form. The profile shows both read-only, or "Chưa có hợp đồng".
  - Rule: BRD v14.4.4, v14.5.8 · Depends on: T-14.13
- [x] **T-14.26**: List an employee's contracts on the profile and under "Hồ sơ của tôi", each a link to its page, without a button to add or change. Employees see salary, allowances and appendices of their own and download the signed copies.
  - Rule: BRD v14.4.4, v14.4.7 · Depends on: T-14.16, T-14.24
- [x] **T-14.28**: Send the contract changes HR users and Managers make to their own contracts as a request, and show it under "Duyệt yêu cầu". The approver sees each proposed value and can download the signed copy.
  - Rule: BRD v14.3 · Depends on: T-14.17, T-14.23, T-14.24

### Infra

None.

### Docs

- [x] **T-14.29**: Add the Contracts module to the HLD, and salary and allowances to the encrypted data in NFR-11. A reader then finds where contracts are kept and which amounts are protected.
  - Rule: BRD v14.4.4, v14.5.6 · Depends on: T-14.01 to T-14.28

## Acceptance criteria

### AC-14.01

- **Definition**: HR can create a contract with its type, dates, salary and allowances, and the system proposes its number.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An has no contract, when HR user Lan adds a probation contract from 2027-01-04 to 2027-03-04 as "Nhân viên kinh doanh", with salary 12,000,000 and "Ăn trưa" 730,000, then it is listed with those values; the first contract of 2027 gets the number `001/2027/HĐLĐ`.
  - Given contract number `012/2027/HĐLĐ` exists, when Lan types the same number on another contract, then she sees "Số hợp đồng đã tồn tại." and nothing is saved.

### AC-14.02

- **Definition**: Admin can add, rename and deactivate allowance types, and HR picks allowances only from the active ones.
- **Rule**: BRD v14.4.4, v14.5.8
- **Example**:
  - Given Admin added "Ăn trưa" under "Loại phụ cấp", when HR user Lan opens the contract form, then she can pick "Ăn trưa".
  - Given An's contract has "Xăng xe", when Admin deactivates "Xăng xe", then An's contract still shows it and a new contract does not offer it.

### AC-14.03

- **Definition**: The system refuses a definite-term contract longer than 36 months or a third one, unless HR marks a legal exception with its reason.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An's probation has ended, when Lan saves a definite-term contract from 2027-03-05 to 2030-03-04, then it is saved.
  - Given the same, when the end date is 2030-03-05, then she sees "Hợp đồng xác định thời hạn tối đa 36 tháng." and nothing is saved.
  - Given Bình has had two definite-term contracts, when Lan saves a third, then she sees "Chỉ được ký tối đa 2 hợp đồng xác định thời hạn." and nothing is saved.
  - Given the same, when Lan marks the exception "Người lao động cao tuổi", then the third contract is saved.

### AC-14.04

- **Definition**: The system refuses a second probation contract, and a probation longer than the limit of the job group HR picked.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An has no contract, when Lan picks the 60-day job group and the dates 2027-01-04 to 2027-03-04, then the contract is saved.
  - Given the same, when the end date is 2027-03-05, then she sees "Thời gian thử việc tối đa 60 ngày." and nothing is saved.
  - Given An has had a probation contract, when Lan adds another, then she sees "Nhân viên đã có hợp đồng thử việc." and nothing is saved.
  - Given Chi has no contract, when Lan picks the 6-day job group from Monday 2027-01-04, then an end date of 2027-01-11 is saved and 2027-01-12 is refused.

### AC-14.05

- **Definition**: A new contract that starts before the current one ends closes the current one on the day before.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An's probation runs to 2027-04-30, when Lan adds a definite-term contract from 2027-04-15, then the probation ends on 2027-04-14.
  - Given An's probation runs to 2027-04-30, when Lan adds a definite-term contract from 2027-05-01, then the probation still ends on 2027-04-30.

### AC-14.06

- **Definition**: HR can edit or delete a contract or appendix only while it has no signed copy.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An's contract has no signed copy, when Lan changes its salary to 13,000,000, then the contract shows 13,000,000.
  - Given Lan uploaded the signed copy, when she looks at the contract, then it shows "Đã ký" and has no edit or delete button.
  - Given Lan uploaded a wrong signed copy, when she deletes it, then the edit and delete buttons are back.

### AC-14.07

- **Definition**: HR can add an appendix with changed terms and the date they apply from, but cannot change the dates of the contract with it.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An's contract has salary 15,000,000, when Lan adds an appendix with 17,000,000 from 2027-07-01, then the salary in effect is 15,000,000 on 2027-06-30 and 17,000,000 on 2027-07-01.
  - Given the appendix form is open, when Lan looks at its fields, then there is no field for the contract's start or end date.

### AC-14.08

- **Definition**: The profile takes the contract type and the official contract start date from the contracts, and nobody can edit them there.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given An had probation to 2027-03-04, when Lan adds a definite-term contract from 2027-03-05 without a signed copy, then on 2027-03-05 the profile shows "Xác định thời hạn" and official start 2027-03-05.
  - Given Lan edits An's profile, or HR user Mai opens "Yêu cầu thay đổi", when they look at the form, then neither field is there.

### AC-14.09

- **Definition**: An employee without a contract can check in and request other leave, but cannot request annual leave.
- **Rule**: BRD v14.5.4, v14.5.8
- **Example**:
  - Given Chi is a new employee without a contract, when she checks in, then the time is saved.
  - Given the same, when she requests annual leave, then she sees "Bạn chưa có hợp đồng nên chưa dùng được phép năm." and no request is listed.

### AC-14.10

- **Definition**: For an existing employee, HR enters only the contract in effect, the official contract start date and the number of earlier definite-term contracts.
- **Rule**: BRD v14.5.8
- **Example**:
  - Given Dũng's profile has official start 2023-06-01 and no contract is entered, when Lan opens the contract form, then the official contract start date is filled in as 2023-06-01.
  - Given Lan saved Dũng's definite-term contract with 1 earlier one, when she adds another definite-term contract, then it is refused with "Chỉ được ký tối đa 2 hợp đồng xác định thời hạn."
  - Given no contract is entered for Dũng, when anyone opens his profile, then it keeps its contract type and official contract start date.

### AC-14.11

- **Definition**: When an employee is marked as resigned, the contract in effect ends on the last working day.
- **Rule**: BRD v14.5.6
- **Example**:
  - Given An has an indefinite-term contract, when Lan marks him as resigned with last working day 2027-08-31, then the contract ends on 2027-08-31.

### AC-14.12

- **Definition**: Every employee can view their own contracts and download the signed copies, but cannot change them or see those of others.
- **Rule**: BRD v14.4.4, v14.4.7
- **Example**:
  - Given An has a signed contract, when he opens it from "Hồ sơ của tôi", then he sees its salary, allowances and appendices, and the signed copy downloads.
  - Given the same, when he looks at the contract, then there is no button to add, edit, delete or upload.
  - Given HR user Lan uploads a document on An's profile, when she opens the list of document types, then it has no labour contract and no contract appendix.

### AC-14.13

- **Definition**: HR can change the contracts of Employees only; a Manager also those of HR users. A change to one's own is a request that a Manager approves.
- **Rule**: BRD v14.3, v14.4.7
- **Example**:
  - Given An is an Employee and Mai an HR user, when HR user Lan opens their contracts, then she can add one for An and only view those of Mai.
  - Given Manager Hùng opens Mai's contracts, when he adds one, then it is saved.
  - Given Lan opens her own contracts, when she sends a new contract with "Gửi yêu cầu", then her contracts stay the same until Manager Hùng approves it.
  - Given Hùng sent a contract for himself, when he approves it under "Duyệt yêu cầu", then it is on his profile.

### AC-14.14

- **Definition**: The audit log records every change to contracts, appendices and signed copies, without salary or allowance amounts.
- **Rule**: BRD v14.5.6, NFR-18
- **Example**:
  - Given Lan changed An's salary from 12,000,000 to 13,000,000, when Admin opens "Nhật ký", then the entry says that the salary changed and shows neither amount.
  - Given Lan deleted a wrong signed copy, when Admin opens "Nhật ký", then the entry shows Lan, the contract and the time.

### AC-14.15

- **Definition**: HR and Managers find the contracts of all employees in one list, which shows no salary or allowances.
- **Rule**: BRD v14.4.4
- **Example**:
  - Given An and Bình each have a contract, when Lan opens "Hợp đồng", then she sees both with employee, number, type, dates and status.
  - Given the same, when she searches for "binh" or a contract number, then only the contracts that match are listed.
  - Given An's profile, when Lan clicks his contract there, then the page of that contract opens.

### AC-14.16

- **Definition**: HR picks the employee of a new contract from a list that shows who needs one first.
- **Rule**: BRD v14.3, v14.5.8
- **Example**:
  - Given An has no contract and Bình's probation ends on 2027-02-28, when Lan opens "Thêm hợp đồng", then An is listed first, then Bình with that date.
  - Given the same, when Lan picks Bình, then the form shows his contracts and the start date 2027-03-01.
  - Given Mai is an HR user, when Lan opens the list, then Mai is not on it.

## Decisions

- Contracts are a module of their own, not part of Employees.
- Contracts have a menu and a page of their own; the profile only lists and links them. Reason: HR works on contracts across employees, not one profile at a time.
- The contract type and the official contract start date come from the contracts and are no longer edited on the profile. Reason: one source, so the profile cannot differ from the contract.
- HR picks the job group of a probation contract on the contract, not Admin per position.
- The shortest probation is 6 working days of the company calendar, not 6 days in a row. Reason: the Labour Code, Art. 25, counts working days.
- A contract is locked by its signed copy, not from the start. Reason: the record must match the signed paper.
- A new contract closes the one in effect by itself. Reason: no separate step for HR.
- For an existing employee HR enters only the contract in effect, plus the official contract start date and the number of earlier definite-term contracts. Reason: without them annual leave and the definite-term limit would be wrong.
- Allowances are picked from a list of types. Reason: payroll needs to know the type of each one.
- A contract counts from its start date, with or without its signed copy. Reason: a late upload must not affect the employee.
- All contract types share one number sequence that restarts at 001 each year; the pattern is fixed.
- The document types for contracts and appendices are removed from the profile, with their files. Reason: signed copies belong to the contract, and nothing is in production yet.
- A contract holds the job title, and an appendix can change it, the salary and the allowances; any other change is written as text. None of them changes the profile. Reason: the Labour Code, Art. 21, requires the job on a contract.
- HR does not enter the workplace. Every contract keeps a temporary address, until the company address is a company setting. Reason: everyone works at the same place.
- The job group of a probation contract only checks its length and is not stored. Reason: the dates already show the result.
- A new contract must start after the start date of the current one; otherwise it is refused.
- Deleting a new contract gives the one before it back its old end date.
- There are no reminders before a contract ends, on the home page or elsewhere; T-14.20 and T-14.27 are removed.
- Requests for own contracts are built in this phase. Reason: contract management and contract files already are the agreed split.

## Verification

Staging, 2026-12-24.

| AC | Status | Result |
| --- | :---: | --- |
| AC-14.01 | ✅ | Saved with the proposed number; a number already used was refused. |
| AC-14.02 | ✅ | Added, renamed and deactivated; the deactivated type stayed on a contract and was not offered on a new one. |
| AC-14.03 | ✅ | Exactly 36 months saved, one day more refused; a third contract refused, then saved with an exception. |
| AC-14.04 | ✅ | 60 days and 6 working days saved, one day more refused; a second probation refused. |
| AC-14.05 | ✅ | The probation ended the day before the new contract. |
| AC-14.06 | ✅ | Locked after the signed copy was uploaded, unlocked after it was deleted. |
| AC-14.07 | ✅ | The appendix of today is in effect; its form has no contract dates. |
| AC-14.08 | ✅ | The profile shows both from the contract; no form has them. |
| AC-14.09 | ✅ | Checked in and requested wedding leave; annual leave was refused with the reason. |
| AC-14.10 | ✅ | The official start was filled in; one earlier contract counted towards the limit. |
| AC-14.11 | ✅ | The contract ended on the last working day. |
| AC-14.12 | ✅ | The employee saw and downloaded their own; that of another employee was not found. |
| AC-14.13 | ✅ | A Manager added one for an HR user; requests of HR and of a Manager applied only after approval. |
| AC-14.14 | ✅ | The entries show the salary change without amounts, and the deleted signed copy. |
| AC-14.15 | ✅ | Search by name without accents and by number; no amounts in the list. |
| AC-14.16 | ✅ | People without a contract first, no HR users, the start date suggested. |
