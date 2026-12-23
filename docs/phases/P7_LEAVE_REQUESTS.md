---
phase: 7
status: done
---

# Phase 7: Leave requests

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today employees ask for leave outside the app, and HR counts the remaining days by hand. This phase lets employees request leave and see their real balance, and lets HR approve or reject every request in one place. Annual leave is now calculated from service and renewed on 1 January.

## In Scope

- Leave types, with rules set by Admin
- Annual entitlement by gender and service
- Official contract start date and required gender on the profile
- Recalculation and carry-over on 1 January
- Opening balances entered by HR
- Leave requests with half days and one attachment
- Approval, cancellation and history of requests
- Emails on submit and on decision
- Approved leave in the daily attendance list
- Balance on the last working day

## Out of Scope

- Leave calendar
- Leave days in the monthly timesheet

## Tasks

### Database

- [x] **T-7.01**: Store leave types with their rules, and fill in the first ones: annual, paid personal, unpaid, sick and maternity leave. The annual leave rule is part of its type.
  - Rule: BRD v2.4.3, v2.5.4 · Depends on: —
- [x] **T-7.02**: Add the official contract start date to the profile and allow only male or female as gender. A profile marked as other loses its gender until HR fills it in.
  - Rule: BRD v2.4.1, v2.5.4 · Depends on: —
- [x] **T-7.03**: Store the annual entitlement of each employee per year: calculated or entered as opening balance, with the limit for days carried over.
  - Rule: BRD v2.5.4, v2.5.7 · Depends on: T-7.02
- [x] **T-7.04**: Store leave requests with their type, dates, half days, reason, attachment, status and history.
  - Rule: BRD v2.4.3, v2.5.4 · Depends on: T-7.01

### API

- [x] **T-7.05**: Let Admin add, change, activate and deactivate leave types, and change how annual leave is earned. Annual leave itself cannot be deactivated.
  - Rule: BRD v2.4.3, v2.4.4, v2.5.4 · Depends on: T-7.01
- [x] **T-7.06**: Let HR enter the official contract start date and the gender on the profile. Both are checked: the date is required after probation, and gender is male or female.
  - Rule: BRD v2.4.1, v2.5.4 · Depends on: T-7.02
- [x] **T-7.07**: Calculate the annual entitlement and the balance of each employee. A new official start date or gender changes them at once; a resigned employee's balance counts only full months worked.
  - Rule: BRD v2.5.4 · Depends on: T-7.03, T-7.05, T-7.06
- [x] **T-7.08**: Let HR enter the remaining annual leave of an employee at go-live. It replaces the calculated days of that year and is locked after the employee's first request.
  - Rule: BRD v2.5.7 · Depends on: T-7.07
- [x] **T-7.09**: Let an employee send, list and cancel their own leave requests, with half days and one attachment. A request over the balance, too late or overlapping another is refused.
  - Rule: BRD v2.4.3, v2.5.4, NFR-13 · Depends on: T-7.04, T-7.07
- [x] **T-7.10**: Let HR list, approve, reject and cancel leave requests. Each request keeps its history with who and when, and rejection needs a reason.
  - Rule: BRD v2.3, v2.4.3, v2.5.4, NFR-18 · Depends on: T-7.09
- [x] **T-7.11**: Email a new leave request to the HR users who can approve it, and the decision to the requester. Each email is in the recipient's language.
  - Rule: BRD v2.5.5, NFR-23 · Depends on: T-7.10
- [x] **T-7.12**: Return approved leave with the daily attendance list. A full or half day of leave shows next to the check-in of that day.
  - Rule: BRD v2.4.2, v2.5.2 · Depends on: T-7.10
- [x] **T-7.13**: Give a day back to the balance when Admin adds a public holiday inside a request, and cancel requests after the last working day of a resigned employee.
  - Rule: BRD v2.5.4, v2.5.6 · Depends on: T-7.10
