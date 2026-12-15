---
phase: 7
status: done
---

# Phase 7: Leave requests

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Employees request leave and see their real balance; HR approves or rejects requests in one place. Entitlements are calculated from service and renew on 1 January with carried-over days.

## Scope

**In:** Leave types, the Leave → Employees arrow, the balance rule of annual leave (days per month under 1 year, carry-over cap, yearly steps by gender and service) stored on the annual leave type, official contract start date and required gender on the profile, annual entitlement (1 day per full month under 1 year of service, then the yearly step that fits: 14 or 16.5 days from 1 year at go-live), the 1 January recalculation and carry-over job, opening balances entered by HR, probation rule, half-day requests, balance limit, reason and submission time checks, approval, cancellation, request history, one attachment per request, emails on submit and on decision, approved leave in the daily attendance list, balance on the last working day.

**Out:** Leave calendar (phase 8), leave days in the monthly timesheet (phase 10).

## Tasks

- [x] **T-7.01** `api` Add leave types with the balance rule of annual leave, their Admin routes and the seeded types
  - Rule: BRD v2.4.3, v2.4.4, v2.5.4 · Depends on: —
- [x] **T-7.02** `api` Add the official contract start date to the profile and make gender male or female and required
  - Rule: BRD v2.4.1, v2.5.4 · Depends on: —
- [x] **T-7.03** `api` Calculate and store each employee's annual entitlement per year, recalculate it when the official start date or gender changes, and give the balance, including on the last working day
  - Rule: BRD v2.5.4 · Depends on: T-7.01, T-7.02
- [x] **T-7.04** `api` Add the HR route to enter an employee's opening balance
  - Rule: BRD v2.5.7 · Depends on: T-7.03
- [x] **T-7.05** `api` Add employee routes to submit, list and cancel own leave requests with half days, date, balance, probation and submission time checks, and one attachment, uploaded or replaced until the last day
  - Rule: BRD v2.4.3, v2.5.4, NFR-13 · Depends on: T-7.03
- [x] **T-7.06** `api` Add HR routes to list, approve, reject and cancel leave requests, with the request history and audit log
  - Rule: BRD v2.3, v2.4.3, v2.5.4, NFR-18 · Depends on: T-7.05
- [x] **T-7.07** `api` Email the HR users who can approve on submit and the requester on decision, in the recipient's language
  - Rule: BRD v2.5.5, NFR-23 · Depends on: T-7.06
- [x] **T-7.08** `api` Show approved leave in the daily attendance list
  - Rule: BRD v2.4.2, v2.5.2 · Depends on: T-7.06
- [x] **T-7.09** `api` Recalculate requests when a public holiday is added, and cancel requests after the last working day on resignation
  - Rule: BRD v2.5.4, v2.5.6 · Depends on: T-7.06
- [x] **T-7.10** `api` Add the 1 January job that recalculates entitlements from service and carries over unused annual leave up to the cap
  - Rule: BRD v2.5.4 · Depends on: T-7.03
- [x] **T-7.11** `infra` Schedule the 1 January job in Asia/Ho_Chi_Minh
  - Rule: BRD v2.2, v2.5.4 · Depends on: T-7.10
- [x] **T-7.12** `web` Build the leave types settings for Admin in "Cài đặt", with the balance rule of annual leave in its edit dialog
  - Rule: BRD v2.4.3, v2.4.4 · Depends on: T-7.01
- [x] **T-7.13** `web` Add the official start date, required gender, leave balance and opening balance entry to the HR employee profile
  - Rule: BRD v2.4.1, v2.5.4, v2.5.7 · Depends on: T-7.02, T-7.03, T-7.04
- [x] **T-7.14** `web` Build the "Nghỉ phép" page for staff: balance, new request, own requests with their attachment with history and cancellation
  - Rule: BRD v2.4.3, v2.5.4 · Depends on: T-7.05
- [x] **T-7.15** `web` Add the "Nghỉ phép" tab to "Duyệt yêu cầu" and approved leave to the daily attendance list
  - Rule: BRD v2.4.3, v2.5.2, v2.5.4 · Depends on: T-7.06, T-7.08
