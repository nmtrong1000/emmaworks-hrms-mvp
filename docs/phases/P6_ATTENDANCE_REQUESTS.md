---
phase: 6
status: done
---

# Phase 6: Attendance requests

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today an employee who forgets to check in or out has no way to fix the day, and overtime is not recorded. This phase lets employees ask for corrections and register overtime, and lets HR approve them or correct a day directly. Employees who forget to check out also get a reminder by email.

## In Scope

- Attendance correction requests
- Overtime registration
- Approval and rejection by HR
- Direct correction by HR, with the original values kept
- Counted overtime by group
- Daily email reminder for a missing check-out

## Out of Scope

- Overtime hours in the monthly timesheet

## Tasks

### Database

- [x] **T-6.01**: Store correction requests with the date, the proposed times, the reason, the status and the decision. A date has at most one pending request per employee.
  - Rule: BRD v1.4.2 · Depends on: —
- [x] **T-6.02**: Store overtime requests with the date, the time range, the reason, the status and the decision.
  - Rule: BRD v1.4.2, v1.5.3 · Depends on: —
- [x] **T-6.03**: Store on each attendance day when its missing check-out reminder was sent, so nobody gets it twice.
  - Rule: BRD v1.5.2 · Depends on: —

### API

- [x] **T-6.04**: Let an employee send a correction request for today or an earlier day, list their own and cancel a pending one. Times in the future are refused.
  - Rule: BRD v1.4.2, v1.4.5 · Depends on: T-6.01
- [x] **T-6.05**: Let HR approve or reject correction requests, and correct a day directly with a note. Approval changes the day at once; rejection needs a reason.
  - Rule: BRD v1.4.2, v1.4.5, v1.5.2, NFR-18 · Depends on: T-6.04
- [x] **T-6.06**: Record each correction in the audit log with the original and the new times, who made it and the note.
  - Rule: BRD v1.5.2, NFR-18 · Depends on: T-6.05
- [x] **T-6.07**: Let an employee register overtime for any day and cancel it while pending, and let HR approve or reject it. A request that overlaps another one is refused.
  - Rule: BRD v1.4.2, v1.4.5, v1.5.3 · Depends on: T-6.02
- [x] **T-6.08**: Count approved overtime as the minutes that lie both in the request and between check-in and check-out. The result is grouped as weekday, rest day or public holiday.
  - Rule: BRD v1.5.3 · Depends on: T-6.07
- [x] **T-6.09**: Email each employee who checked in and did not check out, once a day, in their language. A failed email does not stop the others, and a retry sends no second one.
  - Rule: BRD v1.5.2, v1.5.5, NFR-23 · Depends on: T-6.03

### Web

- [x] **T-6.10**: Add "Đề nghị sửa công" and "Đăng ký tăng ca" to the "Chấm công" page. The employee follows both under "Yêu cầu của tôi" and cancels a pending one there.
  - Rule: BRD v1.4.2, v1.4.5 · Depends on: T-6.04, T-6.07
- [x] **T-6.11**: Add the tabs "Sửa công" and "Tăng ca" to "Duyệt yêu cầu", and the button "Sửa công" to the daily attendance list. HR decides requests and corrects days there.
  - Rule: BRD v1.4.2, v1.4.5 · Depends on: T-6.05, T-6.07

### Infra

- [x] **T-6.12**: Run the missing check-out reminder every day at 20:00 Vietnam time.
  - Rule: BRD v1.5.2 · Depends on: T-6.09

### Docs

- [x] **T-6.13**: Write the staging checks of the phase, one for each acceptance criterion, and record their results under Verification.
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

### AC-6.01

- **Definition**: An employee sends a correction request for a day with the proposed times and a reason, and sees its status.
- **Rule**: BRD v1.4.2, v1.4.5
- **Example**:
  - Given An did not check in on 2027-03-10, when he sends "Đề nghị sửa công" for that day with 08:00–17:00 and the reason "Quên chấm công", then it is "Chờ duyệt" under "Yêu cầu của tôi".
  - Given today is 2027-03-10, when An picks 2027-03-11, then he sees "Không chọn ngày trong tương lai."

### AC-6.02

- **Definition**: HR approves or rejects a correction request; approval changes the day and keeps its original times, who approved it and the note.
- **Rule**: BRD v1.4.2, v1.4.5, v1.5.2
- **Example**:
  - Given An asked for 08:00–17:00 on 2027-03-10, when HR clicks "Duyệt" under "Duyệt yêu cầu", then "Chấm công nhân viên" shows 08:00–17:00 and "Nhật ký" shows the times before.
  - Given the same request, when HR clicks "Từ chối" with a reason, then the day stays the same and An sees the reason.

### AC-6.03