- [x] **T-7.14**: Calculate everyone's entitlement for the new year on 1 January and carry over unused days up to the limit. The rest is lost.
  - Rule: BRD v2.5.4 · Depends on: T-7.07

### Web

- [x] **T-7.15**: Build the leave types screen for Admin in "Cài đặt". Admin adds and changes types there; the dialog of annual leave also has its yearly days and the carry-over limit.
  - Rule: BRD v2.4.3, v2.4.4 · Depends on: T-7.05
- [x] **T-7.16**: Add the official start date, the required gender and the annual leave balance to the employee profile. HR enters the opening balance there with "Nhập số dư đầu kỳ".
  - Rule: BRD v2.4.1, v2.5.4, v2.5.7 · Depends on: T-7.06, T-7.07, T-7.08
- [x] **T-7.17**: Build the "Nghỉ phép" page. The employee sees their balance, sends a request, follows its history, adds an attachment and cancels it there.
  - Rule: BRD v2.4.3, v2.5.4 · Depends on: T-7.09
- [x] **T-7.18**: Add the tab "Nghỉ phép" to "Duyệt yêu cầu", and approved leave to "Chấm công nhân viên". HR approves, rejects and cancels leave requests in the tab.
  - Rule: BRD v2.4.3, v2.5.2, v2.5.4 · Depends on: T-7.10, T-7.12

### Infra

- [x] **T-7.19**: Run the yearly calculation on 1 January, Vietnam time.
  - Rule: BRD v2.2, v2.5.4 · Depends on: T-7.14

### Docs

- [x] **T-7.20**: Write the staging checks of the phase, one for each acceptance criterion, and record their results under Verification.
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

### AC-7.01

- **Definition**: Admin adds, changes and deactivates leave types: name, maximum days per request, paid or unpaid, attachments; annual leave cannot be deactivated.
- **Rule**: BRD v2.4.3, v2.4.4
- **Example**:
  - Given no type is called "Nghỉ hiếu hỷ", when Admin adds it as paid with attachments, then An can pick it in "Gửi yêu cầu nghỉ".
  - Given a type has a maximum of 3 days, when An asks for 4 days of it, then he sees "Số ngày nghỉ vượt quá mức tối đa của loại nghỉ này."
  - Given Admin deactivated "Nghỉ hiếu hỷ", when An opens "Gửi yêu cầu nghỉ", then it is not offered.
  - Given Admin is on the leave types screen, when Admin tries to deactivate annual leave, then it is not possible.

### AC-7.02

- **Definition**: The annual entitlement follows gender and service since the official contract start; it changes at once when HR changes either; a resigned employee's counts full months worked.
- **Rule**: BRD v2.4.1, v2.5.4
- **Example**:
  - Given An (male) became official on 2027-07-15, when he opens "Nghỉ phép" in 2027, then he has 5 days.
  - Given Mai (female) is official since 2024-03-01, when she opens "Nghỉ phép" in 2027, then she has 16.5 days.
  - Given An's case, when HR changes his official start to 2027-07-01, then he has 6 days at once.
  - Given Bình has 14 days and used 3, when HR sets him to resigned with last working day 2027-04-20, then his balance is 14 × 3 / 12 − 3 = 0.5 day.

### AC-7.03

- **Definition**: On 1 January each entitlement is calculated again from service, and at most 6 unused days carry over; the rest is lost.
- **Rule**: BRD v2.5.4
- **Example**:
  - Given An has 3 days left on 2027-12-31 and under 1 year of service, when it is 2028-01-01, then he has 12 days and 3 carried over.
  - Given Mai has 10 days left, 6 of them carried over from 2026, when it is 2028-01-01, then she has 16.5 days and 6 carried over.

### AC-7.04

- **Definition**: HR enters the remaining annual leave of an employee at go-live; the balance starts from it, and HR can change it until the employee's first request.
- **Rule**: BRD v2.5.7
- **Example**:
  - Given Mai has sent no request, when HR enters 7.5 with "Nhập số dư đầu kỳ" on 2027-02-01, then her balance is 7.5; HR can still change it to 8.
  - Given Mai has sent a request, when HR tries to change it, then it is refused with "Nhân viên đã gửi yêu cầu nghỉ phép nên không sửa được số dư đầu kỳ."

