---
phase: 10
status: done
---

# Phase 10: Monthly timesheet

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today HR counts days worked, leave and overtime by hand for the accountant. This phase counts them for each employee and month, and lets HR check the days and export the month to Excel. Employees see their own numbers.

## In Scope

- Monthly timesheet per employee
- Leave days by type, overtime by group
- Working days of the month and of the employee
- Provisional numbers for the current month
- Days behind an employee's totals, for HR
- Flag on days with both leave and a check-in
- Own timesheet for employees
- Monthly Excel export with two sheets
- No export while the month has open items
- No late arrival on approved morning leave

## Out of Scope

- Locking a month
- Go-live import

## Tasks

### Database

None.

### API

- [x] **T-10.01**: Count the month of an employee: working days, public holidays, days worked, late arrivals, absences and incomplete days. Half-day leave leaves half a day to work.
  - Rule: BRD v5.4.2, v4.5.1, v4.5.2 · Depends on: —
- [x] **T-10.02**: Add the approved leave days of the month by leave type. Weekends and public holidays inside a request do not count.
  - Rule: BRD v5.4.2, v4.5.4, v4.5.7 · Depends on: T-10.01
- [x] **T-10.03**: Add the counted overtime of the month in three groups: weekday, rest day and public holiday.
  - Rule: BRD v5.4.2, v4.5.3 · Depends on: T-10.01
- [x] **T-10.04**: Return the timesheets of a month and the days of one employee to HR, and their own timesheet to every employee. An employee cannot read that of another.
  - Rule: BRD v5.4.5, NFR-03 · Depends on: T-10.02, T-10.03
- [x] **T-10.05**: Let HR export a month to Excel with a summary sheet and a daily sheet. It is refused while a counted day has a pending request or no check-out.
  - Rule: BRD v5.4.2, v4.4.5, v4.5.7 · Depends on: T-10.04
- [x] **T-10.06**: Stop marking a day with approved morning leave as late in the daily attendance list and in the employee's own days.
  - Rule: BRD v5.5.2, v4.5.4 · Depends on: —

### Web

- [x] **T-10.07**: Build the "Bảng công tháng" page for HR. It lists the totals of each employee, opens the days of one, shows what blocks the export and has "Xuất Excel".
  - Rule: BRD v5.4.2, v4.4.5 · Depends on: T-10.04, T-10.05
- [x] **T-10.08**: Show employees their own monthly totals on the "Chấm công" page, above the days of the month.
  - Rule: BRD v5.4.5 · Depends on: T-10.04

### Infra

None.

### Docs

- [x] **T-10.09**: Write the staging checks of the phase, one for each acceptance criterion, and record their results under Verification.
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

### AC-10.01

- **Definition**: HR sees for each employee of a month the working days, days worked, late arrivals, absences and incomplete days.
- **Rule**: BRD v5.4.2, v4.5.1, v4.5.2
- **Example**:
  - Given March 2027 has 23 working days and An worked 20 (2 late), had 1 day of leave, was absent 1 and did not check out 1, when HR opens it under "Bảng công tháng", then An shows 20 / 23, "Đi muộn" 2, "Vắng" 1 and "Thiếu giờ ra" 1.

### AC-10.02

- **Definition**: With an approved half-day leave, only the other half counts as worked or absent.
- **Rule**: BRD v5.5.2, v4.5.4
- **Example**:
  - Given An has approved leave on the morning of 2027-03-10, when he works the afternoon, then the day counts as 0.5 leave and 0.5 worked.
  - Given the same leave, when he does not come in the afternoon, then the day counts as 0.5 leave and 0.5 absent.

### AC-10.03

- **Definition**: Approved leave days are shown by leave type, as paid or unpaid; rest days and public holidays inside a request do not count.
- **Rule**: BRD v5.5.4, v4.5.7
- **Example**:
  - Given Bình has approved annual leave from Friday 2027-03-12 to Monday 2027-03-15, when HR opens March 2027, then he has 2 days under "Nghỉ có lương", and the Excel file shows 2 days of annual leave.

### AC-10.04

