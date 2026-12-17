---
phase: 5
status: done
---

# Phase 5: Daily attendance

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Employees check in and out from the web; HR sees each day who was late, absent or did not check out.

## Scope

**In:** Public holidays and make-up working days, shifts and their assignment from a date, check-in and check-out, daily attendance list with late, incomplete and absent days.

**Out:** Corrections, overtime, missing check-out reminder (phase 6), approved leave in the daily list (phase 7), monthly timesheet (phase 10).

## Tasks

- [x] **T-5.01** `api` Run the API tests on their own database, and refuse to run them on any other
  - Rule: — · Depends on: —
- [x] **T-5.02** `api` Add the working calendar entries (public holidays and make-up working days) and their Admin routes
  - Rule: BRD v1.4.4, BRD v1.4.5, BRD v1.5.1 · Depends on: —
- [x] **T-5.03** `api` Add the working calendar: whether a date is a working day
  - Rule: BRD v1.5.1 · Depends on: T-5.02
- [x] **T-5.04** `api` Add shifts and their HR routes
  - Rule: BRD v1.4.5, BRD v1.5.1 · Depends on: —
- [x] **T-5.05** `api` Assign a shift to an employee from a date, keeping earlier days on the old shift; require a shift when HR creates an employee
  - Rule: BRD v1.4.1, BRD v1.5.1, NFR-18 · Depends on: T-5.04
- [x] **T-5.06** `api` Add check-in and check-out for the logged-in employee, with late arrival
  - Rule: BRD v1.4.2, BRD v1.4.5, BRD v1.5.2 · Depends on: T-5.03, T-5.05
- [x] **T-5.07** `api` Add the own attendance route: today and the days of a month
  - Rule: BRD v1.4.5, BRD v1.5.2 · Depends on: T-5.06
- [x] **T-5.08** `api` Add the daily attendance list for HR with on time, late, incomplete and absent days
  - Rule: BRD v1.4.2, BRD v1.4.5, BRD v1.5.2 · Depends on: T-5.06
- [x] **T-5.09** `web` Build the "Lịch nghỉ lễ" screen in "Cài đặt" for Admin: public holidays and make-up working days in one list
  - Rule: BRD v1.4.4 · Depends on: T-5.02
- [x] **T-5.10** `web` Build the "Ca làm việc" screen for HR
  - Rule: BRD v1.5.1 · Depends on: T-5.04
- [x] **T-5.11** `web` Add the shift and its history to the employee profile for HR
  - Rule: BRD v1.4.1, BRD v1.5.1 · Depends on: T-5.05
- [x] **T-5.12** `web` Build the "Chấm công" page: check in, check out, the days of the month
  - Rule: BRD v1.4.2, BRD v1.5.2 · Depends on: T-5.07
- [x] **T-5.13** `web` Build the "Chấm công nhân viên" page for HR: the daily list by date and department
  - Rule: BRD v1.4.2, BRD v1.5.2 · Depends on: T-5.08
- [x] **T-5.14** `docs` Measure the API p95 on staging from CloudWatch after deploy and record it under Verification
  - Rule: NFR-03 · Depends on: T-5.06

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-5.01 | BRD v1.4.4, BRD v1.5.1 | Admin enters public holidays and marks weekend dates as make-up working days; a public holiday is not a working day and a make-up working day is. | Admin enters Tết from 2027-02-05 to 2027-02-11 and marks Saturday 2027-01-30 as a make-up working day; 2027-02-08 (Monday) is not a working day, 2027-01-30 is. |
| AC-5.02 | BRD v1.5.1 | HR creates shifts with a name, start time and end time; a shift cannot end before it starts. | HR creates "Ca hành chính" 08:00–17:00; "Ca lỗi" 18:00–08:00 is refused. |
| AC-5.03 | BRD v1.4.1, BRD v1.5.1 | HR assigns one shift to an employee from a date; days before that date keep the old shift. | An is on 08:00–17:00; HR assigns 09:00–18:00 from 2027-03-15. On 2027-03-12 An is late after 08:00; on 2027-03-15 after 09:00. |
| AC-5.04 | BRD v1.4.2, BRD v1.5.2 | An employee or HR user checks in and checks out from the web; the first check-in and the last check-out of the day count. | An checks in at 07:55 and checks out at 17:05, then again at 17:20; the day shows 07:55–17:20. |
| AC-5.05 | BRD v1.5.2 | A check-in after the shift start time is a late arrival, with no grace period. | Shift 08:00–17:00: check-in at 08:00 is on time; at 08:01 it is late. |
| AC-5.06 | BRD v1.5.2 | A working day with a check-in and no check-out is incomplete once the day is over and is not counted as worked. | An checks in at 08:00 on 2027-03-10 and never checks out; on 2027-03-11 the day 2027-03-10 shows as incomplete. |
| AC-5.07 | BRD v1.5.2 | A working day with no check-in is an absence; a weekend or public holiday with no check-in is not. | An has no check-in on Tuesday 2027-03-09: absent. No check-in on Saturday 2027-03-13 or on 2027-02-08 (Tết): not absent. |
| AC-5.08 | BRD v1.4.2, BRD v1.4.5 | HR sees the daily list of one date for all employees, or one department, with each employee's shift, check-in, check-out and status. | HR opens 2027-03-10, department Kỹ thuật: An on time 07:55–17:20, Bình late 08:12–17:00, Chi absent. |
| AC-5.09 | BRD v1.4.5, BRD v1.5.2 | The employee sees their own check-in, check-out and status for each day of a month. | An opens March 2027 and sees 2027-03-09 absent and 2027-03-10 on time. |
| AC-5.10 | NFR-03 | Check-in, check-out and the daily list answer quickly on staging. | p95 of the API on staging over one day of use is at most 500 ms. |

