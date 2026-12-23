---
phase: 13
status: done
---

# Phase 13: API modules

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the API URLs follow no rule, and some routes are in a module that does not own their data, so routes are hard to find. This phase starts every URL with the name of its module and moves each route to the right one. For users, a new shift is no longer given to employees by itself.

## In Scope

- Me module with every `/me` route
- Every other route in the module that owns its data
- Module name at the start of every URL
- Departments, positions and shifts in the Administration module
- Error codes of departments, positions and shifts renamed
- Web app moved to the new URLs
- New shift no longer given to employees without one
- API design rules, project structure and HLD

## Out of Scope

- New functions
- Other changes to business rules, roles or the database
- Changes to screens or their address in the browser
- Old URLs next to the new ones

## Tasks

### Database

None.

### API

- [x] **T-13.01**: Add a test that compares every route of the API with the list in [api-routes.ts](../../apps/api/test/support/api-routes.ts): URL, method, module and roles. A missing or extra route fails it.
  - Rule: — · Depends on: —
- [x] **T-13.02**: Move departments, positions and shifts, with their error codes, to the Administration module. Creating a shift no longer gives it to the employees who have none.
  - Rule: BRD v5.4.4 · Depends on: T-13.01
- [x] **T-13.03**: Start every URL of the Administration module with `/administration`. The old URLs stop working.
  - Rule: — · Depends on: T-13.02
- [x] **T-13.04**: Start the URLs of the profile change requests with `/employees`. The old URLs stop working.
  - Rule: — · Depends on: T-13.02
- [x] **T-13.05**: Start every URL of the Leave module with `/leave`, the leave balances included. The old URLs stop working.
  - Rule: — · Depends on: T-13.01
- [x] **T-13.06**: Start the URLs of the Attendance and Reports modules with `/attendance` and `/reports`, attendance days and timesheets included. The old URLs stop working.
  - Rule: — · Depends on: T-13.01
- [x] **T-13.07**: Build the Me module with every `/me` route. It only calls the modules that own the rules; the URLs stay the same.
  - Rule: — · Depends on: T-13.04, T-13.05, T-13.06

### Web

- [x] **T-13.08**: Call the new URLs, and show the same messages as before for the renamed error codes.
  - Rule: — · Depends on: T-13.03, T-13.07
- [x] **T-13.09**: Move the department, position and shift screens to the Administration feature of the code. Their address and content stay the same.
  - Rule: BRD v5.4.4 · Depends on: T-13.08

### Infra

None.

### Docs

- [x] **T-13.10**: Write the URL rule into the API design and naming documents, update the project structure and the HLD, and record the staging results under Verification.
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

### AC-13.01

- **Definition**: The API has exactly the routes listed in [api-routes.ts](../../apps/api/test/support/api-routes.ts), each in its module.
- **Rule**: —
- **Example**:
  - Given the API runs, when the route test runs, then every route is in the list with its module, and the leave types are at `/leave/types`.
  - Given a developer adds a route that is not in the list, when the test runs, then it fails.

### AC-13.02

- **Definition**: An old URL that changed no longer answers.
- **Rule**: —
- **Example**:
  - Given an HR user is logged in, when `/leave-types` is called with their token, then the answer is "not found"; `/leave/types` answers with the leave types.

### AC-13.03

- **Definition**: Every route allows and refuses the same roles as before.
- **Rule**: BRD v5.4.5
- **Example**:
  - Given An is an Employee, when he calls the list of all leave requests, then it is refused.
  - Given Mai is an HR user, when she calls it, then she gets the list.

### AC-13.04

- **Definition**: Every screen of Admin, HR and Employee works as before, at the same address in the browser.
- **Rule**: —
- **Example**:
  - Given "Kỹ thuật" still has employees, when Admin deletes it under "Phòng ban", then Admin sees "Không xoá được: vẫn còn nhân viên thuộc phòng ban này."
  - Given a user saved the address of "Nghỉ phép" before the change, when they open it, then the page opens.

### AC-13.05

- **Definition**: Creating a shift gives it to nobody.
- **Rule**: BRD v5.5.1
- **Example**:
  - Given An has no shift, when Admin adds "Ca tối" 14:00–22:00 under "Ca làm việc", then An still has none on his profile.
  - Given the same shift, when HR gives it to An with "Đổi ca", then his profile shows it.

## Decisions

- Every misplaced route moves, not only the `/me` routes.
- The Me module holds routes only and calls the services of the modules that own the rules. Reason: HR uses the same rules, so moving them would copy them.
- Every URL starts with the name of its module: `/leave/requests`, `/attendance/timesheets`, `/administration/departments`. A `/me` route keeps `/me` as its prefix. Reason: the URL shows which module a route belongs to.
- The four routes under `/employees` that read or change leave balances, attendance days and timesheets stay in the Leave and Attendance modules and take their prefix, instead of moving to the Employees module. Reason: the Employees module would otherwise depend on modules that depend on it.
- The code of departments, positions and shifts moves to the Administration module; giving a shift to an employee stays in the Employees module. Reason: the BRD lists them under Administration.
- The route list in [api-routes.ts](../../apps/api/test/support/api-routes.ts), with the old URL of each route that changed, is the evidence for accepting this phase.
- `POST /employees/:id/account` stays in the Employees module. Reason: it starts from an employee profile, and the Employees module already calls the Administration module.
- The route that corrects an attendance day becomes `PATCH`. Reason: the API design does not use `PUT`.
- The timesheet export stays in the Reports module. Reason: that module makes the file.
- The error codes of departments, positions and shifts are renamed from `EMPLOYEES_` to `ADMINISTRATION_`: `DEPARTMENT_IN_USE`, `POSITION_IN_USE`, `SHIFT_IN_USE`, `SHIFT_ENDS_BEFORE_START`. Reason: a code starts with its module. This is a one-time exception to the rule that a released code is never renamed.
- The department, position and shift screens of the web app move to the Administration feature too. Reason: the web app and the API have the same modules.
- The old URLs stop at the deploy, so the API and the web app are deployed together; a page open since before the deploy fails until it is reloaded. Reason: only this web app calls the API.
- The existing API tests change only their URLs, methods and the four error codes. Reason: a changed expected result would mean changed behaviour; the agent then stops and asks.
- Creating a shift no longer gives it to the employees who have none. Reason: that was only for the employees who existed before shifts did; HR now picks a shift for every new employee.
- Later, every API module is split into a write side and a read side: `<thing>.service.ts` writes only its own module's tables and calls other modules through their services; `<thing>.queries.ts` only reads and may join the tables of other modules. Reason: the list routes join other modules' tables to sort and page in the database, which the rule "DON'T query another module's data directly" does not allow.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-13.01 | ✅ | The route test passes: every route is in its module. |
| AC-13.02 | ✅ | The old URLs answer "not found". |
| AC-13.03 | ✅ | Each role is allowed and refused as before. |
| AC-13.04 | ✅ | Every screen works at its old address, with the same messages. |
| AC-13.05 | ✅ | A new shift is given to nobody until HR assigns it. |
