---
phase: 5
status: done
---

# Phase 5: Daily attendance

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the system does not know who works when, or which days are holidays. This phase lets employees check in and out from the web, and lets HR see each day who was late, absent or did not check out. Every employee now needs a shift, because late arrival is counted from its start time.

## In Scope

- Public holidays and make-up working days
- Shifts
- Assignment of a shift from a date
- Check-in and check-out
- Own attendance by month
- Daily attendance list for HR
- Late, incomplete and absent days

## Out of Scope

- Attendance corrections
- Overtime
- Missing check-out reminder
- Approved leave in the daily list
- Monthly timesheet

## Tasks

### Database

- [x] **T-5.01**: Store public holidays and make-up working days, each with a name, a type, a start date and an end date.
  - Rule: BRD v1.5.1 · Depends on: —
- [x] **T-5.02**: Store shifts with their start and end times, and the shift of each employee from a date. Earlier shifts of the employee are kept.
  - Rule: BRD v1.4.1, v1.5.1 · Depends on: —
- [x] **T-5.03**: Store one attendance record per employee and day: first check-in, last check-out and the shift times of that day.
  - Rule: BRD v1.4.2, v1.5.2 · Depends on: T-5.02

### API

- [x] **T-5.04**: Run the API tests on their own database, and refuse to run them on any other. A test run no longer deletes the developer's local data.
  - Rule: — · Depends on: —
- [x] **T-5.05**: Let Admin add, change and delete public holidays and make-up working days. A make-up day must be a Saturday or Sunday, and two entries cannot cover the same date.
  - Rule: BRD v1.4.4, v1.4.5, v1.5.1 · Depends on: T-5.01
- [x] **T-5.06**: Decide whether a date is a working day: Monday to Friday, without public holidays, plus make-up working days.
  - Rule: BRD v1.5.1 · Depends on: T-5.05
- [x] **T-5.07**: Let HR add, change and delete shifts. A shift that ends before it starts is refused, and so is deleting a shift an employee has or had.
  - Rule: BRD v1.4.5, v1.5.1 · Depends on: T-5.02
- [x] **T-5.08**: Let HR give an employee a new shift from today or later; earlier days keep the old one. A new employee cannot be saved without a shift.
  - Rule: BRD v1.4.1, v1.5.1, NFR-18 · Depends on: T-5.07
- [x] **T-5.09**: Let the logged-in employee check in once and check out again and again on the current day. The server's clock counts, and a check-in after the shift start is late.
  - Rule: BRD v1.4.2, v1.4.5, v1.5.2 · Depends on: T-5.03, T-5.06, T-5.08
- [x] **T-5.10**: Return the logged-in employee's own attendance: today, and each day of a month with its status.
  - Rule: BRD v1.4.5, v1.5.2 · Depends on: T-5.09
- [x] **T-5.11**: Return the attendance of one date for all employees or one department to HR. Each employee is on time, late, incomplete or absent.
  - Rule: BRD v1.4.2, v1.4.5, v1.5.2 · Depends on: T-5.09

### Web

- [x] **T-5.12**: Build the "Lịch nghỉ lễ" screen for Admin. It lists the public holidays and make-up working days of a year; Admin adds, changes and deletes them there.
  - Rule: BRD v1.4.4 · Depends on: T-5.05
- [x] **T-5.13**: Build the "Ca làm việc" screen for HR. It lists the shifts with their times; HR adds, changes and deletes them there.
  - Rule: BRD v1.5.1 · Depends on: T-5.07
- [x] **T-5.14**: Add the shift to the employee profile for HR. HR sees the current, earlier and upcoming shifts and gives a new one with "Đổi ca".
  - Rule: BRD v1.4.1, v1.5.1 · Depends on: T-5.08
- [x] **T-5.15**: Build the "Chấm công" page with the buttons "Check-in" and "Check-out". Below them the employee sees each day of the month with its times and status.
  - Rule: BRD v1.4.2, v1.5.2 · Depends on: T-5.10
- [x] **T-5.16**: Build the "Chấm công nhân viên" page for HR. It lists every employee of one date with shift, times and status, and filters by department.
  - Rule: BRD v1.4.2, v1.5.2 · Depends on: T-5.11

### Infra

None.

### Docs

- [x] **T-5.17**: Measure how fast the API answers on staging after the deploy, and record it under Verification.
  - Rule: NFR-03 · Depends on: T-5.09

## Acceptance criteria

### AC-5.01