- **Definition**: HR corrects a day directly with a note; the original times, who corrected it and the note stay in the audit log.
- **Rule**: BRD v1.4.2, v1.4.5, v1.5.2, NFR-18
- **Example**:
  - Given An checked in at 08:10, when HR clicks "Sửa công" for that day and saves 08:00 with the note "Máy chấm công lỗi", then the list shows 08:00 and "Nhật ký" shows 08:10, 08:00, the HR user and the note.

### AC-6.04

- **Definition**: An employee registers overtime with its date, time range and reason, and sees whether HR approved or rejected it.
- **Rule**: BRD v1.4.2, v1.4.5, v1.5.3
- **Example**:
  - Given today is 2027-03-10, when An sends "Đăng ký tăng ca" for 17:00–19:00 with a reason, then it is "Chờ duyệt" under "Yêu cầu của tôi".
  - Given that request, when HR approves it, then An sees "Đã duyệt".
  - Given that request, when An registers 18:00–20:00 for the same day, then he sees "Thời gian tăng ca bị trùng với một yêu cầu khác."

### AC-6.05

- **Definition**: Only the time that lies in approved overtime and between check-in and check-out counts, grouped as weekday, rest day or public holiday.
- **Rule**: BRD v1.4.2, v1.4.5, v1.5.3
- **Example**:
  - Given An has approved overtime 17:00–19:00 on Wednesday 2027-03-10, when he checks out at 18:00, then 60 minutes of weekday overtime count.
  - Given the same overtime, when he checks out at 17:00, then no overtime counts.

### AC-6.06

- **Definition**: HR decides correction and overtime requests of others; their own only when they are the only active HR user, marked as self-approved.
- **Rule**: BRD v1.4.5
- **Example**:
  - Given HR users Mai and Lan are active and Mai registered overtime, when Mai opens "Duyệt yêu cầu", then it shows "Chờ nhân sự khác duyệt" and she has no approve button.
  - Given Mai is the only active HR user, when she approves her own overtime, then it is "Đã duyệt" and "Nhật ký" marks it as self-approved.

### AC-6.07

- **Definition**: An employee who checked in and did not check out gets a reminder by email every day, in their language.
- **Rule**: BRD v1.5.2, v1.5.5, NFR-23
- **Example**:
  - Given An checked in today, did not check out and uses Vietnamese, when it is 20:00, then he gets one reminder in Vietnamese.
  - Given Bình checked in and out today, when it is 20:00, then he gets no email.

## Decisions

- Employees can cancel their pending attendance correction or overtime request until HR decides.
- HR must give a reason when rejecting an attendance correction or overtime request.
- Count overtime to the exact elapsed minute; round only in the monthly timesheet.
- Send the missing-check-out reminder once a day at 20:00 Asia/Ho_Chi_Minh. Reason: the BRD requires a daily reminder but does not set a time; 20:00 is after the workday.
- HR decides on correction and overtime requests in "Duyệt yêu cầu", one tab per kind of request next to profile changes. Staff send theirs from "Chấm công" and follow them under "Yêu cầu của tôi" on that page, as profile change requests are on "Hồ sơ của tôi"; there is no separate menu. Reason: the approved mockup has one "Duyệt yêu cầu" menu and no requests menu.
- Overtime may be registered for a later day; a correction only for today or an earlier day, with times not in the future. Reason: overtime is usually agreed beforehand.
- Correction requests are `CorrectionRequest` (`/correction-requests`, table `correction_requests`) next to `OvertimeRequest` (`/overtime-requests`); the two kinds stay separate because their rules differ. Reason: the shorter name reads like `/leave-requests`.
- HR corrects a day directly with `PUT /employees/{employeeId}/attendance-days/{date}`, which updates the day or creates it when there was no check-in. The day is keyed by its date, not a UUID as API_DESIGN says, because an employee has one attendance day per date.
- HR corrects their own day directly only as the only active HR user, and the audit log marks it self-approved. Reason: a direct correction must not get around BRD v1.3.
- The reminder goes only to employees with an active account, to its email and in its language; a failed email does not stop the others, and the run then fails so EventBridge Scheduler retries it without sending twice.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-6.01 | ✅ | The request is listed as pending; a future day is refused. |
| AC-6.02 | ✅ | Approval changes the day and keeps the original times; a rejection shows its reason. |
| AC-6.03 | ✅ | The day changes; both times, the HR user and the note are in the audit log. |
| AC-6.04 | ✅ | The request is pending, then approved; an overlapping one is refused. |
| AC-6.05 | ✅ | Only the overlap with the actual times counts, in the right group. |
| AC-6.06 | ✅ | HR decides requests of others; the only HR user approves their own, marked as self-approved. |
| AC-6.07 | ✅ | Only the employee without a check-out gets the reminder. |
