---
phase: 6
status: done
---

# Phase 6: Attendance requests

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Employees ask HR to correct their attendance and register overtime; HR approves the requests or corrects attendance directly.

## Scope

**In:** Employee attendance correction requests, HR approval or rejection, direct attendance correction by HR with the original values retained, employee overtime registration and HR approval or rejection, counted overtime, daily email reminder for a missing check-out.

**Out:** Overtime hours in the monthly timesheet (phase 10).

## Tasks

- [x] **T-6.01** `api` Add attendance correction requests and employee routes to submit, list and cancel requests
  - Rule: BRD v1.4.2, v1.4.5 · Depends on: —
- [x] **T-6.02** `api` Add HR routes to list, approve and reject correction requests and correct attendance directly
  - Rule: BRD v1.4.2, v1.4.5, v1.5.2, NFR-18 · Depends on: T-6.01
- [x] **T-6.03** `api` Preserve original and corrected attendance values with the actor and note in the audit log
  - Rule: BRD v1.5.2, NFR-18 · Depends on: T-6.02
- [x] **T-6.04** `api` Add overtime registration and HR approval or rejection routes
  - Rule: BRD v1.4.2, v1.4.5, v1.5.3 · Depends on: —
- [x] **T-6.05** `api` Calculate approved overtime from the overlap of the request and actual attendance
  - Rule: BRD v1.5.3 · Depends on: T-6.04
- [x] **T-6.06** `web` Build employee pages to submit and track attendance correction and overtime requests
  - Rule: BRD v1.4.2, v1.4.5 · Depends on: T-6.01, T-6.04
- [x] **T-6.07** `web` Build HR pages to review correction and overtime requests and correct attendance directly
  - Rule: BRD v1.4.2, v1.4.5 · Depends on: T-6.02, T-6.04
- [x] **T-6.08** `api` Send a localized daily missing-check-out reminder to eligible employees
  - Rule: BRD v1.5.2, v1.5.5, NFR-23 · Depends on: —
- [x] **T-6.09** `infra` Schedule the missing-check-out reminder job in Asia/Ho_Chi_Minh
  - Rule: BRD v1.5.2 · Depends on: T-6.08
- [x] **T-6.10** `docs` Document the staging checks and record the deployed verification
  - Rule: — · Depends on: T-6.01, T-6.02, T-6.04, T-6.05, T-6.06, T-6.07, T-6.08, T-6.09

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-6.01 | BRD v1.4.2, v1.4.5 | An employee submits a correction request for an attendance date with the proposed times and reason, and can see its status. | An requests 08:00–17:00 for 2027-03-10 with reason “Quên chấm công”; the request appears as pending. |
| AC-6.02 | BRD v1.4.2, v1.4.5, v1.5.2 | HR approves or rejects a correction request, and an approved request updates attendance while retaining its original values, actor and note. | HR approves An’s request; the daily list uses the corrected times and the original check-in/out remain available in the audit history. |
| AC-6.03 | BRD v1.4.2, v1.4.5, v1.5.2, NFR-18 | HR corrects attendance directly with a note, and the original values, actor and note remain traceable. | HR changes An’s 08:10 check-in to 08:00 with note “Máy chấm công lỗi”; both values are retained. |
| AC-6.04 | BRD v1.4.2, v1.4.5, v1.5.3 | An employee registers overtime with its date, time range and reason, and sees whether HR approved or rejected it. | An registers 17:00–19:00 on 2027-03-10; the request is pending until HR decides. |
| AC-6.05 | BRD v1.4.2, v1.4.5, v1.5.3 | Only the overlap of approved overtime and actual check-in/out time counts, grouped as weekday, rest day or public holiday. | Approved 17:00–19:00 OT with actual check-out at 18:00 counts as 1 hour. |
| AC-6.06 | BRD v1.4.5 | HR can review and decide correction and overtime requests; an HR requester follows the single-active-HR self-approval rule. | When Mai is the only active HR user, Mai approves her own OT and the audit log identifies it as self-approved. |
| AC-6.07 | BRD v1.5.2, v1.5.5, NFR-23 | An employee with a completed check-in and no check-out receives a daily reminder in their chosen language, while employees who checked out do not. | At the scheduled reminder run, An has no check-out and receives a Vietnamese reminder; Bình has checked out and receives none. |

## Open questions

None.

## Decisions

- Employees can cancel their pending attendance correction or overtime request until HR decides. Reason: the user's choice. (Open question 1)
- HR must give a reason when rejecting an attendance correction or overtime request. Reason: the user's choice. (Open question 2)
- Count overtime to the exact elapsed minute; round only in the monthly timesheet. Reason: the user's choice. (Open question 3)
- Send the missing-check-out reminder once a day at 20:00 Asia/Ho_Chi_Minh. Reason: the BRD requires a daily reminder but does not set a time; the user's choice sets the scheduler time after the workday. (Open question 4)
- HR decides on correction and overtime requests in "Duyệt yêu cầu", one tab per kind of request next to profile changes. Staff send theirs from "Chấm công" and follow them under "Yêu cầu của tôi" on that page, as profile change requests are on "Hồ sơ của tôi"; there is no separate menu. Reason: the user's choice at review; the approved mockup has one "Duyệt yêu cầu" menu and no requests menu.
- Overtime may be registered for a later day; a correction only for today or an earlier day, with times not in the future. Reason: the user's choice at review; overtime is usually agreed beforehand.
- Correction requests are `CorrectionRequest` (`/correction-requests`, table `correction_requests`) next to `OvertimeRequest` (`/overtime-requests`); the two kinds stay separate because their rules differ. Reason: the user's choice at review; the shorter name reads like `/leave-requests`.
- HR corrects a day directly with `PUT /employees/{employeeId}/attendance-days/{date}`, which updates the day or creates it when there was no check-in. The day is keyed by its date, not a UUID as API_DESIGN says, because an employee has one attendance day per date. Reason: the user's choice at review.
- HR corrects their own day directly only as the only active HR user, and the audit log marks it self-approved. Reason: the user's choice at review; a direct correction must not get around BRD v1.3.
- The reminder goes only to employees with an active account, to its email and in its language; a failed email does not stop the others, and the run then fails so EventBridge Scheduler retries it without sending twice. Reason: the user's choice at review.

## Deviations

None.

## Verification

- Local checks: lint, formatting, type checks, API and web builds, the OpenAPI contract check and the migration against the Prisma schema (no drift) pass.
- API tests: 236/236. API unit tests: 104/104. Web unit tests: 121/121. End-to-end: 86/86 (desktop and mobile). Infra tests: 24/24.
- AC-6.01 to AC-6.07: covered by `apps/api/test/attendance-requests.api-spec.ts`, `apps/api/src/jobs/checkout-reminder.job.spec.ts` and `apps/web/e2e/attendance-requests.e2e.ts`.
- Staging, 2026-12-10, `main` at `81f05c5` (PR #16):

| Check | Result |
| --- | --- |
| AC-6.01–AC-6.07 smoke checks | Pass: deployed and checked on staging by the user; all acceptance criteria met. |