- **Definition**: Counted overtime is shown in three groups: weekday, rest day and public holiday.
- **Rule**: BRD v5.5.3
- **Example**:
  - Given An has approved overtime 17:00–19:00 on Wednesday 2027-03-10 and checked out at 18:00, when HR opens An in March 2027, then "Tăng ca ngày thường (giờ)" is 1.
  - Given An has 6 hours 50 minutes of weekday overtime in the month, when HR opens An, then the total shows 6.83.

### AC-10.05

- **Definition**: Employees and HR users see their own monthly timesheet; an employee never sees that of another.
- **Rule**: BRD v5.4.5
- **Example**:
  - Given An is an Employee, when he opens March 2027 under "Chấm công", then he sees his own totals.
  - Given the same, when he looks at his menu, then there is no "Bảng công tháng"; its address opens the home page.

### AC-10.06

- **Definition**: HR exports a month to one Excel file in Vietnamese: a summary with one row per employee, and a sheet with each employee's status and times by day.
- **Rule**: BRD v5.4.2, v4.5.7
- **Example**:
  - Given 45 employees worked in March 2027 and HR uses English, when HR clicks the export button, then the summary has 45 rows with the numbers of the screen and Vietnamese column names.
  - Given An was absent on 2027-03-09 and worked 07:55–17:20 on 2027-03-10, when HR opens the daily sheet, then his cells are `V` and `X (07:55-17:20)`.
  - Given nobody worked on Sunday 2027-03-14, when HR opens the daily sheet, then that day has no column.

### AC-10.07

- **Definition**: The timesheet follows later corrections, decisions on requests and changes to the working calendar.
- **Rule**: BRD v5.5.1, v4.5.2
- **Example**:
  - Given An has 20 days worked and 1 incomplete day, 2027-03-11, when HR corrects that day, then he has 21 days worked and 0 incomplete.

### AC-10.08

- **Definition**: The timesheet shows the working days of the month next to those of the employee, from their start date to their last working day.
- **Rule**: BRD v5.4.1, v4.5.1
- **Example**:
  - Given Lan starts on 2027-03-15, when HR opens March 2027, then it has 23 working days, 13 of them hers, and she has no absence before 2027-03-15.

### AC-10.09

- **Definition**: The current month counts up to yesterday and is marked provisional, on the page and in the file.
- **Rule**: BRD v5.2, v4.5.2
- **Example**:
  - Given today is 2027-03-17, when HR opens March 2027, then the page shows "Tạm tính đến hết 2027-03-16" and today is not counted.
  - Given the same day, when HR exports the month, then the file also says the numbers are provisional.

### AC-10.10

- **Definition**: A day with approved full-day leave and a check-in counts as leave and is flagged for HR.
- **Rule**: BRD v5.5.2, v4.5.4
- **Example**:
  - Given Bình has approved leave on 2027-03-10 and checked in 08:00–17:00, when HR opens the month, then the day counts as 1 leave and 0 worked, with the flag "Chấm công khi nghỉ phép".
  - Given the same day, when HR cancels the leave, then it counts as 1 day worked and the flag is gone.

### AC-10.11

- **Definition**: Work on a rest day or public holiday counts as overtime only, not as a day worked.
- **Rule**: BRD v5.5.2, v4.5.3
- **Example**:
  - Given An has approved overtime 08:00–12:00 on Saturday 2027-03-13 and worked it, when HR opens An, then the day adds 4 hours to "Tăng ca ngày nghỉ (giờ)" and 0 days worked.

### AC-10.12

- **Definition**: HR cannot export a month while a counted day has a pending correction, overtime or leave request, or no check-out.
- **Rule**: BRD v5.4.2, v4.5.7
- **Example**:
  - Given March 2027 has 1 pending overtime request and An did not check out on 2027-03-11, when HR opens it, then "Còn 2 việc cần xử lý trước khi xuất Excel" shows and "Xuất Excel" is disabled.
  - Given both are settled, when HR clicks "Xuất Excel", then the file downloads.
  - Given today is 2027-03-17 and only a leave request for 2027-03-25 is pending, when HR clicks "Xuất Excel", then the file downloads.

### AC-10.13

- **Definition**: A day with approved morning leave is not a late arrival, in the timesheet and in the daily attendance list.
- **Rule**: BRD v5.5.2, v4.5.4
- **Example**:
  - Given An has an 08:00 shift and approved leave on the morning of 2027-03-10, when he checks in at 13:30, then "Chấm công nhân viên" does not show "Đi muộn", and the timesheet counts 0.5 leave and 0.5 worked.

