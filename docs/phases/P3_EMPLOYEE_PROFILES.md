---
phase: 3
status: done
---

# Phase 3: Employee profiles

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR keeps employee profiles, departments and positions; Admin invites each person with a role, and their account is linked to their profile.

## Scope

**In:** Departments, positions, employee profiles, user invitation by email, roles, deactivation, resignation that deactivates the account, audit log and its Admin view, clean-up job for resigned employees after 5 years and audit log entries after 2 years.

**Out:** Documents, national ID and bank account, profile change requests (phase 4), shifts (phase 5), go-live import (phase 11).

## Tasks

- [x] **T-3.01** `infra` Add the SES identity of the company domain and let the API and the jobs send email through it
  - Rule: BRD v1.5.5, ADR 0006 · Depends on: —
- [x] **T-3.02** `infra` Send Cognito's own emails, such as the forgotten password code, through SES
  - Rule: ADR 0006 · Depends on: T-3.01
- [x] **T-3.03** `infra` Let the API create, change, disable and delete users and their groups in the user pool
  - Rule: BRD v1.4.4, ADR 0006 · Depends on: —
- [x] **T-3.04** `infra` Add the Scheduled Jobs function and its daily schedule
  - Rule: BRD v1.5.6, NFR-19, NFR-20 · Depends on: —
- [x] **T-3.05** `api` Add the Audit Log service that records who changed what and when
  - Rule: BRD v1.4.4, NFR-18 · Depends on: —
- [x] **T-3.06** `api` Add the Mail Service and the invitation email
  - Rule: BRD v1.5.5, NFR-23, ADR 0006 · Depends on: T-3.01
- [x] **T-3.07** `api` Add departments and positions with their HR routes
  - Rule: BRD v1.4.1, BRD v1.4.5 · Depends on: T-3.05
- [x] **T-3.08** `api` Add employee profiles: create, edit, list, view, and delete a profile without an account
  - Rule: BRD v1.4.1, BRD v1.4.5 · Depends on: T-3.07
- [x] **T-3.09** `api` Add user accounts: invite with a role and an email language, change the role, deactivate, activate again
  - Rule: BRD v1.3, BRD v1.4.4, NFR-09 · Depends on: T-3.03, T-3.05, T-3.06, T-3.08
- [x] **T-3.10** `api` Deactivate the account when HR sets an employee to resigned, and change the login email when HR changes the work email
  - Rule: BRD v1.5.6 · Depends on: T-3.09
- [x] **T-3.11** `api` Add the audit log route for Admin
  - Rule: BRD v1.4.4, BRD v1.4.5 · Depends on: T-3.05
- [x] **T-3.12** `api` Add the clean-up job: resigned employees 5 years after the last working day, audit log entries after 2 years
  - Rule: BRD v1.5.6, NFR-19, NFR-20 · Depends on: T-3.04, T-3.09
- [x] **T-3.13** `web` Build the departments screen and the positions screen for HR, each with its menu item
  - Rule: BRD v1.4.1 · Depends on: T-3.07
- [x] **T-3.14** `web` Build the employee list and the employee profile form
  - Rule: BRD v1.4.1, BRD v1.4.5, BRD v1.5.6 · Depends on: T-3.08, T-3.10
- [x] **T-3.15** `web` Build the user accounts screen for Admin: invite, change the role, deactivate, activate again
  - Rule: BRD v1.3, BRD v1.4.4 · Depends on: T-3.09
- [x] **T-3.16** `web` Build the audit log screen for Admin
  - Rule: BRD v1.4.4 · Depends on: T-3.11
- [x] **T-3.17** `docs` Add SES domain verification and SES production access for staging and production to the deploy runbook
  - Rule: BRD v1.5.5 · Depends on: T-3.01