- [ ] **T-7.16** `docs` Document the staging checks and record the deployed verification
  - Rule: — · Depends on: T-7.01 to T-7.15

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-7.01 | BRD v2.4.3, v2.4.4, v2.5.4 | Admin manages leave types (one name, maximum days per request, paid or unpaid, attachments on or off) and how annual leave is earned (yearly steps by gender, or for everyone, and years of service); a change applies only to entitlements calculated afterwards. | Admin adds "Nghỉ hiếu hỷ", paid, attachments on. On 2027-03-01 Admin replaces the steps by 15 days for everyone from 1 year and 16 from 5 years; Mai's 2027 entitlement stays 16.5, her 2028 one is 15. |
| AC-7.02 | BRD v2.4.1, v2.5.4 | The annual entitlement follows service from the official contract start and gender; it is recalculated at once when HR changes either, and a resigned employee's balance uses the full months worked that year. | An (male) becomes official on 2027-07-15: 5 days for 2027. Mai (female, official since 2024-03-01): 16.5 days. Bình resigns with last working day 2027-04-20 after 3 days used, entitlement 14: balance 14 × 3 / 12 − 3 = 0.5 day. |
| AC-7.03 | BRD v2.5.4 | On 1 January each employee's entitlement is recalculated from service and up to 6 unused days carry over without expiry; the rest is lost. | On 2028-01-01 An has 3 days left and less than 1 year of service: 12 days + 3 carried over. Mai has 6 carried and 4 unused: 16.5 + 6, the other 4 are lost. |
| AC-7.04 | BRD v2.5.7 | HR enters each employee's remaining annual leave at go-live, and the balance starts from it. | HR enters 7.5 days for Mai on 2027-02-01; her balance shows 7.5, and HR can still change it until she sends her first request. |
| AC-7.05 | BRD v2.4.3, v2.5.4 | An employee requests leave for themselves with a type, dates, half days, a reason and an optional attachment; only working days count and the balance shows pending requests as used. | An requests annual leave 2027-09-10 (Friday, from the afternoon) to 2027-09-13 (Monday, full day) with reason "Việc gia đình": 1.5 days, pending; his balance drops from 5 to 3.5. |
| AC-7.06 | BRD v2.5.4 | A request is refused when it is larger than the balance, is annual leave during probation, is sent after its start date, overlaps another request, or is annual leave spanning two years; weekends and public holidays cannot be picked as start or end. | An with 3.5 days asks for 4: refused, and he sends 0.5 day as unpaid leave. Lan on probation asks for annual leave: refused. A request starting 2027-09-08 sent on 2027-09-09: refused. |
| AC-7.07 | BRD v2.3, v2.4.3 | HR approves or rejects a request (rejection needs a reason); the request shows its history with who and when, and an HR requester follows the single-active-HR rule. | HR rejects An's request with "Trùng lịch dự án"; An sees submitted and rejected with names and times, and the 1.5 days return to his balance. |
| AC-7.08 | BRD v2.5.4, v2.5.6 | The employee cancels a pending request any time and an approved one before its start date; after that only HR cancels, the whole request. Requests after a resigned employee's last working day are cancelled, and a public holiday added inside a request returns to the balance. | An cancels an approved request for 2027-10-11 on 2027-10-08: days refunded. On 2027-10-11 only HR can cancel it. Admin adds 2027-10-12 as a holiday inside Bình's approved 2027-10-11 to 2027-10-13: 1 day returns. |
| AC-7.09 | BRD v2.5.5, NFR-23 | The HR users who can approve get an email when a request is submitted, and the requester gets one on the decision, each in their own language. | An submits: HR Mai gets a Vietnamese email. Mai approves: An gets an English email because he chose English. |
| AC-7.10 | BRD v2.4.2, v2.5.2 | The daily attendance list shows approved leave, full or half day, next to any check-in; an employee on morning leave is still marked late from the shift start. | Bình on approved full-day leave on 2027-09-10 shows "Nghỉ phép"; An on morning leave checks in at 13:30 with an 08:00 shift and shows late. |

## Open questions

None.

## Decisions