### AC-7.05

- **Definition**: An employee requests leave for themselves with a type, dates, half days, a reason and an optional attachment; only working days count, and pending days reduce the balance.
- **Rule**: BRD v2.4.3, v2.5.4
- **Example**:
  - Given An has 5 days, when he requests annual leave from Friday 2027-09-10 (afternoon) to Monday 2027-09-13 with the reason "Việc gia đình", then it is "Chờ duyệt" with 1.5 days and his balance is 3.5.
  - Given An sent a request of a type that accepts attachments, when he adds a PDF with "Thêm tệp" before the last day of leave, then HR can open it from the request.

### AC-7.06

- **Definition**: An annual leave request is refused when it is larger than the balance, sent during probation, or spans two years.
- **Rule**: BRD v2.5.4
- **Example**:
  - Given An has 3.5 days, when he requests 3.5 days, then the request is sent.
  - Given An has 3.5 days, when he requests 4 days, then he sees "Số ngày nghỉ vượt quá số phép năm còn lại."; he can send 0.5 day as unpaid leave.
  - Given Lan is on probation, when she requests annual leave, then it is refused with "Nhân viên thử việc chưa được dùng phép năm."
  - Given An has enough days, when he requests 2027-12-31 to 2028-01-03, then he is asked to split it into two requests.

### AC-7.07

- **Definition**: HR approves a leave request, or rejects it with a reason; the request shows who did what and when; HR users decide their own only as the only active one.
- **Rule**: BRD v2.3, v2.4.3
- **Example**:
  - Given An sent a request of 1.5 days, when HR rejects it with "Trùng lịch dự án", then An sees the reason, both steps with names and times, and 1.5 days are back in his balance.
  - Given the same request, when HR approves it, then it is "Đã duyệt" and the days stay used.
  - Given HR users Mai and Lan are active and Mai sent a request, when Mai opens "Duyệt yêu cầu", then she has no approve button on it.

### AC-7.08

- **Definition**: An employee cancels a pending request at any time and an approved one before its start date; after that only HR cancels it, as a whole.
- **Rule**: BRD v2.5.4
- **Example**:
  - Given An has approved leave on 2027-10-11, when he cancels it on 2027-10-08, then it is "Đã huỷ" and the day is back in his balance.
  - Given the same leave, when An looks at it on 2027-10-11, then he has no cancel button.
  - Given the same leave, when HR cancels it on 2027-10-11, then it is "Đã huỷ" and the day is back in An's balance.

### AC-7.09

- **Definition**: The HR users who can approve a request get an email when it is sent, and the requester gets one on the decision, each in their language.
- **Rule**: BRD v2.5.5, NFR-23
- **Example**:
  - Given HR user Mai uses Vietnamese, when An sends a request, then Mai gets an email in Vietnamese.
  - Given An uses English, when Mai approves the request, then An gets an email in English.

### AC-7.10

- **Definition**: The daily attendance list shows approved leave, full or half day, next to any check-in; an employee on morning leave is still late from the shift start.
- **Rule**: BRD v2.4.2, v2.5.2
- **Example**:
  - Given Bình has approved full-day leave on 2027-09-10, when HR opens that date under "Chấm công nhân viên", then he shows "Nghỉ phép".
  - Given An has approved morning leave and an 08:00 shift, when he checks in at 13:30, then he shows the leave and "Đi muộn".

### AC-7.11

- **Definition**: A change to how annual leave is earned applies only to entitlements calculated afterwards.
- **Rule**: BRD v2.4.4, v2.5.4
- **Example**:
  - Given Mai has 16.5 days for 2027, when Admin sets 15 days for everyone from 1 year of service and 16 from 5 years on 2027-03-01, then she still has 16.5 for 2027 and gets 15 for 2028.