- [x] **T-3.18** `api` Let Admin resend an invitation with a new temporary password
  - Rule: BRD v1.4.4, ADR 0006 · Depends on: T-3.09

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-3.01 | BRD v1.4.1 | HR adds and renames departments and positions; one that an employee still uses cannot be deleted. | HR adds department "Kế toán"; deleting "Kỹ thuật", which 3 employees belong to, is refused with a message. |
| AC-3.02 | BRD v1.4.1 | HR creates an employee profile with employee code, full name, work email, date of birth, gender, phone, address, department, position, start date and contract type, and edits it later; the employee code is unique; HR cannot edit their own profile; a profile without an account can be deleted; Admin sees only names and work emails. | HR creates NV001 Nguyễn Văn An, Kỹ thuật, Lập trình viên, start date 01/03/2027, probation; later changes the contract type to definite term; a second NV001 is refused; HR Chi cannot open their own profile for editing. |
| AC-3.03 | BRD v1.4.4, BRD v1.5.5, NFR-23 | Admin invites a person by email with a role and picks the email language; the person gets an invitation email in that language with a temporary password and logs in with it. | Admin invites `an@emmaworks.store` as Employee in Vietnamese; An receives the email in Vietnamese, logs in and sets a new password. |
| AC-3.04 | BRD v1.3 | An HR or Employee account is linked to exactly one employee profile; an Admin account to none; an email that already has an account cannot be invited again; when HR changes the work email of a profile with an account, the user logs in with the new email. | Inviting An a second time is refused; Admin `owner@emmaworks.store` is invited without a profile; HR changes An's work email to `an.nguyen@gmail.com` and An logs in with it. |
| AC-3.05 | BRD v1.3, NFR-09 | Admin changes a user's role between HR and Employee; the user has the new role's menu within 1 hour. | Admin changes An from Employee to HR at 10:00; by 11:00 An sees "Nhân viên" in the menu. |
| AC-3.06 | BRD v1.4.4, NFR-09 | Admin deactivates an account; the user cannot log in again and loses access within 1 hour. Admin can activate it again, except the account of a resigned employee. Admin cannot deactivate or change the role of their own account. | Admin deactivates Bình at 14:00; Bình's login at 14:05 fails; Bình's open session ends by 15:00; Admin activates Bình again and Bình logs in. Admin cannot deactivate their own account. |
| AC-3.07 | BRD v1.5.6 | HR sets an employee to resigned with a last working day, and the account is deactivated at once. | HR sets An resigned, last working day 30/06/2027, and saves; An cannot log in from then on. |
| AC-3.08 | BRD v1.4.4, NFR-18 | Each change to departments, positions, employee profiles and user accounts is in the audit log with who made it, when, and the old and new values; Admin views it filtered by date and by user, and for an employee profile sees which fields changed but not their values. | HR changes An's position on 05/03/2027; Admin filters the log to that day and sees that HR changed An's position, without the old and new position. |
| AC-3.09 | BRD v1.5.6, NFR-19, NFR-20 | A daily job deletes the data and account of employees whose last working day was more than 5 years ago, and audit log entries older than 2 years. | On 01/07/2032 the job deletes An (last working day 30/06/2027); an entry from 01/07/2030 is deleted on 02/07/2032. |

## Open questions

None.

## Decisions