- **Definition**: Admin enters public holidays and make-up working days; a public holiday is not a working day, a make-up working day is.
- **Rule**: BRD v1.4.4, v1.5.1
- **Example**:
  - Given Admin added Tết from 2027-02-05 to 2027-02-11 under "Lịch nghỉ lễ", when An has no check-in on Monday 2027-02-08, then that day is not "Vắng".
  - Given Admin added Saturday 2027-01-30 as "Đi làm bù", when An has no check-in that day, then the day is "Vắng" from 2027-01-31.
  - Given Admin adds a "Đi làm bù" on Wednesday 2027-01-27, when Admin saves it, then Admin sees "Ngày làm bù phải là thứ Bảy hoặc Chủ nhật."

### AC-5.02

- **Definition**: HR creates shifts with a name, a start time and an end time; a shift cannot end before it starts.
- **Rule**: BRD v1.5.1
- **Example**:
  - Given no shift exists, when HR adds "Ca hành chính" from 08:00 to 17:00 under "Ca làm việc", then it is in the list.
  - Given HR is adding "Ca lỗi", when HR enters 18:00 to 08:00, then HR sees "Giờ ra phải sau giờ vào." and it is not saved.

### AC-5.03

- **Definition**: HR gives an employee one shift from a date; days before that date keep the old shift.
- **Rule**: BRD v1.4.1, v1.5.1
- **Example**:
  - Given An is on 08:00–17:00 and today is 2027-03-10, when HR gives him 09:00–18:00 from 2027-03-15 with "Đổi ca", then his check-in at 08:30 is late on 2027-03-12 and on time on 2027-03-15.
  - Given today is 2027-03-10, when HR picks 2027-03-09 as the start date, then HR sees "Chọn hôm nay hoặc ngày sau."

### AC-5.04

- **Definition**: Employees and HR users check in and out from the web; the first check-in and the last check-out of the day count.
- **Rule**: BRD v1.4.2, v1.5.2
- **Example**:
  - Given An clicked "Check-in" at 07:55 and "Check-out" at 17:05, when he clicks "Check-out lại" at 17:20, then "Chấm công" shows 07:55 and 17:20 for the day.
  - Given An checked in at 07:55, when he looks at "Chấm công" later that day, then there is no button to check in again.

### AC-5.05

- **Definition**: A check-in after the shift's start time is a late arrival, with no grace period.
- **Rule**: BRD v1.5.2
- **Example**:
  - Given An is on the shift 08:00–17:00, when he checks in at 08:00, then the day is not late.
  - Given the same shift, when he checks in at 08:01, then the day is "Đi muộn".

### AC-5.06

- **Definition**: A working day with a check-in and no check-out is incomplete once the day is over and is not counted as worked.
- **Rule**: BRD v1.5.2
- **Example**:
  - Given An checked in at 08:00 on 2027-03-10 and never checked out, when he opens "Chấm công" on 2027-03-11, then 2027-03-10 is "Thiếu check-out".
  - Given the same check-in, when he opens "Chấm công" at 15:00 on 2027-03-10, then the day is "Đang làm".

### AC-5.07

- **Definition**: A working day with no check-in is an absence; a weekend or public holiday with no check-in is not.
- **Rule**: BRD v1.5.2
- **Example**:
  - Given An has no check-in on Tuesday 2027-03-09, when he opens "Chấm công" on 2027-03-10, then 2027-03-09 is "Vắng".
  - Given An has no check-in on Saturday 2027-03-13 or on 2027-02-08 (Tết), when he opens those months, then neither day is "Vắng".

### AC-5.08

- **Definition**: HR sees the attendance of one date for all employees or one department, with each employee's shift, check-in, check-out and status.
- **Rule**: BRD v1.4.2, v1.4.5
- **Example**:
  - Given that on 2027-03-10 An worked 07:55–17:20, Bình 08:12–17:00 and Chi did not come, when HR opens that date for "Kỹ thuật" under "Chấm công nhân viên", then An is "Có mặt", Bình "Đi muộn" and Chi "Vắng".
  - Given Dũng belongs to "Kế toán", when HR filters by "Kỹ thuật", then Dũng is not listed.

### AC-5.09

- **Definition**: An employee sees their own check-in, check-out and status for each day of a month.
- **Rule**: BRD v1.4.5, v1.5.2
- **Example**:
  - Given An was absent on 2027-03-09 and worked 07:55–17:20 on 2027-03-10, when he opens March 2027 under "Chấm công", then the first day is "Vắng" and the second shows both times and "Có mặt".

### AC-5.10

- **Definition**: Check-in, check-out and the daily list answer quickly on staging.
- **Rule**: NFR-03
- **Example**:
  - Given staging has been used, when the user reads the response times of the API in CloudWatch, then 95% of the requests took at most 500 ms.

