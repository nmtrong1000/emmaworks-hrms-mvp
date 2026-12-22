---
phase: 18
status: done
---

# Phase 18: Manager role

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Admin gives the Manager role; a Manager approves every request, their own included. HR users and Managers change their own data only through a request.

## Scope

**In:** The Manager role with every HR permission, invitation and role change by Admin, the last active Manager rule, the approval rules for Employee, HR and Manager requests, self-approval by a Manager, own data of HR users and Managers changed only through requests (every profile field, shift, documents, attendance), the opening leave balance and started leave of HR users and Managers changed only by a Manager, whose data HR and a Manager change directly, resignation by role, approval emails, the role name "Quản lý" / "Manager", the deploy runbook's required first accounts: one Admin, one Manager and one HR user, and assigning the first Manager on staging.

**Out:** Requests to change the opening leave balance or to cancel started leave, Admin permissions for a Manager, Managers of one department, requests for own contracts and payroll data.

## Tasks

- [x] **T-18.01** `infra` Add the Manager group to the user pool
  - Rule: BRD v12.3, ADR 0006 · Depends on: —
- [x] **T-18.02** `api` Add the Manager role with every HR permission and no Admin permission
  - Rule: BRD v12.3, v12.4.7 · Depends on: T-18.01
- [x] **T-18.03** `api` Let Admin invite a Manager and move a user between Employee, HR and Manager
  - Rule: BRD v12.3, v12.4.6 · Depends on: T-18.02
- [x] **T-18.04** `api` Refuse to deactivate, change the role of or set to resigned the last active Manager
  - Rule: BRD v12.3, v12.5.6 · Depends on: T-18.03
- [x] **T-18.05** `api` Apply the approval rules by the role of the requester and drop the exception for the only active HR user
  - Rule: BRD v12.3, v12.4.7 · Depends on: T-18.02
- [x] **T-18.06** `api` Refuse direct changes to own data, and by HR to the data of another HR user or of a Manager, resignation included
  - Rule: BRD v12.3, v12.4.7, v12.5.6 · Depends on: T-18.05
- [x] **T-18.07** `api` Let HR users and Managers propose every field of their own profile and their shift in a profile change request
  - Rule: BRD v12.3, v12.4.1 · Depends on: T-18.05
- [x] **T-18.08** `api` Add documents to upload and to delete to the profile change request of HR users and Managers
  - Rule: BRD v12.3, v12.4.1, NFR-12, NFR-13 · Depends on: T-18.07
- [x] **T-18.09** `api` Let a Manager enter the opening leave balance and cancel the started leave of anyone, and HR only of Employees
  - Rule: BRD v12.3, v12.5.4, v12.5.7 · Depends on: T-18.05
- [x] **T-18.10** `api` Email a new request to every other active user who can approve it
  - Rule: BRD v12.5.5, NFR-23 · Depends on: T-18.05, T-18.09
- [x] **T-18.11** `web` Open the HR menu and screens to Managers and show the role as "Quản lý" / "Manager"
  - Rule: BRD v12.3, v12.4.7, NFR-22 · Depends on: T-18.02
- [x] **T-18.12** `web` Add the Manager role to the invitation and role change on the accounts screen
  - Rule: BRD v12.4.6 · Depends on: T-18.03, T-18.04
- [x] **T-18.13** `web` Show requests and employee data without actions to users who cannot decide or change them
  - Rule: BRD v12.3 · Depends on: T-18.05, T-18.06
- [x] **T-18.14** `web` Add all profile fields, shift and documents to the profile change form and its approval
  - Rule: BRD v12.4.1 · Depends on: T-18.07, T-18.08
- [x] **T-18.15** `web` Offer the opening leave balance and the cancellation of started leave only to users who may change them
  - Rule: BRD v12.5.4, v12.5.7 · Depends on: T-18.09
