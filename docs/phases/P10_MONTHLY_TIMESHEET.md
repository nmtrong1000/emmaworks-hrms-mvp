---
phase: 10
status: done
---

# Phase 10: Monthly timesheet

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR sees each employee's monthly timesheet and exports it to Excel for the accountant. Employees see their own.

## Scope

**In:** Monthly timesheet per employee (working days, days worked, late arrivals, absences, incomplete days, leave days by type, overtime by group), working days of the month next to those of the employee, provisional numbers for the current month, a flag on days with both full-day leave and a check-in, employee view of their own timesheet, the days behind an employee's totals for HR, monthly Excel export with a summary sheet and a daily sheet, public holidays of the month, no export while counted days have pending requests or a missing check-out, no late arrival in the daily attendance list on approved morning leave.

**Out:** Locking a month, go-live import (phase 11).

## Tasks

- [x] **T-10.01** `api` Count an employee's month: working days, days worked, late arrivals, absences, incomplete days and public holidays, with half-day leave
  - Rule: BRD v5.4.2, v4.5.1, v4.5.2 · Depends on: —
- [x] **T-10.02** `api` Add the approved leave days of the month by leave type
  - Rule: BRD v5.4.2, v4.5.4, v4.5.7 · Depends on: T-10.01
- [x] **T-10.03** `api` Add the counted overtime of the month by group
  - Rule: BRD v5.4.2, v4.5.3 · Depends on: T-10.01
- [x] **T-10.04** `api` Add the HR route for the timesheets of a month, the days of one employee and the route for the employee's own
  - Rule: BRD v5.4.5, NFR-03 · Depends on: T-10.02, T-10.03
- [x] **T-10.05** `api` Add the monthly Excel export for HR with a summary sheet and a daily sheet, refused while counted days have pending requests or a missing check-out
  - Rule: BRD v5.4.2, v4.4.5, v4.5.7 · Depends on: T-10.04
- [x] **T-10.06** `web` Build the monthly timesheet page for HR with the days of an employee and the Excel export
  - Rule: BRD v5.4.2, v4.4.5 · Depends on: T-10.04, T-10.05
- [x] **T-10.07** `web` Show employees their own monthly timesheet
  - Rule: BRD v5.4.5 · Depends on: T-10.04
- [x] **T-10.09** `api` Stop marking a day with approved morning leave as late in the daily attendance list and the employee's own days
  - Rule: BRD v5.5.2, v4.5.4 · Depends on: —
