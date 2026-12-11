---
version: 1
status: active
date: 2026-11-29
---

# Emmaworks — Business Requirements (BRD)

> What Emmaworks must do and the business rules it follows.

Emmaworks is a small **HRMS** for **one company with fewer than 100 employees in Vietnam**. It replaces the spreadsheets and chat messages that small companies use to keep employee information, track working hours and handle leave requests.

---

## 1. Problem

In a company of 30–100 people:

- Employee information lives in several spreadsheets and is often out of date.
- Attendance is tracked by hand and checked at the end of the month.
- Leave requests come through chat or email, and nobody knows the real remaining balance.

Emmaworks does only these jobs, and does them simply.

## 2. Scope

| Item | Decision |
| --- | --- |
| Tenancy | One company, one deployment (not multi-tenant SaaS) |
| Jurisdiction | Vietnam: Labour Code 2019, Decree 13/2023 and the Personal Data Protection Law 2026 |
| UI language | Vietnamese and English; the user can switch. Vietnamese is the default |
| Time zone | All day boundaries (attendance day, month close, yearly reset) use **Asia/Ho_Chi_Minh** |

**Not included:** payroll (including salary data), recruitment, performance reviews, training, mobile app, check-in location or IP restriction. The monthly timesheet export is enough for the accountant to run payroll in their own tool.

## 3. Users — 3 roles

| Role | Who | What they do |
| --- | --- | --- |
| **Admin** | Company owner or office manager (1–2 people) | Manages user accounts and roles, company settings (public holidays, leave types). System administrator, not an employee |
| **HR** | HR staff (1–3 people) | Manages employee records, departments and shifts, reviews attendance, approves requests, exports monthly reports |
| **Employee** | Every staff member | Views own profile and documents, checks in and out, views own timesheet, requests leave, overtime and corrections |

Rules:

- Each user has exactly **one role**. Changing a role or deactivating a user takes effect within **1 hour**, when the user's login token is renewed.
- Every **HR** and **Employee** account is linked to exactly one employee record. An HR person is also an employee: they check in, request leave and have a balance.
- **Admin accounts have no employee record.** They do not check in, have no attendance, do not request leave and do not see attendance or leave. A person who is both an owner and a working employee uses two accounts.
- Login is by **email and password** only (no Google/Microsoft SSO, no mandatory MFA).
- **Only HR approves requests.** A request from an HR user is approved by another active HR user. When they are the only active HR user, they approve it themselves and the audit log marks it as self-approved. This applies to leave, overtime, attendance corrections and profile changes.

## 4. Modules

| Module | Problem it solves | Why it cannot be left out |
| --- | --- | --- |
| **Employees** | Employee information is spread over several spreadsheets and is often out of date | It is the base of the system: attendance and leave records must belong to an employee |
| **Attendance** | Attendance is tracked by hand and checked only at the end of the month | The monthly timesheet is what the accountant uses to pay salaries |
| **Leave** | Leave requests come through chat or email, and nobody knows the real remaining balance | Approved leave changes the timesheet: a day on leave is not an absence |
| **Administration** | — (supports the other three) | Roles need accounts; Attendance needs working days to find absences; Leave needs public holidays and leave types to count days; sensitive HR data needs an audit log |

### 4.1 Employees
- Employee profile: personal info, contact, department, position, shift, start date, contract type (probation / official / …), status (active / resigned), last working day.
- Departments and positions.
- Upload documents to the profile (contract, ID copy). The employee can view and download their own documents but cannot change them.
- Profile change request: the employee proposes new values for some fields. HR approves (the change is applied at once) or rejects it with a reason.

### 4.2 Attendance
- Check in / check out from the web, from any location.
- Daily attendance list for HR.
- **Attendance correction:** the employee submits a correction request (date, times, reason) and HR approves it. HR can also correct directly with a note.
- **Overtime (OT):** the employee registers OT (date, start, end, reason) and HR approves it.
- Monthly timesheet per employee: working days, days worked, late arrivals, absences, leave days, OT hours.
- Export the monthly timesheet to Excel for the accountant.

### 4.3 Leave
- Leave types set by Admin (for example annual, sick, unpaid). Each type has yearly days, a paid / unpaid flag and an optional attachment.
- The employee submits a leave request; HR approves or rejects it.
- The leave balance updates automatically. An email is sent on submit and on decision.
- Leave calendar: who is off this week.

### 4.4 Administration
- User accounts: invite by email, assign role (Admin / HR / Employee), deactivate.
- Company settings: public holidays and make-up working days, leave types, carry-over rules.
- Audit log: who changed what and when.

### 4.5 Permissions

