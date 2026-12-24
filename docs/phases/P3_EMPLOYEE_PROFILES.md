---
phase: 3
status: done
---

# Phase 3: Employee profiles

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the system knows no employees, and each login is created by hand in AWS. This phase lets HR keep employee profiles, departments and positions, and lets Admin invite each person with a role. Accounts are now linked to profiles and close when the employee resigns.

## In Scope

- Departments and positions
- Employee profiles
- Invitation of users by email
- Role change between HR and Employee
- Deactivation and activation of accounts
- Resignation, which closes the account
- Audit log and its screen for Admin
- Deletion of old employee data and audit log entries

## Out of Scope

- Documents
- National ID and bank account
- Profile change requests
- Shifts
- Go-live import

## Tasks

### Database

- [x] **T-3.01**: Store departments, positions and employee profiles. Each profile has one department and one position, and no two profiles share an employee code.
  - Rule: BRD v1.4.1 · Depends on: —
- [x] **T-3.02**: Store user accounts with their role, status and email language. An HR or Employee account belongs to one profile; no two accounts share an email.
  - Rule: BRD v1.3, v1.4.4, NFR-23 · Depends on: T-3.01
- [x] **T-3.03**: Store audit log entries: who, when, what was changed, and the old and new values.
  - Rule: BRD v1.4.4, NFR-18 · Depends on: —

### API

- [x] **T-3.04**: Record every change to departments, positions, profiles and accounts in the audit log. Each entry holds who, when and the old and new values.
  - Rule: BRD v1.4.4, NFR-18 · Depends on: T-3.03
- [x] **T-3.05**: Send the invitation email in the language Admin picks. It holds the login email and a temporary password.
  - Rule: BRD v1.5.5, NFR-23, ADR 0006 · Depends on: T-3.17
- [x] **T-3.06**: Let HR add, rename and delete departments and positions. Deleting one that an employee still uses is refused.
  - Rule: BRD v1.4.1, v1.4.5 · Depends on: T-3.01, T-3.04
- [x] **T-3.07**: Let HR create, edit, list and view employee profiles, and delete one without an account. HR cannot edit their own profile; Admin gets only names and work emails.
  - Rule: BRD v1.4.1, v1.4.5 · Depends on: T-3.06
- [x] **T-3.08**: Let Admin invite a person with a role, change the role between HR and Employee, and deactivate or activate an account. Admin cannot do this to their own account.
  - Rule: BRD v1.3, v1.4.4, NFR-09 · Depends on: T-3.02, T-3.04, T-3.05, T-3.07, T-3.19
- [x] **T-3.09**: Close the account when HR sets an employee to resigned, and change the login email when HR changes the work email. A closed account cannot be activated again.
  - Rule: BRD v1.5.6 · Depends on: T-3.08
- [x] **T-3.10**: Return the audit log to Admin, filtered by date and by user. For an employee profile, Admin gets the names of the changed fields, not their values.
  - Rule: BRD v1.4.4, v1.4.5 · Depends on: T-3.04
- [x] **T-3.11**: Delete old data every day. Employees go with their account 5 years after the last working day, and audit log entries after 2 years.
  - Rule: BRD v1.5.6, NFR-19, NFR-20 · Depends on: T-3.08, T-3.20
- [x] **T-3.12**: Let Admin send an invitation again with a new temporary password. The old one stops working; a user who already set a password gets no new invitation.
  - Rule: BRD v1.4.4, ADR 0006 · Depends on: T-3.08

### Web

- [x] **T-3.13**: Build the screens "Phòng ban" and "Chức vụ" for HR. HR adds, renames and deletes there, and sees how many employees each one has.
  - Rule: BRD v1.4.1 · Depends on: T-3.06
- [x] **T-3.14**: Build the "Nhân viên" list and the profile form. HR searches, creates, edits and sets people to resigned; their own profile is read-only.
  - Rule: BRD v1.4.1, v1.4.5, v1.5.6 · Depends on: T-3.07, T-3.09
- [x] **T-3.15**: Build the "Tài khoản" screen for Admin. Admin invites people, sends an invitation again, changes roles, and deactivates or activates accounts there.
  - Rule: BRD v1.3, v1.4.4 · Depends on: T-3.08