- Annual leave is a fixed system type that cannot be deactivated. Reason: the user's choice. (Q3)
- Only annual leave has yearly days and a balance. Every other type, Admin-made ones included, works like maternity or marriage leave: a maximum of days per request, or no limit. Reason: the user's choice at DESIGN; replaces the answer to Q4.
- Seeded types: annual, paid personal leave (Labour Code Art. 115), unpaid, sick and maternity leave; Admin can add more. Reason: the user's choice. (Q2, Q8)
- Paid personal leave is one type per event (own marriage 3 days, child's marriage 1, bereavement 3), with a new type setting "maximum days per request". Reason: the user's choice. (Q37)
- A start on the 1st of a month counts that month; a later start counts from the next month. Reason: the user's choice. (Q1)
- The under-1-year entitlement is granted in full for the rest of the year: on the official start for a joiner, on 1 January otherwise. Reason: the user's choice. (Q2)
- Service is measured on 1 January: under 1 year that day means 1 day per month for the whole year; 14 or 16.5 days from the next 1 January. Reason: the user's choice. (Q3)
- Service is counted from the start of the official contract, not the probation start. Reason: the user's choice. (Q4)
- The yearly amount follows the gender on the national ID, male or female only. Reason: the user's choice. (Q5)
- A request over the balance is refused; the employee sends the extra days as a separate unpaid leave request. Reason: the user's choice. (Q6)
- A request can be sent until the end of its start date. Reason: the user's choice. (Q7)
- A rehired employee gets a new profile; the old one stays resigned. Reason: the user's choice. (Q9)
- Phase 9 is merged into this phase: the 1 January recalculation and carry-over job. The opening balances of phase 11 also move here. Entitlements are stored per employee and year. Reason: the user's choice. (Q10)
- Phases 10 and 11 keep their numbers; phase 9 is deleted. Reason: done phases already cite them. (Q27)
- Pending requests reduce the available balance: available = entitlement + carried over − approved − pending. Reason: the user's choice. (Q11)
- Half days: the start date is a full day or from the afternoon; the end date a full day or until the end of the morning. Reason: the user's choice. (Q12)
- An employee on approved morning leave is still marked late from the shift start. Reason: the user's choice. (Q13)
- A request does not overlap another pending or approved request; an annual leave request stays within one calendar year, other types such as maternity leave may cross it (Q38). Weekends and public holidays cannot be picked as start or end date. Reason: the user's choice. (Q14)
- An employee on probation cannot request annual leave; the form suggests another type. Reason: the user's choice. (Q15)
- HR must give a reason to reject. Reason: the user's choice. (Q16)
- HR cancels a started request only as a whole; all its days are refunded. Reason: the user's choice. (Q17)
- No email on cancellation. Reason: the user's choice. (Q18)
- A request shows its history: submitted, approved, rejected, cancelled, with who and when; the audit log records the same. Reason: the user's choice. (Q19)
- Admin turns attachments on or off per type; an attachment is never required. Reason: the user's choice. (Q20)
- One attachment per request, PDF, JPG or PNG, up to 10 MB; a new upload replaces it, so several papers go in one PDF. It is kept as columns of the request, without an attachments table. Reason: the user's choice at HUMAN REVIEW, replacing the first answer to Q21.
- The annual leave rule is data on the annual leave type (a JSON column `balance_rule`), not a table or columns per gender: Admin changes the yearly steps, drops the gender split or adds steps by service without a schema change. Each gender needs a step from 1 year; at the same service, a step for the employee's gender wins over one for everyone. Reason: the user's choice; no policy table.
- A leave type has one name, shown as entered in every language, like departments and holidays. Reason: a column per language needs a schema change for each new language; the user's choice, replacing the first answer to Q22.
- Screens as in phase 6: "Nghỉ phép" for staff, a "Nghỉ phép" tab in "Duyệt yêu cầu" for HR, leave types in "Cài đặt", the annual leave rule in the edit dialog of annual leave; layout per DESIGN.md. Reason: the user's choice. (Q23)
- The official contract start date is a new profile field. HR must enter it when the contract type changes from probation; for an employee hired without probation it is the start date. Reason: the user's choice. (Q24)
- Gender "Other" is removed and gender becomes required. A profile without gender shows that its entitlement is not calculated until HR fills it in. Reason: the user's choice. (Q25)
- At go-live HR enters each employee's opening balance (remaining annual leave) on a screen, not through the import script. Reason: the user's choice. (Q26)
- A change to the annual leave rule applies to new joiners and the next 1 January; entitlements already granted stay. Reason: the user's choice. (Q28)
- A change to an employee's official start date or gender recalculates this year's entitlement, and next year's if already calculated ahead, at once, with an audit log entry; a balance below zero is shown, and no request is cancelled. Reason: the user's choice. (Q29)
- HR cannot adjust an entitlement by hand beyond the opening balance. Reason: the user's choice. (Q30)
- For a resigned employee, HR sees the balance on the last working day, from the full months worked that year minus days used. Reason: the user's choice. (Q31)
- A pro-rata amount is rounded down to the nearest half day: 16.5 × 5 / 12 = 6.875 gives 6.5. Reason: the user's choice. (Q32)
- The total carried into a year is at most 6 days, old carry-over included. Reason: the user's choice. (Q33)
- A request for next year sent before 1 January uses next year's entitlement calculated ahead from the profile; the 1 January job confirms it. Reason: the user's choice. (Q34)
- A request pending on 1 January counts as used for carry-over; if later rejected or cancelled, the carry-over is recalculated. Reason: the user's choice. (Q35)
- The opening balance is one number, the remaining annual leave for the go-live year with carry-over included; it replaces the calculated entitlement of that year, and HR can change it until the employee's first request. Reason: the user's choice. (Q36)
- An employee on probation has no opening balance: HR cannot enter one until the official contract starts. Reason: the user's choice at HUMAN REVIEW.
- When HR sets an employee to resigned, their pending and approved requests after the last working day are cancelled by the daily clean-up job, with an entry in the request history. Reason: the user's choice. (Q39)
- When Admin adds a public holiday inside a request, its days are recalculated and the holiday returns to the balance. Reason: the user's choice. (Q40)
- The requester can upload or replace the attachment until the last day of the request, pending or approved. Reason: the user's choice. (Q41)
- A pending request cannot be edited; the employee cancels it and sends a new one. Reason: the user's choice. (Q42)
- A deactivated type keeps its pending requests for HR to decide; no new request can use it. Reason: the user's choice. (Q43)
- Existing profiles get an empty official start date; HR fills it in for each employee, and the entitlement is not calculated until then. Reason: the user's choice. (Q44)
- An employee on approved full-day leave can still check in; the daily list shows both for HR to sort out, and the leave is not cancelled. Reason: the user's choice. (Q45)
- Leave reads employee data from Employees (new HLD C3 arrow); Employees never calls Leave. The entitlement is recalculated when read if the gender or official start changed, and the daily clean-up job cancels requests after a resigned employee's last working day. Reason: the user's choice in HUMAN REVIEW; events from Employees to Leave added a package only to cancel those requests at once.
- An HR user asks to change the start date, contract type and official contract start date of their own profile through a profile change request, decided like their other requests; an employee cannot. Reason: the user's choice at DEPLOY STAGING.

## Deviations

- DEPLOY STAGING: the HR user had no way to enter the contract of their own profile, so their annual leave was not calculated. Fixed on the same branch (PR #20) by letting HR ask for it through a profile change request.

## Verification

- Local checks: lint, formatting, type checks, API and web builds and the OpenAPI contract pass.
- API tests: 322/322. API unit tests: 146/146. Web unit tests: 126/126. End-to-end and infra tests pass in CI on PR #20.
- AC-7.01 to AC-7.10: covered by `apps/api/test/leave.api-spec.ts`, `apps/api/test/leave-yearly.api-spec.ts` and `apps/web/e2e/leave.e2e.ts`.
- Staging, 2026-12-15, `feat/leave-requests` at `6a7d281` (PR #20):

| Check | Result |
| --- | --- |
| AC-7.01–AC-7.10 smoke checks | Pass: deployed and checked on staging by the user; all acceptance criteria met. |
