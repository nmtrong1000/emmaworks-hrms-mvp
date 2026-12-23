---
phase: 18
status: done
---

# Phase 18: Manager role

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today nobody stands above HR: HR users approve each other's requests, and the only HR user approves their own. This phase adds a Manager, the head of the company, who can do everything HR does and approves every request. HR users can no longer change their own data directly; they send a request to a Manager.

## In Scope

- Manager role with every HR permission, no Admin permission
- Invitation and role change by Admin
- Protection of the last active Manager
- Approval rules by the requester's role, with self-approval by a Manager
- Own profile, shift, documents and attendance changed only through requests
- Direct changes to the data of others, by role
- Opening leave balance and started leave, by role
- Resignation, by role
- Emails to the users who can approve a request
- First Admin, Manager and HR user in the deploy runbook
- First Manager on staging

## Out of Scope

- Requests to change the opening leave balance
- Requests to cancel started leave
- Admin permissions for a Manager
- Managers of one department
- Requests for own contracts and payroll data

## Tasks

### Database

- [x] **T-18.01**: Add Manager to the roles a user account can have. Existing accounts keep their role.
  - Rule: BRD v12.3 · Depends on: —
- [x] **T-18.02**: Store the documents of a profile change request. Each one is a new file to add or an existing document to delete, and belongs to one request.
  - Rule: BRD v12.4.1 · Depends on: —

### API

- [x] **T-18.03**: Accept Manager as a role on every action HR can use. A Manager is refused on every action only Admin has, such as user accounts and the audit log.
  - Rule: BRD v12.3, v12.4.7 · Depends on: T-18.01, T-18.17
- [x] **T-18.04**: Let Admin invite an employee as Manager and change a user's role between Employee, HR and Manager. A change to or from Admin is refused.
  - Rule: BRD v12.3, v12.4.6 · Depends on: T-18.03
- [x] **T-18.05**: Protect the last active Manager. Deactivating them, changing their role or setting them to resigned is refused until another user is an active Manager.
  - Rule: BRD v12.3, v12.5.6 · Depends on: T-18.04
- [x] **T-18.06**: Check the requester's role when a request is approved or rejected. HR decides only Employees' requests, even as the only active HR user; a Manager decides anyone's, their own included.
  - Rule: BRD v12.3, v12.4.7 · Depends on: T-18.03
- [x] **T-18.07**: Check whose data is changed. HR changes and resigns only Employees; a Manager changes Employees and HR users, and resigns anyone; nobody changes their own profile, shift, documents or attendance directly.
  - Rule: BRD v12.3, v12.4.7, v12.5.6 · Depends on: T-18.06
- [x] **T-18.08**: Accept every profile field and the shift in the profile change request of an HR user or a Manager. The profile and the shift change only when a Manager approves.
  - Rule: BRD v12.3, v12.4.1 · Depends on: T-18.06
- [x] **T-18.09**: Accept documents to add and to delete in the same request. Approval adds and deletes them on the profile; rejection or cancellation deletes the proposed files and keeps the old documents.
  - Rule: BRD v12.3, v12.4.1, NFR-12, NFR-13 · Depends on: T-18.02, T-18.08
- [x] **T-18.10**: Check whose opening leave balance is entered and whose started leave is cancelled. A Manager can do both for anyone, themselves included; HR only for Employees.
  - Rule: BRD v12.3, v12.5.4, v12.5.7 · Depends on: T-18.06
- [x] **T-18.11**: Email a new leave or profile change request to every active user who can approve it. The sender gets no email.
  - Rule: BRD v12.5.5, NFR-23 · Depends on: T-18.06, T-18.10

### Web

- [x] **T-18.12**: Show Managers the same menu and screens as HR, without "Tài khoản" and "Nhật ký". The role is shown as "Quản lý" in Vietnamese and "Manager" in English.
  - Rule: BRD v12.3, v12.4.7, NFR-22 · Depends on: T-18.03