## Decisions

- A make-up working day is a full working day on the employee's own shift. Reason: the user's choice. (Open question 1)
- Admin enters a public holiday as a name and a date range. Reason: the user's choice; Tết spans about 7 days. (Open question 2)
- A shift is required: HR picks one when creating an employee; employees who exist before this phase get the first shift HR creates, from their start date; an employee with no shift cannot check in. Reason: the user's choice; late arrival needs a shift start time. (Open question 3)
- HR assigns a new shift from today or a later date only; past days keep their shift. Reason: the user's choice; past days are changed by corrections (phase 6). (Open question 4)
- Changing the times of a shift in use does not change past days: each day keeps the shift times it had. Reason: the user's choice. (Open question 5)
- An employee can check in on a weekend or public holiday; the day is recorded but is never late or absent. Reason: the user's choice; rest day and public holiday overtime (phase 6) needs the actual times. (Open question 6)
- An employee can check out again; the last check-out counts. Reason: the user's choice; BRD v1.5.2. (Open question 7)
- Today's list shows "not checked in" or "working"; a day becomes absent or incomplete from the next day. Reason: the user's choice; someone late is not absent at 08:30. (Open question 8)
- Late arrival is compared to the minute: 08:00:59 is on time, 08:01 is late; times are shown as HH:mm. Reason: the user's choice. (Open question 9)
- Admin can add, change or delete public holidays and make-up working days in the past too; the days they cover are counted again with the new calendar, and each change is in the audit log. Reason: the user's choice; a forgotten holiday should not leave everyone absent. (Open question 10)
- Public holidays and make-up working days are one list of working calendar entries (`WorkingCalendarEntry`, table `working_calendar_entries`, route `/working-calendar-entries`). An entry has a name, a type (`DAY_OFF` or `WORKING_DAY`), a start date and an end date; a `WORKING_DAY` entry is one Saturday or Sunday; entries never overlap. A working day is Monday to Friday, minus `DAY_OFF` days, plus `WORKING_DAY` days. The Administration module keeps them and answers which days are working days. Reason: the user's choice; Admin enters a day off and the weekend day worked to make up for it as a pair, in one place. (DESIGN)
- Shifts and each employee's shift from a date belong to the Employees module (tables `shifts` and `shift_assignments`, routes `/shifts` and `/employees/{id}/shift-assignments`); the Attendance module reads employees and their shifts from it. HLD C3 and `eslint.boundaries.mjs` gain the arrow Attendance → Employees. Reason: BRD v1.4.1 lists the shift in the employee profile, and a shift is required when HR creates an employee; the daily list needs the employees, and modules never read another module's tables. (DESIGN)
- An employee has no shift column: the shift of a day is the assignment with the latest `effectiveFrom` on or before that day. Reason: BRD v1.5.1, a shift change applies from a date. (DESIGN)
- An attendance record is one row per employee per day, with the first check-in, the last check-out and a copy of the day's shift start and end times. A day without a check-in has no row. Reason: the copy keeps past days unchanged when HR changes a shift's times (Open question 5). (DESIGN)
- Day statuses (present, late, incomplete, absent, not checked in, working, rest day, day off) are worked out when read, never stored, and no job writes them. Reason: a change to the working calendar in the past counts again at once (Open question 10). (DESIGN)
- Time comes from the server clock, in Asia/Ho_Chi_Minh; the browser's time is never used. Reason: BRD v1.2; an employee cannot change it.
- An employee is in the daily list from their start date to their last working day. Reason: BRD v1.4.1, BRD v1.5.6.
- The API tests get their own database (T-5.01). Reason: the API tests empty the database before each test and wiped the local data during phase 4; deferred to this PLANNING.
- The API p95 is measured from CloudWatch on staging, without a load test (T-5.14). Reason: the load is small (NFR-01); deferred to this phase because 08:00 check-in is the first real peak.
- Check-in and check-out write no audit log entry. Reason: the user's choice at HUMAN REVIEW; the attendance record keeps who and when, and about 200 entries a day would bury the HR changes.
- The daily attendance page fetches departments itself instead of through `DepartmentsStore`. Reason: the user's choice at HUMAN REVIEW; a web feature may not import another feature, and moving the store to `core/` is a structure change.
- The own month table has no paginator. Reason: the user's choice at HUMAN REVIEW; a month has at most 31 rows and the API returns it whole.

## Deviations

None.

## Verification

Staging, 2026-12-10, `main` at `374cc50` (PR #15 included).

| Check | Result |
| --- | --- |
| AC-5.01–AC-5.10 smoke checks | Pass: deployed and checked on staging by the user; all acceptance criteria met. |
| API p95 (T-5.14, NFR-03) | Pass: 217 ms, target ≤ 500 ms. Median 45 ms, maximum 589 ms. |

The p95 was read by the user on 2026-12-17 from the logs of the API function in CloudWatch: 45 requests in one hour (01:52–02:52 UTC), without cold starts (NFR-02). It is the time in the function, without the share of API Gateway. The sample is small, because staging has few users.