- [x] **T-10.08** `docs` Document the staging checks and record the deployed verification
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-10.01 | BRD v5.4.2, v4.5.1, v4.5.2 | HR sees for each employee of a month the working days, days worked, late arrivals, absences and incomplete days. | March 2027 has 23 working days. An worked 20 (2 of them late), was on annual leave 1, absent 1 and did not check out 1: 23 / 20 / 2 late / 1 absent / 1 incomplete. |
| AC-10.02 | BRD v5.5.2, v4.5.4 | With an approved half-day leave, only the other half counts as worked or absent. | An is on leave on the morning of 2027-03-10 and works the afternoon: 0.5 day of leave, 0.5 day worked. |
| AC-10.03 | BRD v5.5.4, v4.5.7 | Approved leave days are shown by leave type, as paid or unpaid; rest days and public holidays inside a request do not count. | Bình is on annual leave from Friday 2027-03-12 to Monday 2027-03-15: 2 days of annual leave, paid. |
| AC-10.04 | BRD v5.5.3 | Counted overtime is shown in three groups: weekday, rest day and public holiday. | An's approved overtime 17:00–19:00 on Wednesday 2027-03-10, checked out at 18:00: 1 hour weekday. 6 hours 50 minutes in the month shows as 6.83. |
| AC-10.05 | BRD v5.4.5 | Employees and HR users see their own monthly timesheet; an employee never sees that of another. | An opens March 2027 and sees only their own totals. |
| AC-10.06 | BRD v5.4.2, v4.5.7 | HR exports a month to one Excel file in Vietnamese: a summary sheet with one row per employee and the same numbers as the screen, and a daily sheet with one row per employee and one column per day that is not empty for everyone, each cell with the status and the check-in and check-out times. | HR uses the English interface and exports March 2027: 45 employees give 45 rows in the summary, with Vietnamese column names; the daily sheet shows An as `V` on 2027-03-09 and `X (07:55-17:20)` on 2027-03-10. |
| AC-10.07 | BRD v5.5.1, v4.5.2 | The timesheet follows later corrections, decisions on requests and changes to the working calendar. | HR corrects An's incomplete day 2027-03-11: days worked goes from 20 to 21, incomplete from 1 to 0. |
| AC-10.08 | BRD v5.4.1, v4.5.1 | The timesheet shows the working days of the month next to those of the employee, from their start date to their last working day. | Lan starts on 2027-03-15: 23 working days in March 2027, 13 of them hers, and no absence before 2027-03-15. |
| AC-10.09 | BRD v5.2, v4.5.2 | The current month counts up to yesterday and is marked provisional, on the page and in the file. | On 2027-03-17 HR opens March 2027: days up to 2027-03-16 count, and both say the numbers are provisional. |
| AC-10.10 | BRD v5.5.2, v4.5.4 | A day with approved full-day leave and a check-in counts as leave and is flagged for HR. | Bình is on annual leave on 2027-03-10 but checks in 08:00–17:00: 1 day of leave, 0 worked, flagged. HR cancels the leave: 1 day worked. |
| AC-10.11 | BRD v5.5.2, v4.5.3 | Work on a rest day or public holiday counts as overtime only, not as a day worked. | An works on Saturday 2027-03-13 from 08:00 to 12:00 with approved overtime: 0 days worked, 4 hours of rest day overtime. |
| AC-10.12 | BRD v5.4.2, v4.5.7 | HR cannot export a month while a counted day has a pending correction, overtime or leave request, or no check-out. | March 2027 has 1 overtime request pending and An did not check out on 2027-03-11: the export is refused until HR settles both. On 2027-03-17 a pending leave request for 2027-03-25 does not block it. |
| AC-10.13 | BRD v5.5.2, v4.5.4 | A day with approved morning leave is not a late arrival, in the timesheet and in the daily attendance list. | An's shift starts at 08:00. An is on leave on the morning of 2027-03-10 and checks in at 13:30: 0.5 day of leave, 0.5 day worked, not late. |
| AC-10.14 | BRD v5.5.1 | The timesheet shows the public holidays on Monday to Friday in the employee's working period. | September 2027 has a public holiday on Thursday 2027-09-02: An has 1 public holiday, and it is not in the working days. |
| AC-10.15 | BRD v5.4.2, v4.4.5 | HR opens an employee in the timesheet and sees each day behind the totals. | An has 1 absence and 1 incomplete day in March 2027: HR opens An and sees 2027-03-09 absent and 2027-03-11 without a check-out. |

## Decisions