### AC-10.14

- **Definition**: The timesheet shows the public holidays on Monday to Friday in the employee's working period.
- **Rule**: BRD v5.5.1
- **Example**:
  - Given Thursday 2027-09-02 is a public holiday, when HR opens An in September 2027, then "Ngày lễ" is 1 and that day is not in his working days.

### AC-10.15

- **Definition**: HR opens an employee in the timesheet and sees each day behind the totals.
- **Rule**: BRD v5.4.2, v4.4.5
- **Example**:
  - Given An was absent on 2027-03-09 and did not check out on 2027-03-11, when HR clicks An in March 2027, then the first day is "Vắng" and the second "Thiếu check-out".

## Decisions

- The timesheet shows two numbers of working days: those of the whole month, and those of the employee from their start date to their last working day. Reason: the accountant needs both to pay part of a month.
- HR can see and export the current month; it counts up to yesterday, and the page and the file say the numbers are provisional. Reason: today is not over yet.
- The overtime total of each group is shown in hours with two decimals: 6 hours 50 minutes is 6.83. Reason: almost no minute is lost.
- A day with approved full-day leave and a check-in counts as leave, not as worked, and the timesheet flags it. HR cancels the leave if the employee really worked. Reason: the timesheet and the leave balance stay the same.
- Work on a rest day or public holiday counts only as overtime, never as a day worked. Reason: days worked never exceed working days, and the day is not paid twice.
- HR cannot export a month while a counted day has a pending correction, overtime or leave request; a request for a later day does not block a provisional export.
- HR cannot export a month while a counted day has no check-out.
- A day with approved morning leave is never a late arrival, in the timesheet and in the daily attendance list. Reason: the employee had leave for the morning.
- A month is not locked after the export: HR can still correct it and export it again.
- The timesheet has a column of public holidays, added in BRD v5. Reason: they are paid but are not working days.
- HR opens an employee in the timesheet to see each day of the month: check-in, check-out, leave and absence. Reason: HR finds the days to correct before the export.
- The Excel file has two sheets: a summary with one row per employee, and the days, with one row per employee and one column per day. BRD v5 adds the second sheet.
- The timesheet shows the number of late arrivals, not the minutes.
- The Excel file is always in Vietnamese. Reason: it goes to an accountant in Vietnam.
- Nobody tests the exported file automatically; the user opens it by hand. Unit tests check the rows of both sheets before they are written.
- The list of HR shows 7 columns instead of the 11 totals; the page of one employee and the Excel file keep all 11. Reason: 11 columns are too many to read.
- The days of one employee leave out weekends without a check-in or overtime. Reason: a normal weekend says nothing.
- The correction, request and shift dialogs use our own time input instead of the browser's. Reason: the browser's shows AM and PM when the computer does.
- The totals on the screens do not split leave by type; the Excel file does. Reason: each day of the employee page already names its leave type.
- A day with both leave and a check-in links to its leave request in the approvals. Reason: HR cancels the leave from there.
- The daily sheet leaves out the days that are empty for everyone, such as normal weekends.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-10.01 | ✅ | The totals of An match his days. |
| AC-10.02 | ✅ | Half-day leave leaves half a day worked or absent. |
| AC-10.03 | ✅ | Only working days count, by leave type. |
| AC-10.04 | ✅ | Overtime is in the right group, with two decimals. |
| AC-10.05 | ✅ | Employees see only their own timesheet. |
| AC-10.06 | ✅ | The user exported a month and opened both sheets. |
| AC-10.07 | ✅ | A correction changes the totals at once. |
| AC-10.08 | ✅ | Both numbers of working days show; no absence before the start date. |
| AC-10.09 | ✅ | The page and the file say the numbers are provisional. |
| AC-10.10 | ✅ | The day counts as leave and is flagged; after the cancellation it counts as worked. |
| AC-10.11 | ✅ | Only overtime counts, no day worked. |
| AC-10.12 | ✅ | The export is blocked until both items are settled; a later request does not block it. |
| AC-10.13 | ✅ | The day is not late in either place. |
| AC-10.14 | ✅ | The holiday is counted apart from the working days. |
| AC-10.15 | ✅ | Each day shows its times and status. |