### AC-7.12

- **Definition**: Any leave request is refused when it is sent after its start date, overlaps another request, or starts or ends on a day that is not a working day.
- **Rule**: BRD v2.5.4
- **Example**:
  - Given today is 2027-09-08, when An requests leave for 2027-09-08, then the request is sent.
  - Given today is 2027-09-09, when An picks 2027-09-08 as the start, then he sees "Ngày bắt đầu không được trước hôm nay."
  - Given An has a pending request for 2027-09-14, when he requests 2027-09-13 to 2027-09-15, then he sees "Thời gian nghỉ trùng với một yêu cầu khác đang chờ duyệt hoặc đã duyệt."
  - Given An is on the form, when he picks Saturday 2027-09-11 as the start, then he sees "Hãy chọn một ngày làm việc."

### AC-7.13

- **Definition**: Requests after the last working day of a resigned employee are cancelled, and a public holiday added inside a request returns to the balance.
- **Rule**: BRD v2.5.4, v2.5.6
- **Example**:
  - Given Bình has approved leave on 2027-10-11 and HR sets his last working day to 2027-09-30, when the daily job has run, then the request is "Đã huỷ" with "Huỷ do nghỉ việc".
  - Given Bình has approved leave from 2027-10-11 to 2027-10-13, when Admin adds 2027-10-12 as a public holiday, then the request counts 2 days and 1 day is back in his balance.

## Decisions