- [x] **T-18.16** `docs` Update section H of the deploy runbook to create the first Admin, Manager and HR user, with step B8 and the links to H, add the fourth role to the HLD, and record the staging checks
  - Rule: BRD v12.3 · Depends on: T-18.01 to T-18.15

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-18.01 | BRD v12.3, v12.4.6 | Admin can invite a new user as Manager, and can change the role of an existing user to Employee, HR or Manager. | Admin changes Hùng from Employee to Manager. Within 1 hour, Hùng sees the HR screens in his menu. |
| AC-18.02 | BRD v12.3, v12.4.7 | A Manager can open and use every screen HR can, and cannot open the screens only Admin has. | Manager Hùng exports the timesheet of January 2027 to Excel. He does not see "Tài khoản" or the audit log in his menu. |
| AC-18.03 | BRD v12.3, v12.5.6 | When the company has only one active Manager, nobody can deactivate that Manager's account, change their role or mark them as resigned. | Hùng is the only Manager. Admin changes his role to HR: refused. Admin first makes Hoa a Manager, then changes Hùng to HR: accepted. |
| AC-18.04 | BRD v12.3 | HR can approve or reject only the requests sent by Employees; a Manager can approve or reject the requests sent by anyone. | Employee An, HR user Mai and Manager Hoa each send a leave request. HR user Lan can approve only An's. Manager Hùng can approve all three. |
| AC-18.05 | BRD v12.3 | A Manager can approve a request they sent themselves, and the audit log records that they approved their own request. | Manager Hùng registers overtime for 2027-01-14 and approves it himself. The audit log entry is marked "self-approved". |
| AC-18.06 | BRD v12.3 | An HR user can never approve a request they sent themselves, even when no other HR user is active. | Mai is the only HR user and requests leave for 2027-01-18. She has no approve button on it; Manager Hùng approves it. |
| AC-18.07 | BRD v12.3 | In "Duyệt yêu cầu", HR sees the pending requests of other HR users and of Managers, but without the approve and reject buttons. | HR user Lan sees the leave request of HR user Mai with the text "Chờ Quản lý duyệt" and no buttons. |
| AC-18.08 | BRD v12.3, v12.4.7 | HR can edit the profile, shift, documents and attendance of Employees only; a Manager can edit those of Employees and HR users; nobody can edit their own. | HR user Lan changes the shift of employee An: saved. She tries the same for HR user Mai, Manager Hùng and herself: refused each time. Manager Hùng changes Mai's shift: saved. |
| AC-18.09 | BRD v12.5.6 | HR can mark only an Employee as resigned; a Manager can mark an Employee, an HR user or another Manager as resigned. | HR user Lan marks employee An as resigned: saved. She tries HR user Mai: refused. Manager Hùng marks Mai as resigned with last working day 2027-03-31: saved, and Mai can no longer log in. |
| AC-18.10 | BRD v12.3, v12.4.1 | To change their own profile or shift, an HR user or a Manager sends a profile change request; the new values are saved only when a Manager approves it. | HR user Mai requests the department "Hành chính" and the 09:00 shift from 2027-03-01. Her profile stays the same until Manager Hùng approves; then the department changes and the new shift starts on 2027-03-01. |
| AC-18.11 | BRD v12.3, v12.4.1 | To add or delete their own documents, an HR user or a Manager puts them in a profile change request; the documents change only when a Manager approves it. | HR user Mai requests to add her new ID copy and delete the old one. Manager Hùng approves: her profile has only the new copy. If he rejects: her profile still has only the old copy. |
| AC-18.12 | BRD v12.3, v12.5.7 | A Manager can enter the remaining annual leave at go-live of anyone, their own included; HR can enter only that of Employees. | Manager Hùng enters 7.5 days for himself and 6 days for HR user Mai: both saved at once. HR user Lan tries to enter her own: she has no button for it. |
| AC-18.13 | BRD v12.3, v12.5.4 | A Manager can cancel the approved leave of anyone after it has started, their own included; HR can cancel only that of Employees. | HR user Mai has approved leave from 2027-01-18 to 2027-01-20. On 2027-01-19 Manager Hùng cancels it: 3 days return to her balance. HR user Lan has no cancel button on it. |
| AC-18.14 | BRD v12.5.5 | When someone sends a leave request or a profile change request, each active user who can approve it gets one email; the sender gets none. | The company has HR users Lan and Mai and Managers Hùng and Hoa. Employee An requests leave: all four get an email. Mai requests leave: Hùng and Hoa get one. Hùng requests leave: only Hoa gets one. |

## Decisions