- [x] **T-18.13**: Add "Quản lý" to the roles in the invitation and to the row actions under "Tài khoản". Each user is offered only the two roles they do not have.
  - Rule: BRD v12.4.6 · Depends on: T-18.04, T-18.05
- [x] **T-18.14**: Hide the action buttons from users who cannot decide a request or change a profile. The request shows "Chờ Quản lý duyệt"; the profile is read-only and says why.
  - Rule: BRD v12.3 · Depends on: T-18.06, T-18.07
- [x] **T-18.15**: Add every profile field, the shift and the documents to the "Yêu cầu thay đổi" form of HR users and Managers. The approver sees each proposed value and can download the new files.
  - Rule: BRD v12.4.1 · Depends on: T-18.08, T-18.09
- [x] **T-18.16**: Show "Nhập số dư đầu kỳ" and the cancel button on started leave only to users who may use them. HR sees both only for Employees; a Manager for everyone.
  - Rule: BRD v12.5.4, v12.5.7 · Depends on: T-18.10

### Infra

- [x] **T-18.17**: Add the Manager group to the user pool. A user in this group logs in with the Manager role.
  - Rule: BRD v12.3, ADR 0006 · Depends on: —

### Docs

- [x] **T-18.18**: Rewrite section H of the deploy runbook, with step B8 and its links, and add the Manager to the HLD. A new system then starts with one Admin, one Manager and one HR user.
  - Rule: BRD v12.3 · Depends on: T-18.01 to T-18.17

## Acceptance criteria

### AC-18.01

- **Definition**: Admin can invite a new user as Manager, and can change the role of an existing user to Employee, HR or Manager.
- **Rule**: BRD v12.3, v12.4.6
- **Example**:
  - Given Bình has a profile and no account, when Admin invites him under "Tài khoản" with the role "Quản lý", then his account is listed as "Quản lý".
  - Given Hùng is an Employee, when Admin chooses "Đổi thành Quản lý" in his row, then the list shows "Quản lý", and within 1 hour Hùng sees the HR screens in his menu.

### AC-18.02

- **Definition**: A Manager can open and use every screen HR can, and cannot open the screens only Admin has.
- **Rule**: BRD v12.3, v12.4.7
- **Example**:
  - Given Manager Hùng is logged in, when he opens "Bảng công tháng" for January 2027 and clicks "Xuất Excel", then the Excel file downloads.
  - Given Manager Hùng is logged in, when he looks at his menu, then "Tài khoản" and "Nhật ký" are not there; when he opens the address of either, then the home page opens.

### AC-18.03

- **Definition**: When the company has only one active Manager, nobody can deactivate that Manager's account, change their role or mark them as resigned.
- **Rule**: BRD v12.3, v12.5.6
- **Example**:
  - Given Hùng is the only active Manager, when Admin chooses "Đổi thành Nhân sự" or "Khoá tài khoản" in his row, then Admin sees "Đây là Quản lý duy nhất. Hãy giao vai trò Quản lý cho người khác trước." and nothing changes.
  - Given Hùng is the only active Manager, when he is marked as resigned, then it is refused with the same message.
  - Given Admin has made Hoa a Manager, when Admin chooses "Đổi thành Nhân sự" for Hùng, then the list shows Hùng as "Nhân sự".

### AC-18.04

- **Definition**: HR can approve or reject only the requests sent by Employees; a Manager can approve or reject the requests sent by anyone.
- **Rule**: BRD v12.3
- **Example**:
  - Given Employee An, HR user Mai and Manager Hoa each sent a leave request, when HR user Lan opens "Duyệt yêu cầu", then only An's request has the approve and reject buttons.
  - Given the same three requests, when Manager Hùng opens "Duyệt yêu cầu" and approves them, then all three become "Đã duyệt".

### AC-18.05

- **Definition**: A Manager can approve a request they sent themselves, and the audit log records that they approved their own request.
- **Rule**: BRD v12.3
- **Example**:
  - Given Manager Hùng registered overtime for 2027-01-14, when he approves it under "Duyệt yêu cầu", then it becomes "Đã duyệt" and Admin sees "Tự duyệt" on its entry in "Nhật ký".