- [x] **T-3.16**: Build the "Nhật ký" screen for Admin. It lists who changed what and when, and filters by date and by user.
  - Rule: BRD v1.4.4 · Depends on: T-3.10

### Infra

- [x] **T-3.17**: Set up email sending from the company domain. The API and the daily job can send email through it.
  - Rule: BRD v1.5.5, ADR 0006 · Depends on: —
- [x] **T-3.18**: Send the login emails of the user pool, such as the forgotten password code, from the company domain too.
  - Rule: ADR 0006 · Depends on: T-3.17
- [x] **T-3.19**: Let the API create, change, disable and delete users of the user pool, and move them between groups.
  - Rule: BRD v1.4.4, ADR 0006 · Depends on: —
- [x] **T-3.20**: Add a function that runs once a day, for the deletion of old data.
  - Rule: BRD v1.5.6, NFR-19, NFR-20 · Depends on: —

### Docs

- [x] **T-3.21**: Add the email setup to the deploy runbook: verifying the company domain and asking AWS to send to any address, for staging and production.
  - Rule: BRD v1.5.5 · Depends on: T-3.17

## Acceptance criteria

### AC-3.01

- **Definition**: HR adds and renames departments and positions; one that an employee still uses cannot be deleted.
- **Rule**: BRD v1.4.1
- **Example**:
  - Given there is no department "Kế toán", when HR adds it under "Phòng ban", then the list shows it with 0 employees.
  - Given 3 employees belong to "Kỹ thuật", when HR deletes it, then HR sees "Không xoá được: vẫn còn nhân viên thuộc phòng ban này." and it stays.
  - Given nobody holds the position "Thực tập sinh", when HR deletes it under "Chức vụ", then it is gone from the list.

### AC-3.02

- **Definition**: HR creates and edits employee profiles, each with its own employee code, and deletes one that has no account; HR cannot edit their own profile.
- **Rule**: BRD v1.4.1
- **Example**:
  - Given no profile has the code NV001, when HR adds NV001 Nguyễn Văn An, "Kỹ thuật", "Lập trình viên", from 2027-03-01, "Thử việc", then he is in the list; HR can change the contract type to "Xác định thời hạn".
  - Given NV001 exists, when HR adds another NV001, then HR sees "Giá trị này đã được dùng." and no profile is added.
  - Given Chi is an HR user, when she opens her own profile, then every field is locked and she sees "Đây là hồ sơ của bạn."
  - Given Bình has no account and An has one, when HR opens both profiles, then only Bình's can be deleted.

### AC-3.03

- **Definition**: Admin invites a person with a role and an email language; the person gets the email in that language and logs in with its temporary password.
- **Rule**: BRD v1.4.4, v1.5.5, NFR-23
- **Example**:
  - Given An has a profile with the work email `an@emmaworks.store` and no account, when Admin invites him as "Nhân viên" in "Tiếng Việt", then An gets an email in Vietnamese with a temporary password.
  - Given An has that email, when he logs in with the temporary password, then he is asked to set a new one and the home page opens.

### AC-3.04

- **Definition**: Each HR or Employee account belongs to one profile and uses its work email to log in; an Admin account has no profile; no email has two accounts.
- **Rule**: BRD v1.3
- **Example**:
  - Given An has an account, when Admin looks for An's profile to invite, then it is not offered.
  - Given `owner@emmaworks.store` has no account, when Admin invites it as "Quản trị", then the account is listed without a profile.
  - Given An has an account, when HR changes his work email to `an.nguyen@gmail.com`, then An logs in with the new email and no longer with the old one.

### AC-3.05

- **Definition**: Admin changes a user's role between HR and Employee; the user has the new role's menu within 1 hour.
- **Rule**: BRD v1.3, NFR-09
- **Example**:
  - Given An is an Employee, when Admin chooses "Đổi thành Nhân sự" for him at 10:00, then An sees "Nhân viên" in his menu by 11:00.

### AC-3.06

