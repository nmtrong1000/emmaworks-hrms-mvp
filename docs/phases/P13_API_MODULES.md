---
phase: 13
status: done
---

# Phase 13: API modules

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Every API URL starts with the name of its module, so the team finds and adds routes by one rule. Users see one change: a new shift is no longer given to employees by itself.

## Scope

**In:** A Me module with every `/me` route; every other route moved to the module that owns its data; a module prefix on every URL; departments, positions and shifts moved from the Employees module to the Administration module; the error codes of departments, positions and shifts renamed after the Administration module; the department, position and shift screens moved to the Administration feature of the web app; the web app's calls to the new URLs; a new shift no longer given to the employees who have none; the API design rules, project structure and HLD.

**Out:** New functions, other changes to business rules, roles or the database, changes to what a screen shows, its address in the browser, keeping the old URLs next to the new ones.

## Tasks

- [x] **T-13.01** `api` Add a test that compares every route with the list below: URL, method, module and roles
  - Rule: — · Depends on: —
- [x] **T-13.02** `api` Move departments, positions and shifts with their error codes to the Administration module, keep shift assignments in the Employees module, and stop giving a new shift to employees who have none
  - Rule: BRD v5.4.4 · Depends on: T-13.01
- [x] **T-13.03** `api` Give the Administration module its prefix
  - Rule: — · Depends on: T-13.02
- [x] **T-13.04** `api` Give the profile change requests the prefix of the Employees module
  - Rule: — · Depends on: T-13.02
- [x] **T-13.05** `api` Give the Leave module its prefix and new leave balance URLs
  - Rule: — · Depends on: T-13.01
- [x] **T-13.06** `api` Give the Attendance and Reports modules their prefix, new attendance day and timesheet URLs
  - Rule: — · Depends on: T-13.01
- [x] **T-13.07** `api` Build the Me module with every `/me` route
  - Rule: — · Depends on: T-13.04, T-13.05, T-13.06
- [x] **T-13.08** `web` Call the new URLs and show the messages of the renamed error codes
  - Rule: — · Depends on: T-13.03, T-13.07
- [x] **T-13.09** `web` Move the department, position and shift screens to the Administration feature
  - Rule: BRD v5.4.4 · Depends on: T-13.08
- [x] **T-13.10** `docs` Update the API design and naming rules, the project structure and the HLD, and record the staging verification
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-13.01 | — | The API has exactly the 95 routes of the list below, each in its module. | The leave types are at `/leave/types`, in the Leave module. A route that is not in the list fails the check. |
| AC-13.02 | — | An old URL that changed no longer answers. | HR calls `/leave-types`: not found. |
| AC-13.03 | BRD v5.4.5 | Every route allows and refuses the same roles as before. | An employee still cannot list every leave request; HR still can. |
| AC-13.04 | — | Every screen of Admin, HR and Employee works as before, at the same address in the browser. | Admin deletes a department that still has employees: the same message as before. |
| AC-13.05 | BRD v5.5.1 | Creating a shift gives it to nobody. | An has no shift. Admin adds "Ca tối" (14:00–22:00): An still has none, until HR assigns one on the profile. |

### API routes before and after

The 95 routes of the API. 53 change their URL or method, 42 keep them. 38 move to another module. Ticked at TESTING when the route works at its new place and the old URL no longer answers.