- The timesheet shows two numbers of working days: those of the whole month, and those of the employee from their start date to their last working day. Reason: the user's choice; the accountant needs both to pay part of a month. (ASK QUESTIONS round 1)
- HR can see and export the current month; it counts up to yesterday, and the page and the file say the numbers are provisional. Reason: the user's choice; today is not over yet. (ASK QUESTIONS round 1)
- The overtime total of each group is shown in hours with two decimals: 6 hours 50 minutes is 6.83. Reason: the user's choice; almost no minute is lost. (ASK QUESTIONS round 1)
- A day with approved full-day leave and a check-in counts as leave, not as worked, and the timesheet flags it. HR cancels the leave if the employee really worked. Reason: the user's choice; the timesheet and the leave balance stay the same. (ASK QUESTIONS round 1)
- Work on a rest day or public holiday counts only as overtime, never as a day worked. Reason: the user's choice; days worked never exceed working days, and the day is not paid twice. (ASK QUESTIONS round 2)
- HR cannot export a month while a counted day has a pending correction, overtime or leave request; a request for a later day does not block a provisional export. Reason: the user's choice. (ASK QUESTIONS rounds 2 and 4)
- HR cannot export a month while a counted day has no check-out. Reason: the user's choice. (ASK QUESTIONS round 4)
- A day with approved morning leave is never a late arrival, in the timesheet and in the daily attendance list; this replaces the phase 7 decision. Reason: the user's choice; the employee had leave for the morning. (ASK QUESTIONS rounds 3 and 4)
- A month is not locked after the export: HR can still correct it and export it again. Reason: the user's choice. (ASK QUESTIONS round 3)
- The timesheet has a column of public holidays, added in BRD v5. Reason: the user's choice; they are paid but are not working days. (ASK QUESTIONS round 4)
- HR opens an employee in the timesheet to see each day of the month: check-in, check-out, leave and absence. Reason: the user's choice; HR finds the days to correct before the export. (ASK QUESTIONS round 5)
- The Excel file has two sheets: a summary with one row per employee, and the days, with one row per employee and one column per day. BRD v5 adds the second sheet. Reason: the user's choice. (ASK QUESTIONS round 5)
- The timesheet shows the number of late arrivals, not the minutes. Reason: the user's choice. (ASK QUESTIONS round 5)
- The Excel file is always in Vietnamese. Reason: the user's choice; it goes to an accountant in Vietnam. (ASK QUESTIONS round 5)

## Deviations

- No automated test opens the exported file; the user checks it by hand. Reason: the user's choice at HUMAN REVIEW. Unit tests check the rows of both sheets before they are written.
- The "under construction" page is removed. Reason: "Bảng công tháng" was the last menu item without a screen.
- The list of HR shows 7 columns instead of the 11 totals: days worked next to the working days, and one total of overtime; public holidays are left out. Reason: the user found 11 columns too many at HUMAN REVIEW. The page of one employee and the Excel file keep all 11.
- The days of one employee leave out weekends without a check-in or overtime. Reason: the user's choice at HUMAN REVIEW; a normal weekend says nothing.
- A new time input replaces the browser's own time field in the correction, request and shift dialogs, and a wrong order of two times shows under the first of them. Reason: the user's choice at HUMAN REVIEW; the browser's field shows AM and PM when the computer does.
- The totals of an employee on the screens do not split leave by type; the Excel file does. Reason: the user's choice at HUMAN REVIEW; each day of the employee page already names its leave type.
- A day with both leave and a check-in shows as an icon in the list, and in a card of the employee page that opens to the days; each day links to its leave request in the approvals, filtered to that employee and day. Reason: the user's choice at HUMAN REVIEW; HR cancels the leave from there.
- The daily sheet leaves out the days that are empty for everyone, such as normal weekends, and explains an empty cell in the legend. The day columns are centred, and the cells of both sheets have an indent and taller rows. Reason: the user's choice after opening the file exported on staging.

## Verification

- Local checks: lint, formatting, type checks and the api and web builds pass.
- API tests: 605/605. API unit tests: 258/258. Web unit tests: 213/213. Infra tests: 62/62. End-to-end tests: 250 passed, 8 skipped (made for the other screen size).
- AC-10.01 to AC-10.15: covered by `apps/api/test/timesheets.api-spec.ts`, `apps/api/test/timesheet-export.api-spec.ts` and `apps/web/e2e/timesheets.e2e.ts`.
- The new screens were checked with screenshots at 1280 and 360 px wide.
- Staging, 2026-12-19, `feat/monthly-timesheet` at `ef85c5b` (PR #27):

| Check | Result |
| --- | --- |
| `cdk diff` before the last deploy | Pass: new API and web code only; no resource with data is replaced or deleted. |
| Excel export to S3 and its download | Pass: the user exported 2026-10 and opened the file. |
| AC-10.01–AC-10.15 smoke checks | Pass: deployed and checked on staging by the user, who confirmed that every function of the phase works. |