- **Definition**: Admin deactivates and activates accounts, except their own and those of resigned employees; a deactivated user cannot log in and loses access within 1 hour.
- **Rule**: BRD v1.4.4, NFR-09
- **Example**:
  - Given Bình is logged in, when Admin chooses "Khoá tài khoản" for him at 14:00, then his next login fails and his open session ends by 15:00.
  - Given Bình is deactivated, when Admin chooses "Mở lại tài khoản", then Bình can log in with his old password.
  - Given An has resigned, when Admin looks at his account, then it is "Đã đóng" and cannot be activated.
  - Given Admin is logged in, when Admin tries to deactivate their own account, then it is not possible.

### AC-3.07

- **Definition**: HR sets an employee to resigned with a last working day, and the account is closed at once.
- **Rule**: BRD v1.5.6
- **Example**:
  - Given An is logged out, when HR clicks "Cho nghỉ việc" on his profile, enters 2027-06-30 and confirms, then he is "Đã nghỉ việc" and his next login fails, even before 2027-06-30.

### AC-3.08

- **Definition**: Every change to departments, positions, profiles and accounts is in the audit log; for a profile, Admin sees which fields changed, not their values.
- **Rule**: BRD v1.4.4, NFR-18
- **Example**:
  - Given HR changed An's position on 2027-03-05, when Admin filters "Nhật ký" to that day, then an entry shows the HR user, the time, An and the field "Chức vụ", without the old and new position.
  - Given HR renamed "Kế toán" to "Tài chính", when Admin opens "Nhật ký", then the entry shows both names.
  - Given both changes, when Admin picks another user under "Người thực hiện", then neither entry is listed.

### AC-3.09

- **Definition**: A daily job deletes the data and account of employees 5 years after their last working day, and audit log entries after 2 years.
- **Rule**: BRD v1.5.6, NFR-19, NFR-20
- **Example**:
  - Given An's last working day was 2027-06-30, when the job runs on 2032-07-01, then his profile and account are gone.
  - Given Bình's last working day was 2027-07-31, when the job runs on 2032-07-01, then his profile is still there.
  - Given an audit log entry of 2030-07-01, when the job runs on 2032-07-02, then the entry is gone.

### AC-3.10

- **Definition**: Admin sees only the names and work emails of employees.
- **Rule**: BRD v1.4.5
- **Example**:
  - Given An has a phone number, an address and a department, when Admin opens "Nhân viên", then the list shows only his name and work email, and his profile does not open.

## Decisions