- Cognito keeps sending its own emails, such as the forgotten password code, but through our SES, set in CDK; every email of the app goes through one SES identity. Reason: least work; SES is needed for the other emails anyway. (Decided by the user before PLANNING, 2026-12-03)
- Invitations are sent by the Mail Service through SES; the API creates the Cognito user with a temporary password it generates and turns off Cognito's own invitation email. Reason: [ADR 0006](../decisions/0006_COGNITO_FOR_AUTH.md).
- To invite an HR or Employee user, Admin picks an employee profile that has no account, then the role and the email language; the invitation goes to the profile's work email. HR creates the profile first. Reason: the login email cannot differ from the profile's work email. (Open question 1)
- Besides full name and work email, the profile has a unique employee code entered by HR, date of birth, gender, phone and address; no personal email. Reason: the user's choice. (Open question 2)
- Contract types are probation, definite term and indefinite term. Reason: Labour Code 2019. (Open question 3)
- Admin picks the language of the invitation email when inviting; it is saved on the account. Reason: the user's choice; NFR-23. (Open question 4)
- Admin can activate a deactivated account again, except the account of a resigned employee. Reason: the user's choice. (Open question 5)
- Admin cannot deactivate or change the role of their own account. Reason: there is always an active Admin. (Open question 6)
- Staging and production both get SES production access, so email reaches any address without verifying each one. Test users on staging use real mailboxes, because `emmaworks.store` has no mail service. Reason: the user's choice; no per-address verification step. (Open question 7)
- On a developer machine the local API uses the staging user pool and SES with the developer's AWS profile; automated tests fake Cognito and SES. Reason: same as phase 2, no second user pool. (Open question 8)
- Departments and positions each have their own menu item and list page for HR, laid out like the employee list. Reason: the user's choice. (Open question 9, HUMAN REVIEW round 2)
- When HR changes the work email of a profile that has an account, the login email changes with it in Cognito. Reason: the login email is the profile's work email. (Open question 10)
- HR cannot edit their own profile; an HR user changes it through a profile change request, like an Employee (phase 4). Reason: the user's choice. (Open question 11)
- For an employee profile change, Admin sees in the audit log who, when, which employee and which fields changed, without the values; the values are still recorded. Reason: Admin sees only names and work emails of employees (BRD v1.4.5). (Open question 12)
- HR can delete a profile that has no account yet; a profile with an account only ends by resignation. Reason: a profile created by mistake can be removed. (Open question 13)
- End-to-end tests of the phase 3 screens answer the API routes with a fake in the browser (`apps/web/e2e/support/fake-api.ts`); the API's rules are covered by its API tests against the database. Reason: the end-to-end tests fake Cognito, so the real API refuses their tokens; no test-only code in the API. (Asked during IMPLEMENTATION)
- The SES identity is in its own stack, `Emmaworks-<Environment>-Email`, deployed and verified before the environment stack. Reason: Cognito takes only a verified SES identity, and a failed deploy would roll back an identity created in the same stack. (DESIGN)
- Admin invites an HR or Employee user through the Employees module (`POST /employees/{id}/account`), which reads the profile's work email and asks Administration to create the account. Reason: HLD C3 lets Employees call Administration, not the other way. (DESIGN)
- An account has three statuses: active, deactivated, and closed when the employee resigns; a closed account cannot be activated again. Reason: Administration knows this without reading employee data. (DESIGN)
- The first Admin of an environment is created by hand: the user in Cognito, the account row in the database ([DEPLOY_RUNBOOK.md H](../DEPLOY_RUNBOOK.md#h-create-the-first-admin)). Reason: the user's choice; no script. (DESIGN)
- Employee and account statuses use the status colors of [DESIGN.md](../../apps/web/docs/DESIGN.md): active as `APPROVED`, deactivated as `REJECTED`, resigned and closed as `CANCELLED`. Reason: the user's choice. (HUMAN REVIEW round 1)
- End-to-end tests may import the generated API types (`core/api/schema.d.ts`) and nothing else of the web app (`eslint.boundaries.mjs`). Reason: the fake API uses the real DTO types instead of copies. (HUMAN REVIEW round 1)
- Sending an invitation again writes an audit log entry, without the password. Reason: Admin sees who sent it and when. (HUMAN REVIEW round 1)
- The invitation dialog only collects the form; the accounts page sends the invitation. Reason: components in `components/` do not call the API (web review checklist). (HUMAN REVIEW round 1)
- The first HR user of an environment is created by hand like the first Admin: the user in Cognito, then a department, a position, the profile and the account in the database ([DEPLOY_RUNBOOK.md H2](../DEPLOY_RUNBOOK.md#h2-create-the-first-hr-user)). Reason: only HR creates profiles and Admin invites only people with a profile, so without an HR user nobody can start; BRD v1.4.5 stays as it is. (HUMAN REVIEW round 2)
- The approved UI mockup of 29/11/2026 is kept as [apps/web/docs/ui-mockup.html](../../apps/web/docs/ui-mockup.html) and linked from DESIGN.md; the web app follows it: sidebar with brand and logout, top bar with the page title and theme toggle, footer, outlined fields, people with initials avatars, lists as cards under 600px, empty states, translated paging and `dd/MM/yyyy` date pickers. Reason: the phase 3 screens, and the shell and login pages of phase 2, did not match the approved design. (HUMAN REVIEW round 2)
- Each kind of email has its own template, an HTML file and a plain text file with the same placeholders in `apps/api/src/common/mail/templates/` (phase 3: `invitation.html`, `invitation.txt`); its texts stay in `mail/i18n/<language>.json`. Later phases add a template for each new email. Reason: the user's choice; [ADR 0013](../decisions/0013_EMAIL_TEMPLATES.md). (HUMAN REVIEW round 2)

## Deviations

- The shell and the login pages of phase 2 were restyled to the approved mockup in this phase. Reason: they did not match it. Accepted by the user at HUMAN REVIEW round 2.
- T-3.18 (resend an invitation) was added after the plan was approved. Reason: a temporary password expires after 7 days, and an invitation email can fail after the account is created. Agreed by the user at DESIGN.
- The tables moved from `public` to the schema `hrms` after the phase was merged (#6, [ADR 0014](../decisions/0014_HRMS_DATABASE_SCHEMA.md)). Reason: the Supabase Data API exposed every table in `public`. Staging's tables were dropped and migrated again.
- The first staging smoke check failed: every API call after login ended in "Không kết nối được máy chủ". Cause: the route `ANY /{proxy+}` sent the browser's CORS preflight to the Cognito authorizer, which answered 401; the bug dated from phase 2. Fixed in #7: the route takes only GET, POST, PATCH and DELETE, and API Gateway answers the preflight.

## Verification

Staging, 2026-12-04, `main` at `a28c70b`: https://hrms-staging.emmaworks.store, API https://api.hrms-staging.emmaworks.store. SES has production access, and `emmaworks.store` is verified with DKIM.

| Check | Result |
| --- | --- |
| E1 `GET /health` | Pass: database `UP` |
| CORS preflight `OPTIONS /employees` from the web origin | Pass: `204` with the CORS headers; `GET /employees` without a token still `401` |
| AC-3.01 HR adds a department and a position | Pass: checked by hand by the user |
| AC-3.02 HR creates an employee profile | Pass: checked by hand by the user |
| AC-3.03 Admin invites the employee; the invitation email arrives; the employee logs in with the temporary password, sets a new one and logs in again | Pass: checked by hand by the user |
| AC-3.01 to AC-3.09 | Pass in the API tests (119) and the end-to-end tests against a faked API (44); AC-3.04 to AC-3.09 not checked by hand on staging |

Findings:

- AC-3.09: the clean-up job first runs at 01:00 Asia/Ho_Chi_Minh on 2026-12-05; its run is not checked yet.
- `emmaworks.store` has no mailbox, so a work email on the domain cannot receive the invitation. Until the company has one, HR enters an address the employee reads.