### AC-18.06

- **Definition**: An HR user can never approve a request they sent themselves, even when no other HR user is active.
- **Rule**: BRD v12.3
- **Example**:
  - Given Mai is the only active HR user and requested leave for 2027-01-18, when she opens "Duyệt yêu cầu", then her request has no approve button.
  - Given the same request, when Manager Hùng approves it, then it becomes "Đã duyệt".

### AC-18.07

- **Definition**: In "Duyệt yêu cầu", HR sees the pending requests of other HR users and of Managers, but without the approve and reject buttons.
- **Rule**: BRD v12.3
- **Example**:
  - Given HR user Mai sent a leave request, when HR user Lan opens "Duyệt yêu cầu", then Mai's request shows "Chờ Quản lý duyệt" and no buttons.

### AC-18.08

- **Definition**: HR can edit the profile, shift, documents and attendance of Employees only; a Manager can edit those of Employees and HR users; nobody can edit their own.
- **Rule**: BRD v12.3, v12.4.7
- **Example**:
  - Given An is an Employee, when HR user Lan changes his shift under "Nhân viên", then the new shift is saved.
  - Given Mai is an HR user and Hùng a Manager, when Lan opens the profile of Mai, of Hùng or her own under "Nhân viên", then every field is locked and there is no save or shift button.
  - Given Mai is an HR user, when Manager Hùng changes her shift, then the new shift is saved.

### AC-18.09

- **Definition**: HR can mark only an Employee as resigned; a Manager can mark an Employee, an HR user or another Manager as resigned.
- **Rule**: BRD v12.5.6
- **Example**:
  - Given An is an Employee, when HR user Lan opens his profile, clicks "Cho nghỉ việc" and confirms, then he is "Đã nghỉ việc".
  - Given Mai is an HR user, when Lan opens her profile, then there is no "Cho nghỉ việc" button.
  - Given Mai is an HR user, when Manager Hùng marks her as resigned with last working day 2027-03-31, then she is "Đã nghỉ việc" and can no longer log in.

### AC-18.10

- **Definition**: To change their own profile or shift, an HR user or a Manager sends a profile change request; the new values are saved only when a Manager approves it.
- **Rule**: BRD v12.3, v12.4.1
- **Example**:
  - Given HR user Mai is on her own profile, when she sends "Yêu cầu thay đổi" with the department "Hành chính" and the 09:00 shift from 2027-03-01, then her profile keeps the old values.
  - Given that request, when Manager Hùng approves it before 2027-03-01, then her department is "Hành chính" and the 09:00 shift starts on 2027-03-01.

### AC-18.11

- **Definition**: To add or delete their own documents, an HR user or a Manager puts them in a profile change request; the documents change only when a Manager approves it.
- **Rule**: BRD v12.3, v12.4.1
- **Example**:
  - Given HR user Mai requested to add her new ID copy and delete the old one, when Manager Hùng approves, then her profile has only the new copy.
  - Given the same request, when Manager Hùng rejects it, then her profile still has only the old copy.

### AC-18.12

- **Definition**: A Manager can enter the remaining annual leave at go-live of anyone, their own included; HR can enter only that of Employees.
- **Rule**: BRD v12.3, v12.5.7
- **Example**:
  - Given nobody has sent a leave request, when Manager Hùng uses "Nhập số dư đầu kỳ" to enter 7.5 days for himself and 6 days for HR user Mai, then both are saved at once.
  - Given the same, when HR user Lan enters 5 days for Employee An, then it is saved.
  - Given the same, when Lan looks at her own annual leave, then there is no "Nhập số dư đầu kỳ" button.

### AC-18.13