| Done | Module before | Before | Module after | After |
| :---: | --- | --- | --- | --- |
| ☐ | common/auth | `GET /me` | me | same |
| ☐ | attendance | `GET /me/attendance-months/:month` | me | same |
| ☐ | attendance | `POST /me/attendance/check-in` | me | same |
| ☐ | attendance | `POST /me/attendance/check-out` | me | same |
| ☐ | attendance | `GET /me/attendance/today` | me | same |
| ☐ | attendance | `GET /me/correction-requests` | me | same |
| ☐ | attendance | `POST /me/correction-requests` | me | same |
| ☐ | attendance | `POST /me/correction-requests/:id/cancel` | me | same |
| ☐ | employees | `GET /me/documents` | me | same |
| ☐ | employees | `GET /me/documents/:documentId/download-url` | me | same |
| ☐ | leave | `GET /me/leave-balance` | me | same |
| ☐ | leave | `POST /me/leave-day-count` | me | same |
| ☐ | leave | `GET /me/leave-requests` | me | same |
| ☐ | leave | `POST /me/leave-requests` | me | same |
| ☐ | leave | `POST /me/leave-requests/:id/attach` | me | same |
| ☐ | leave | `POST /me/leave-requests/:id/attachment-uploads` | me | same |
| ☐ | leave | `GET /me/leave-requests/:id/attachment/download-url` | me | same |
| ☐ | leave | `POST /me/leave-requests/:id/cancel` | me | same |
| ☐ | attendance | `GET /me/overtime-requests` | me | same |
| ☐ | attendance | `POST /me/overtime-requests` | me | same |
| ☐ | attendance | `POST /me/overtime-requests/:id/cancel` | me | same |
| ☐ | employees | `GET /me/profile` | me | same |
| ☐ | employees | `GET /me/profile-change-requests` | me | same |
| ☐ | employees | `POST /me/profile-change-requests` | me | same |
| ☐ | employees | `POST /me/profile-change-requests/:id/cancel` | me | same |
| ☐ | attendance | `GET /me/timesheets/:month` | me | same |
| ☐ | employees | `GET /employees` | same | same |
| ☐ | employees | `POST /employees` | same | same |
| ☐ | employees | `GET /employees/:id` | same | same |
| ☐ | employees | `PATCH /employees/:id` | same | same |
| ☐ | employees | `DELETE /employees/:id` | same | same |
| ☐ | employees | `POST /employees/:id/account` | same | same |
| ☐ | employees | `POST /employees/:id/document-uploads` | same | same |
| ☐ | employees | `GET /employees/:id/documents` | same | same |
| ☐ | employees | `POST /employees/:id/documents` | same | same |
| ☐ | employees | `DELETE /employees/:id/documents/:documentId` | same | same |
| ☐ | employees | `GET /employees/:id/documents/:documentId/download-url` | same | same |
| ☐ | employees | `POST /employees/:id/resign` | same | same |
| ☐ | employees | `GET /employees/:id/shift-assignments` | same | same |
| ☐ | employees | `POST /employees/:id/shift-assignments` | same | same |
| ☐ | employees | `DELETE /employees/:id/shift-assignments/:assignmentId` | same | same |
| ☐ | employees | `GET /profile-change-requests` | same | `GET /employees/profile-change-requests` |
| ☐ | employees | `POST /profile-change-requests/:id/approve` | same | `POST /employees/profile-change-requests/:id/approve` |
| ☐ | employees | `POST /profile-change-requests/:id/reject` | same | `POST /employees/profile-change-requests/:id/reject` |
| ☐ | attendance | `GET /correction-requests` | same | `GET /attendance/correction-requests` |
| ☐ | attendance | `POST /correction-requests/:id/approve` | same | `POST /attendance/correction-requests/:id/approve` |
| ☐ | attendance | `POST /correction-requests/:id/reject` | same | `POST /attendance/correction-requests/:id/reject` |
| ☐ | attendance | `GET /attendance-days` | same | `GET /attendance/days` |
| ☐ | attendance | `PUT /employees/:employeeId/attendance-days/:date` | same | `PATCH /attendance/days/:employeeId/:date` |
| ☐ | attendance | `GET /overtime-requests` | same | `GET /attendance/overtime-requests` |
| ☐ | attendance | `POST /overtime-requests/:id/approve` | same | `POST /attendance/overtime-requests/:id/approve` |
| ☐ | attendance | `POST /overtime-requests/:id/reject` | same | `POST /attendance/overtime-requests/:id/reject` |
| ☐ | attendance | `GET /timesheet-months/:month` | same | `GET /attendance/timesheet-months/:month` |
| ☐ | attendance | `GET /timesheets` | same | `GET /attendance/timesheets` |
| ☐ | attendance | `GET /employees/:employeeId/timesheets/:month` | same | `GET /attendance/timesheets/:employeeId/:month` |
| ☐ | leave | `GET /employees/:employeeId/leave-balances/:year` | same | `GET /leave/balances/:employeeId/:year` |
| ☐ | leave | `PATCH /employees/:employeeId/leave-balances/:year` | same | `PATCH /leave/balances/:employeeId/:year` |
| ☐ | leave | `GET /leave-calendar-months/:month` | same | `GET /leave/calendar-months/:month` |
| ☐ | leave | `GET /leave-days` | same | `GET /leave/days` |
| ☐ | leave | `GET /leave-requests` | same | `GET /leave/requests` |
| ☐ | leave | `POST /leave-requests/:id/approve` | same | `POST /leave/requests/:id/approve` |
| ☐ | leave | `GET /leave-requests/:id/attachment/download-url` | same | `GET /leave/requests/:id/attachment/download-url` |
| ☐ | leave | `POST /leave-requests/:id/cancel` | same | `POST /leave/requests/:id/cancel` |
| ☐ | leave | `POST /leave-requests/:id/reject` | same | `POST /leave/requests/:id/reject` |
| ☐ | leave | `GET /leave-types` | same | `GET /leave/types` |
| ☐ | leave | `POST /leave-types` | same | `POST /leave/types` |
| ☐ | leave | `PATCH /leave-types/:id` | same | `PATCH /leave/types/:id` |
| ☐ | leave | `POST /leave-types/:id/activate` | same | `POST /leave/types/:id/activate` |
| ☐ | leave | `POST /leave-types/:id/deactivate` | same | `POST /leave/types/:id/deactivate` |
| ☐ | administration | `GET /audit-log` | same | `GET /administration/audit-log` |
| ☐ | administration | `GET /calendar-months/:month` | same | `GET /administration/calendar-months/:month` |
| ☐ | employees | `GET /departments` | administration | `GET /administration/departments` |
| ☐ | employees | `POST /departments` | administration | `POST /administration/departments` |
| ☐ | employees | `PATCH /departments/:id` | administration | `PATCH /administration/departments/:id` |
| ☐ | employees | `DELETE /departments/:id` | administration | `DELETE /administration/departments/:id` |
| ☐ | employees | `GET /positions` | administration | `GET /administration/positions` |
| ☐ | employees | `POST /positions` | administration | `POST /administration/positions` |
| ☐ | employees | `PATCH /positions/:id` | administration | `PATCH /administration/positions/:id` |
| ☐ | employees | `DELETE /positions/:id` | administration | `DELETE /administration/positions/:id` |
| ☐ | employees | `GET /shifts` | administration | `GET /administration/shifts` |
| ☐ | employees | `POST /shifts` | administration | `POST /administration/shifts` |
| ☐ | employees | `PATCH /shifts/:id` | administration | `PATCH /administration/shifts/:id` |
| ☐ | employees | `DELETE /shifts/:id` | administration | `DELETE /administration/shifts/:id` |
| ☐ | administration | `GET /user-accounts` | same | `GET /administration/user-accounts` |
| ☐ | administration | `POST /user-accounts` | same | `POST /administration/user-accounts` |
| ☐ | administration | `PATCH /user-accounts/:id` | same | `PATCH /administration/user-accounts/:id` |
| ☐ | administration | `POST /user-accounts/:id/activate` | same | `POST /administration/user-accounts/:id/activate` |
| ☐ | administration | `POST /user-accounts/:id/deactivate` | same | `POST /administration/user-accounts/:id/deactivate` |
| ☐ | administration | `POST /user-accounts/:id/resend-invitation` | same | `POST /administration/user-accounts/:id/resend-invitation` |
| ☐ | administration | `GET /working-calendar-entries` | same | `GET /administration/working-calendar-entries` |
| ☐ | administration | `POST /working-calendar-entries` | same | `POST /administration/working-calendar-entries` |
| ☐ | administration | `PATCH /working-calendar-entries/:id` | same | `PATCH /administration/working-calendar-entries/:id` |
| ☐ | administration | `DELETE /working-calendar-entries/:id` | same | `DELETE /administration/working-calendar-entries/:id` |
| ☐ | reports | `POST /timesheet-months/:month/export` | same | `POST /reports/timesheet-months/:month/export` |
| ☐ | common/health | `GET /health` | same | same |