- Annual leave is a fixed system type that cannot be deactivated.
- Only annual leave has yearly days and a balance. Every other type, Admin-made ones included, works like maternity or marriage leave: a maximum of days per request, or no limit.
- Seeded types: annual, paid personal leave (Labour Code Art. 115), unpaid, sick and maternity leave; Admin can add more.
- Paid personal leave is one type per event (own marriage 3 days, child's marriage 1, bereavement 3), with a new type setting "maximum days per request".
- A start on the 1st of a month counts that month; a later start counts from the next month.
- The under-1-year entitlement is granted in full for the rest of the year: on the official start for a joiner, on 1 January otherwise.
- Service is measured on 1 January: under 1 year that day means 1 day per month for the whole year; 14 or 16.5 days from the next 1 January.
- Service is counted from the start of the official contract, not the probation start.
- The yearly amount follows the gender on the national ID, male or female only.
- A request over the balance is refused; the employee sends the extra days as a separate unpaid leave request.
- A request can be sent until the end of its start date.
- A rehired employee gets a new profile; the old one stays resigned.
- The 1 January recalculation and carry-over job and the opening balances, planned as phases of their own, are part of this phase. Entitlements are stored per employee and year.
- The number of the phase merged into this one is not used again. Reason: done phases already cite the later numbers.
- Pending requests reduce the available balance: available = entitlement + carried over − approved − pending.
- Half days: the start date is a full day or from the afternoon; the end date a full day or until the end of the morning.
- An employee on approved morning leave is still marked late from the shift start.
- A request does not overlap another pending or approved request; an annual leave request stays within one calendar year, other types such as maternity leave may cross it. Weekends and public holidays cannot be picked as start or end date.
- An employee on probation cannot request annual leave; the form suggests another type.
- HR must give a reason to reject.
- HR cancels a started request only as a whole; all its days are refunded.
- No email on cancellation.
- A request shows its history: submitted, approved, rejected, cancelled, with who and when; the audit log records the same.
- Admin turns attachments on or off per type; an attachment is never required.
- One attachment per request, PDF, JPG or PNG, up to 10 MB; a new upload replaces it, so several papers go in one PDF. It is kept as columns of the request, without an attachments table.
- The annual leave rule is data on the annual leave type (a JSON column `balance_rule`), not a table or columns per gender: Admin changes the yearly steps, drops the gender split or adds steps by service without a schema change. Each gender needs a step from 1 year; at the same service, a step for the employee's gender wins over one for everyone.
- A leave type has one name, shown as entered in every language, like departments and holidays. Reason: a column per language needs a schema change for each new language.
- Screens as for attendance requests: "Nghỉ phép" for staff, a "Nghỉ phép" tab in "Duyệt yêu cầu" for HR, leave types in "Cài đặt", the annual leave rule in the edit dialog of annual leave; layout per DESIGN.md.
- The official contract start date is a new profile field. HR must enter it when the contract type changes from probation; for an employee hired without probation it is the start date.
- Gender "Other" is removed and gender becomes required. A profile without gender shows that its entitlement is not calculated until HR fills it in.
- At go-live HR enters each employee's opening balance (remaining annual leave) on a screen, not through the import script.
- A change to the annual leave rule applies to new joiners and the next 1 January; entitlements already granted stay.
- A change to an employee's official start date or gender recalculates this year's entitlement, and next year's if already calculated ahead, at once, with an audit log entry; a balance below zero is shown, and no request is cancelled.
- HR cannot adjust an entitlement by hand beyond the opening balance.
- For a resigned employee, HR sees the balance on the last working day, from the full months worked that year minus days used.
- A pro-rata amount is rounded down to the nearest half day: 16.5 × 5 / 12 = 6.875 gives 6.5.
- The total carried into a year is at most 6 days, old carry-over included.
- A request for next year sent before 1 January uses next year's entitlement calculated ahead from the profile; the 1 January job confirms it.
- A request pending on 1 January counts as used for carry-over; if later rejected or cancelled, the carry-over is recalculated.
- The opening balance is one number, the remaining annual leave for the go-live year with carry-over included; it replaces the calculated entitlement of that year, and HR can change it until the employee's first request.
- An employee on probation has no opening balance: HR cannot enter one until the official contract starts.
- When HR sets an employee to resigned, their pending and approved requests after the last working day are cancelled by the daily clean-up job, with an entry in the request history.
- When Admin adds a public holiday inside a request, its days are recalculated and the holiday returns to the balance.
- The requester can upload or replace the attachment until the last day of the request, pending or approved.
- A pending request cannot be edited; the employee cancels it and sends a new one.
- A deactivated type keeps its pending requests for HR to decide; no new request can use it.
- Existing profiles get an empty official start date; HR fills it in for each employee, and the entitlement is not calculated until then.
- An employee on approved full-day leave can still check in; the daily list shows both for HR to sort out, and the leave is not cancelled.
- Leave reads employee data from Employees (new HLD C3 arrow); Employees never calls Leave. The entitlement is recalculated when read if the gender or official start changed, and the daily clean-up job cancels requests after a resigned employee's last working day. Reason: events from Employees to Leave added a package only to cancel those requests at once.
- An HR user asks to change the start date, contract type and official contract start date of their own profile through a profile change request, decided like their other requests; an employee cannot.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-7.01 | ✅ | Admin adds and deactivates types; annual leave stays active. |
| AC-7.02 | ✅ | The days follow gender and service, and change at once with the profile. |
| AC-7.03 | ✅ | New entitlements on 1 January, with at most 6 days carried over. |
| AC-7.04 | ✅ | The balance starts from the entered days and is locked after the first request. |
| AC-7.05 | ✅ | The request counts 1.5 working days, and the balance drops at once. |
| AC-7.06 | ✅ | A request within the balance is sent; the three others are refused with their message. |
| AC-7.07 | ✅ | Approval and rejection work; the history shows names and times. |
| AC-7.08 | ✅ | The employee cancels before the start date, HR afterwards; the days return. |
| AC-7.09 | ✅ | HR and the requester get the emails in their own language. |
| AC-7.10 | ✅ | The list shows the leave next to the check-in. |
| AC-7.11 | ✅ | Entitlements already given stay; new ones follow the new rule. |
| AC-7.12 | ✅ | Late, overlapping and weekend requests are refused; one for today is sent. |
| AC-7.13 | ✅ | The requests are cancelled, and the holiday returns to the balance. |