## Decisions

- A make-up working day is a full working day on the employee's own shift.
- Admin enters a public holiday as a name and a date range. Reason: Tết spans about 7 days.
- A shift is required: HR picks one when creating an employee; employees who exist before this phase get the first shift HR creates, from their start date; an employee with no shift cannot check in. Reason: late arrival needs a shift start time.
- HR assigns a new shift from today or a later date only; past days keep their shift. Reason: past days are changed by corrections.
- Changing the times of a shift in use does not change past days: each day keeps the shift times it had.
- An employee can check in on a weekend or public holiday; the day is recorded but is never late or absent. Reason: rest day and public holiday overtime needs the actual times.
- An employee can check out again; the last check-out counts. Reason: BRD v1.5.2.
- Today's list shows "not checked in" or "working"; a day becomes absent or incomplete from the next day. Reason: someone late is not absent at 08:30.
- Late arrival is compared to the minute: 08:00:59 is on time, 08:01 is late; times are shown as HH:mm.
- Admin can add, change or delete public holidays and make-up working days in the past too; the days they cover are counted again with the new calendar, and each change is in the audit log. Reason: a forgotten holiday should not leave everyone absent.
- Public holidays and make-up working days are one list of working calendar entries (`WorkingCalendarEntry`, table `working_calendar_entries`, route `/working-calendar-entries`). An entry has a name, a type (`DAY_OFF` or `WORKING_DAY`), a start date and an end date; a `WORKING_DAY` entry is one Saturday or Sunday; entries never overlap. A working day is Monday to Friday, minus `DAY_OFF` days, plus `WORKING_DAY` days. The Administration module keeps them and answers which days are working days. Reason: Admin enters a day off and the weekend day worked to make up for it as a pair, in one place.
- Shifts and each employee's shift from a date belong to the Employees module (tables `shifts` and `shift_assignments`, routes `/shifts` and `/employees/{id}/shift-assignments`); the Attendance module reads employees and their shifts from it. HLD C3 and `eslint.boundaries.mjs` gain the arrow Attendance → Employees. Reason: BRD v1.4.1 lists the shift in the employee profile, and a shift is required when HR creates an employee; the daily list needs the employees, and modules never read another module's tables.
- An employee has no shift column: the shift of a day is the assignment with the latest `effectiveFrom` on or before that day. Reason: BRD v1.5.1, a shift change applies from a date.
- An attendance record is one row per employee per day, with the first check-in, the last check-out and a copy of the day's shift start and end times. A day without a check-in has no row. Reason: the copy keeps past days unchanged when HR changes a shift's times.
- Day statuses (present, late, incomplete, absent, not checked in, working, rest day, day off) are worked out when read, never stored, and no job writes them. Reason: a change to the working calendar in the past counts again at once.
- Time comes from the server clock, in Asia/Ho_Chi_Minh; the browser's time is never used. Reason: BRD v1.2; an employee cannot change it.
- An employee is in the daily list from their start date to their last working day. Reason: BRD v1.4.1, BRD v1.5.6.
- The API tests get their own database (T-5.04). Reason: the API tests empty the database before each test and wiped the developer's local data.
- The API p95 is measured from CloudWatch on staging, without a load test (T-5.17). Reason: the load is small (NFR-01); 08:00 check-in is the first real peak.
- Check-in and check-out write no audit log entry. Reason: the attendance record keeps who and when, and about 200 entries a day would bury the HR changes.
- The daily attendance page fetches departments itself instead of through `DepartmentsStore`. Reason: a web feature may not import another feature, and moving the store to `core/` is a structure change.
- The own month table has no paginator. Reason: a month has at most 31 rows and the API returns it whole.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-5.01 | ✅ | Holidays are not working days; make-up working days are. |
| AC-5.02 | ✅ | A valid shift is saved; one that ends before it starts is refused. |
| AC-5.03 | ✅ | The new shift applies from its date; earlier days keep the old one. |
| AC-5.04 | ✅ | The first check-in and the last check-out are shown. |
| AC-5.05 | ✅ | 08:00 is on time, 08:01 is late. |
| AC-5.06 | ✅ | A day without check-out is incomplete from the next day. |
| AC-5.07 | ✅ | A working day without check-in is absent; weekends and holidays are not. |
| AC-5.08 | ✅ | HR sees shift, times and status of each employee, by date and department. |
| AC-5.09 | ✅ | The employee sees each day of the month with its times and status. |
| AC-5.10 | ✅ | 95% of 45 requests in one hour took at most 217 ms (median 45 ms), without cold starts. |