## Decisions

- Every misplaced route moves, not only the `/me` routes. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-20)
- The Me module holds routes only and calls the services of the modules that own the rules. Reason: HR uses the same rules, so moving them would copy them. (Plan approval, 2026-12-20)
- Every URL starts with the name of its module: `/leave/requests`, `/attendance/timesheets`, `/administration/departments`. A `/me` route keeps `/me` as its prefix. Reason: the URL shows which module a route belongs to. (Decided by the user before PLANNING, 2026-12-20)
- The four routes under `/employees` that read or change leave balances, attendance days and timesheets stay in the Leave and Attendance modules and take their prefix, instead of moving to the Employees module. Reason: the Employees module would otherwise depend on modules that depend on it. (Decided by the user before PLANNING, 2026-12-20)
- The code of departments, positions and shifts moves to the Administration module; giving a shift to an employee stays in the Employees module. Reason: the BRD lists them under Administration. (Decided by the user before PLANNING, 2026-12-20)
- The route list under Acceptance criteria is the evidence for accepting this phase. Reason: the user's choice. (Decided by the user before PLANNING, 2026-12-20)
- `POST /employees/:id/account` stays in the Employees module. Reason: it starts from an employee profile, and the Employees module already calls the Administration module. (Decided by the user before PLANNING, 2026-12-20)
- The route that corrects an attendance day becomes `PATCH`. Reason: the API design does not use `PUT`. (Decided by the user before PLANNING, 2026-12-20)
- The timesheet export stays in the Reports module. Reason: that module makes the file. (Decided by the user before PLANNING, 2026-12-20)
- The error codes of departments, positions and shifts are renamed from `EMPLOYEES_` to `ADMINISTRATION_`: `DEPARTMENT_IN_USE`, `POSITION_IN_USE`, `SHIFT_IN_USE`, `SHIFT_ENDS_BEFORE_START`. Reason: a code starts with its module. This is a one-time exception to the rule that a released code is never renamed. (Plan approval, 2026-12-20)
- The department, position and shift screens of the web app move to the Administration feature too. Reason: the web app and the API have the same modules. (Plan approval, 2026-12-20)
- The old URLs stop at the deploy, so the API and the web app are deployed together; a page open since before the deploy fails until it is reloaded. Reason: only this web app calls the API. (Plan approval, 2026-12-20)
- The existing API tests change only their URLs, methods and the four error codes. Reason: a changed expected result would mean changed behaviour; the agent then stops and asks. (Plan approval, 2026-12-20)
- Creating a shift no longer gives it to the employees who have none. Reason: that was only for the employees who existed before phase 5; HR now picks a shift for every new employee. It replaces that decision of phase 5. (DESIGN, 2026-12-20)
- The next phase splits every API module into a write side and a read side: `<thing>.service.ts` writes only its own module's tables and calls other modules through their services; `<thing>.queries.ts` only reads and may join the tables of other modules. Reason: the list routes join other modules' tables to sort and page in the database, which the rule "DON'T query another module's data directly" does not allow. (HUMAN REVIEW round 1, 2026-12-21)

## Deviations

- The rule "DON'T query another module's data directly" is not met by 9 routes: `GET`, `PATCH` and `DELETE` of `/administration/departments`, `/administration/positions` and `/administration/shifts` count the employees through the Employees module's tables. They did not break it before, when these routes were in the Employees module. Calling the Employees module instead would make the two modules depend on each other. The next phase fixes it. Accepted by the user at HUMAN REVIEW round 1.

## Verification

- Local checks: lint, formatting, type checks and the api and web builds pass; `openapi.json` and `schema.d.ts` are up to date.
- API tests: 830/830. API unit tests: 277/277. Web unit tests: 241/241. End-to-end tests: 283 passed, 11 skipped (made for the other screen size). CI passed.
- AC-13.01 to AC-13.03: covered by `apps/api/test/api-routes.api-spec.ts` and `apps/api/test/roles.api-spec.ts`. AC-13.04: covered by the end-to-end tests. AC-13.05: covered by `apps/api/test/shifts.api-spec.ts`.
- Staging, 2026-12-21, `refactor/api-modules` at `02bfb97` (PR #29):

| Check | Result |
| --- | --- |
| AC-13.01–AC-13.05 smoke checks | Pass: deployed and checked on staging by the user, who confirmed that everything works. |