- **Definition**: A Manager can cancel the approved leave of anyone after it has started, their own included; HR can cancel only that of Employees.
- **Rule**: BRD v12.3, v12.5.4
- **Example**:
  - Given HR user Mai has approved annual leave from 2027-01-18 to 2027-01-20, when Manager Hùng cancels it on 2027-01-19, then it is "Đã huỷ" and 3 days return to her balance.
  - Given the same leave, when HR user Lan looks at it on 2027-01-19, then there is no cancel button.

### AC-18.14

- **Definition**: When someone sends a leave request or a profile change request, each active user who can approve it gets one email; the sender gets none.
- **Rule**: BRD v12.5.5
- **Example**:
  - Given HR users Lan and Mai and Managers Hùng and Hoa are active, when Employee An requests leave, then all four get one email each.
  - Given the same users, when Mai requests leave, then only Hùng and Hoa get an email.
  - Given the same users, when Hùng requests leave, then only Hoa gets an email.

## Decisions

- An HR user does not change their own contracts, appendices, number of dependants, insurance salary, added items or other deductions directly, and neither does a Manager: each change is a request that a Manager approves, their own included. Reason: one rule for own data.
- An HR user changes directly only the data of Employees; a Manager that of Employees and HR users. Reason: HR must not change a Manager's data.
- A Manager can set anyone to resigned, another Manager included; an HR user only Employees. The last active Manager cannot be set to resigned until Admin gives another user the role.
- The opening leave balance and started leave have no requests: a Manager changes them directly for anyone, themselves included, and HR only for Employees. Reason: leave requests already have their own approval.
- The deploy runbook creates three required first accounts by hand: one Admin, one Manager and one HR user, the last two with an employee record. The Manager then completes the HR user's data in the app, and their own through requests. No migration gives the role. Reason: without a Manager, nobody approves an HR user's request.
- A Manager has exactly the HR permissions, no Admin permission such as the audit log or user accounts.
- The role is shown as "Quản lý" in Vietnamese and "Manager" in English.
- This phase runs before contract management; phase numbers stay. Reason: only a Manager may approve changes to an HR user's contract.
- HR sees the pending requests of HR users and Managers without actions. Reason: HR still knows who will be off.
- A Manager's request is emailed to the other Managers, not to the requester.
- Shift and documents are part of the profile change request, not request types of their own. Reason: it reuses the form, the emails and the approval tab.
- A profile without an account counts as an Employee's. Reason: it has no role yet, and HR must be able to create it.
- One pending profile change request per person stays the limit; it can hold fields, shift and documents together.
- A document proposed in a request that is rejected or cancelled is deleted. Reason: it never became part of the profile.
- Contract type and official contract start date stay on the profile, and in its change request, until contract management.
- A shift request approved after its date starts on the approval day. Reason: past late arrivals do not change.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-18.01 | ✅ | Manager invited; role changed between Employee, HR and Manager, and the menu follows. |
| AC-18.02 | ✅ | Same menu as HR, without the accounts and the audit log. The November timesheet was exported. |
| AC-18.03 | ✅ | Role change, deactivation and resignation of the last Manager are refused. |
| AC-18.04 | ✅ | HR decided only Employees' requests, a Manager everyone's: leave, correction, overtime and profile change. |
| AC-18.05 | ✅ | Own leave, correction and overtime approved. The audit log shows self-approval for leave and overtime. |
| AC-18.06 | ✅ | HR had no approve button on their own requests. |
| AC-18.07 | ✅ | HR saw requests of HR users and Managers without buttons. |
| AC-18.08 | ✅ | Edits saved or refused by role for profile, shift, documents and attendance. |
| AC-18.09 | ✅ | A Manager marked an HR user as resigned; the account closed and login fails. |
| AC-18.10 | ✅ | Department and shift changed only after approval; a rejection changed nothing. |
| AC-18.11 | ✅ | Documents changed only after approval; a rejection changed nothing. |
| AC-18.12 | ✅ | A Manager enters it for anyone, themselves included; HR only for Employees. |
| AC-18.13 | ✅ | Started leave cancelled by role. |
| AC-18.14 | ✅ | The user confirmed that the emails arrive. |