- Cognito keeps sending its own emails, such as the forgotten password code, but through our SES, set in CDK; every email of the app goes through one SES identity. Reason: least work; SES is needed for the other emails anyway.
- Invitations are sent by the Mail Service through SES; the API creates the Cognito user with a temporary password it generates and turns off Cognito's own invitation email. Reason: [ADR 0006](../decisions/0006_COGNITO_FOR_AUTH.md).
- To invite an HR or Employee user, Admin picks an employee profile that has no account, then the role and the email language; the invitation goes to the profile's work email. HR creates the profile first. Reason: the login email cannot differ from the profile's work email.
- Besides full name and work email, the profile has a unique employee code entered by HR, date of birth, gender, phone and address; no personal email.
- Contract types are probation, definite term and indefinite term. Reason: Labour Code 2019.
- Admin picks the language of the invitation email when inviting; it is saved on the account. Reason: NFR-23.
- Admin can activate a deactivated account again, except the account of a resigned employee.
- Admin cannot deactivate or change the role of their own account. Reason: there is always an active Admin.
- Staging and production both get SES production access, so email reaches any address without verifying each one. Test users on staging use real mailboxes, because `emmaworks.store` has no mail service. Reason: no per-address verification step.
- On a developer machine the local API uses the staging user pool and SES with the developer's AWS profile; automated tests fake Cognito and SES. Reason: no second user pool to deploy and keep.
- Departments and positions each have their own menu item and list page for HR, laid out like the employee list.
- When HR changes the work email of a profile that has an account, the login email changes with it in Cognito. Reason: the login email is the profile's work email.
- HR cannot edit their own profile; an HR user changes it through a profile change request, like an Employee, once those exist.
- For an employee profile change, Admin sees in the audit log who, when, which employee and which fields changed, without the values; the values are still recorded. Reason: Admin sees only names and work emails of employees (BRD v1.4.5).
- HR can delete a profile that has no account yet; a profile with an account only ends by resignation. Reason: a profile created by mistake can be removed.
- End-to-end tests of these screens answer the API routes with a fake in the browser (`apps/web/e2e/support/fake-api.ts`); the API's rules are covered by its API tests against the database. Reason: the end-to-end tests fake Cognito, so the real API refuses their tokens; no test-only code in the API.
- The SES identity is in its own stack, `Emmaworks-<Environment>-Email`, deployed and verified before the environment stack. Reason: Cognito takes only a verified SES identity, and a failed deploy would roll back an identity created in the same stack.
- Admin invites an HR or Employee user through the Employees module (`POST /employees/{id}/account`), which reads the profile's work email and asks Administration to create the account. Reason: HLD C3 lets Employees call Administration, not the other way.
- An account has three statuses: active, deactivated, and closed when the employee resigns; a closed account cannot be activated again. Reason: Administration knows this without reading employee data.
- The first Admin of an environment is created by hand: the user in Cognito, the account row in the database ([DEPLOY_RUNBOOK.md H](../DEPLOY_RUNBOOK.md#h-create-the-first-users)). Reason: no script.
- Employee and account statuses use the status colors of [DESIGN.md](../../apps/web/docs/DESIGN.md): active as `APPROVED`, deactivated as `REJECTED`, resigned and closed as `CANCELLED`.
- End-to-end tests may import the generated API types (`core/api/schema.d.ts`) and nothing else of the web app (`eslint.boundaries.mjs`). Reason: the fake API uses the real DTO types instead of copies.
- Sending an invitation again writes an audit log entry, without the password. Reason: Admin sees who sent it and when.
- The invitation dialog only collects the form; the accounts page sends the invitation. Reason: components in `components/` do not call the API (web review checklist).
- The first HR user of an environment is created by hand like the first Admin: the user in Cognito, then a department, a position, the profile and the account in the database ([DEPLOY_RUNBOOK.md H3](../DEPLOY_RUNBOOK.md#h3-create-the-manager-and-the-hr-user)). Reason: only HR creates profiles and Admin invites only people with a profile, so without an HR user nobody can start; BRD v1.4.5 stays as it is.
- The approved UI mockup of 29/11/2026 is kept as [apps/web/docs/ui-mockup.html](../../apps/web/docs/ui-mockup.html) and linked from DESIGN.md; the web app follows it: sidebar with brand and logout, top bar with the page title and theme toggle, footer, outlined fields, people with initials avatars, lists as cards under 600px, empty states, translated paging and `dd/MM/yyyy` date pickers. Reason: the new screens, the shell and the login pages did not match the approved design.
- Each kind of email has its own template, an HTML file and a plain text file with the same placeholders in `apps/api/src/common/mail/templates/` (`invitation.html`, `invitation.txt`); its texts stay in `mail/i18n/<language>.json`. Each new email adds a template. Reason: [ADR 0013](../decisions/0013_EMAIL_TEMPLATES.md).

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-3.01 | ✅ | HR adds and renames both; deleting a department in use is refused. |
| AC-3.02 | ✅ | HR creates and edits profiles; a second NV001 and a change to their own profile are refused. |
| AC-3.03 | ✅ | The email arrived; the employee logged in with the temporary password, set a new one and logged in again. |
| AC-3.04 | ✅ | One account per profile, Admin without a profile, and login with the new work email. |
| AC-3.05 | ✅ | The user gets the menu of the new role. |
| AC-3.06 | ✅ | A deactivated user cannot log in; an activated one can. Own and resigned accounts are protected. |
| AC-3.07 | ✅ | The employee is resigned and the account closes at once. |
| AC-3.08 | ✅ | Each change is listed; profile changes show only the field names. |
| AC-3.09 | ✅ | Employees past 5 years and entries past 2 years are deleted; newer ones stay. |
| AC-3.10 | ✅ | Admin sees only names and work emails. |