- An HR user does not change their own contracts, appendices, number of dependants, insurance salary, added items or other deductions directly, and neither does a Manager: each change is a request that a Manager approves, their own included. Reason: the user's choice; one rule for own data.
- An HR user changes directly only the data of Employees; a Manager that of Employees and HR users. Reason: the user's choice; HR must not change a Manager's data.
- A Manager can set anyone to resigned, another Manager included; an HR user only Employees. The last active Manager cannot be set to resigned until Admin gives another user the role. Reason: the user's choice.
- The opening leave balance and started leave have no requests: a Manager changes them directly for anyone, themselves included, and HR only for Employees. Reason: the user's choice; leave requests already have their own approval. (HUMAN REVIEW)
- The deploy runbook creates three required first accounts by hand: one Admin, one Manager and one HR user, the last two with an employee record. The Manager then completes the HR user's data in the app, and their own through requests. No migration gives the role. Reason: without a Manager, nobody approves an HR user's request.
- A Manager has exactly the HR permissions, no Admin permission such as the audit log or user accounts. Reason: the user's choice.
- The role is shown as "Quản lý" in Vietnamese and "Manager" in English. Reason: the user's choice.
- This phase runs before contract management; phase numbers stay. Reason: only a Manager may approve changes to an HR user's contract. (ASK QUESTIONS round 1)
- HR sees the pending requests of HR users and Managers without actions. Reason: HR still knows who will be off. (ASK QUESTIONS round 2)
- A Manager's request is emailed to the other Managers, not to the requester. Reason: the user's choice. (ASK QUESTIONS round 2)
- Shift and documents are part of the profile change request, not request types of their own. Reason: it reuses the form, the emails and the approval tab. (ASK QUESTIONS round 3)
- A profile without an account counts as an Employee's. Reason: it has no role yet, and HR must be able to create it. (Proposed at PLANNING)
- One pending profile change request per person stays the limit; it can hold fields, shift and documents together. (Proposed at PLANNING)
- A document proposed in a request that is rejected or cancelled is deleted. Reason: it never became part of the profile. (Proposed at PLANNING)
- Contract type and official contract start date stay on the profile, and in its change request, until contract management. (Proposed at PLANNING)
- A shift request approved after its date starts on the approval day. Reason: past late arrivals do not change. (DESIGN round 1)

## Deviations

- DEPLOY STAGING: correcting an attendance day and entering an opening leave balance failed with a 500 after 5 seconds. A query inside the transaction asked for a second connection, and a Lambda function has only one. Approving a correction, asking for annual leave, changing the annual leave rule and the yearly grant had the same fault; it came with the read and write split (PR #30). Fixed on the same branch: each function has two connections, and the API tests run with two. The backlog removes the need for the second one.

## Verification

- Local checks: lint, formatting, type checks, builds and the OpenAPI contract pass.
- API tests: 1,080/1,080, with two connections. API unit tests: 283/283. Web unit tests: 251/251. Infra tests: 63/63. End-to-end tests: 339 passed, 11 skipped (made for the other screen size). CI passed on `a577736`, before the fix above.
- Staging, 2026-12-22, `feat/manager-role` at `a577736`, then at `fc0c0b9` with the fix above (PR #32), checked by the agent through the app's API and screens:

| Check | Result |
| --- | --- |
| AC-18.01 | Pass: Manager invited; role changed between Employee, HR and Manager. The new menu after the next token was not seen. |
| AC-18.02 | Pass: same menu as HR, no accounts or audit log, November exported. |
| AC-18.03 | Pass for the role change and deactivation. Resignation of the last Manager: covered by the API tests only. |
| AC-18.04, AC-18.06, AC-18.07 | Pass for leave, correction, overtime and profile change requests. |
| AC-18.05 | Pass: own leave, correction and overtime approved; self-approval of leave and overtime seen in the audit log. |
| AC-18.08 | Pass for profile, shift, documents and attendance. |
| AC-18.09 | Pass: a Manager marked an HR user as resigned and the account closed. A login after that was not tried. |
| AC-18.10, AC-18.11 | Pass: department, shift and documents change only on approval; a rejection changes nothing. |
| AC-18.12 | Pass for an Employee's balance and for the refusals to HR. A Manager's own balance and an HR user's: covered by the API tests only, as the test accounts had already sent leave requests. |
| AC-18.13 | Pass. |
| AC-18.14 | Pass: the user confirmed that the emails arrive. |