| Feature | Admin | HR | Employee |
| --- | :---: | :---: | :---: |
| Manage user accounts and roles | ✓ | – | – |
| Company settings (holidays, leave types) | ✓ | – | – |
| Manage shifts and assign them to employees | – | ✓ | – |
| View audit log | ✓ | – | – |
| Create / edit employee profiles, departments, documents | – | ✓ | – |
| View all employees | ✓ (name and email only) | ✓ | – |
| View own profile and documents | – | ✓ | ✓ |
| Request profile change | – | ✓ | ✓ |
| Check in / check out | – | ✓ | ✓ |
| Request attendance correction, register OT | – | ✓ | ✓ |
| View all attendance and leave | – | ✓ | – |
| Correct attendance | – | ✓ | – |
| Request leave | – | ✓ | ✓ |
| Approve / reject requests (leave, OT, corrections, profile changes) | – | ✓¹ | – |
| View leave calendar | – | ✓ | ✓ (name and dates only) |
| Export monthly reports | – | ✓ | – |

¹ Their own requests only when they are the only active HR user.

## 5. Business rules

### 5.1 Working calendar
- The work week is **Monday to Friday**. Saturday and Sunday are rest days.
- **Shifts:** HR defines shifts (name, start time, end time) and assigns **one fixed shift** to each employee. A shift change takes effect from a given date; earlier days keep the old shift.
- **Public holidays:** Admin enters them by hand each year, including Lunar New Year and compensatory days off. Admin can also mark a weekend date as a **make-up working day**.
- A **working day** for an employee is a Monday to Friday that is not a public holiday, plus any make-up working day.
- Assumption: shifts do not cross midnight.

### 5.2 Attendance
- One attendance record per employee per working day. The first check-in and the last check-out of the day count.
- **Late arrival:** check-in after the shift start time. There is no grace period. Early leaving is not tracked.
- **Missing check-out:** the day is marked *incomplete* and is not counted as worked until HR corrects it or approves a correction request. A daily job emails a reminder to the employee.
- **Absence:** a working day with no check-in and no approved leave. With an approved half-day leave, only the other half counts as worked or absent.
- Every correction keeps the original values, who corrected it and the note (audit log).

### 5.3 Overtime
- OT must be registered and approved by HR. Unapproved time after the shift does not count.
- **Counted OT** is the overlap between the approved OT window and the employee's actual check-in to check-out time.
- OT is reported in three groups: **weekday**, **rest day** and **public holiday**. The accountant applies the legal rates (150% / 200% / 300%). Emmaworks does not calculate pay.

### 5.4 Leave
- **Unit:** half day (morning or afternoon). Leave is counted in working days only; weekends and public holidays inside a request are not deducted. For example, Friday to Monday is 2 days.
- **Annual entitlement** (default 12 days, set by Admin) is **granted in full on 1 January**.
- **Mid-year joiners** get a pro-rata entitlement: base days × remaining months (including the joining month) / 12, rounded down to the nearest half day.
- **Seniority:** +1 day for every full 5 years of service, added automatically when the entitlement is granted on 1 January (service counted to 31 December of that year).
- **Probation:** annual leave cannot be used while the contract type is *probation*. The employee can still take unpaid or sick leave.
- **Over balance:** a request larger than the remaining balance of a paid type is allowed. The excess is automatically split off as **unpaid leave**, so the balance never goes negative. The employee sees a warning before submitting.
- **Carry-over:** on 1 January, up to **5 days** of unused annual leave move to the new year and **expire on 30 June**. Carried-over days are used first. Admin can change both values.
- **Cancellation:** the employee can cancel a pending request at any time. They can cancel an approved request **before its start date**, and the days are refunded. After the start date, only HR can cancel.
- **Sick leave:** an attachment (medical certificate) is allowed but not required.
- **Leave calendar:** every employee sees names and dates; HR also sees the leave type.

### 5.5 Notifications (email)
- Invitation to a new user.
- Leave request submitted → the HR users who can approve it. Decision → the requester.
- Profile change request submitted → the HR users who can approve it. Decision → the requester.
- Daily reminder for a missing check-out.

### 5.6 Employee data and privacy
- **Sensitive fields:** national ID (CCCD) number and bank account are **encrypted at column level**. Only HR and the employee can see them. The audit log records changes to these fields with masked values (only the last 4 digits visible). Salary is not stored.
- **Resignation:** HR sets the status to *resigned* with a last working day. The account is **deactivated at once**, when HR saves the status.
- **Retention:** data of a resigned employee is kept for **5 years** after the last working day, then deleted by a scheduled job.
- **Audit log** entries are kept for **2 years**.

### 5.7 Reports and import
- **Monthly Excel export** (format designed by us), one row per employee: working days, days worked, late arrivals, absences, incomplete days, leave days by type (paid / unpaid), OT hours by group.
- **Go-live import** from one Excel template defined by us: departments, positions, employees, opening leave balances. The development team runs it once with a script; there is no import screen.

## 6. Compliance (before go-live)

- Prepare the **impact assessment for transferring personal data abroad**, because the database is hosted by Supabase in Singapore (Decree 13/2023, PDP Law 2026).
- Accept the Supabase **data processing agreement**.
- Inform employees how their personal data is processed.
