---
version: 6
status: active
date: 2026-12-20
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

**Not included:** payroll calculation, recruitment, performance reviews, training, mobile app, check-in location or IP restriction. The monthly timesheet export is enough for the accountant to run payroll in their own tool.

## 3. Users — 3 roles

| Role | Who | What they do |
| --- | --- | --- |
| **Admin** | Company owner or office manager (1–2 people) | Manages user accounts and roles, company settings (company details, departments, positions, shifts, public holidays, leave types, allowance types). System administrator, not an employee |
| **HR** | HR staff (1–3 people) | Manages employee records and contracts, assigns shifts, reviews attendance, approves requests, exports monthly reports |
| **Employee** | Every staff member | Views own profile, contracts and documents, checks in and out, views own timesheet, requests leave, overtime and corrections |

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
| **Contracts** | Contracts are Word files made by hand, and nobody is warned before one ends | The contract decides whether an employee can use annual leave and from when it is counted |
| **Administration** | — (supports the other four) | Roles need accounts; Attendance needs working days to find absences; Leave needs public holidays to count days; sensitive HR data needs an audit log |

### 4.1 Employees
- Employee profile: personal info, contact, gender (male or female, as on the national ID), department, position, shift, start date, status (active / resigned), last working day.
- Departments and positions, set by Admin.
- Upload documents to the profile (ID copy, degrees). Contract scans belong to Contracts. The employee can view and download their own documents but cannot change them.
- Profile change request: the employee proposes new values for some fields. HR approves (the change is applied at once) or rejects it with a reason. An HR user can also propose their own start date.

### 4.2 Attendance
- Check in / check out from the web, from any location.
- Daily attendance list for HR.
- **Attendance correction:** the employee submits a correction request (date, times, reason) and HR approves it. HR can also correct directly with a note.
- **Overtime (OT):** the employee registers OT (date, start, end, reason) and HR approves it.
- Monthly timesheet per employee: working days of the month and of the employee, public holidays, days worked, late arrivals, absences, incomplete days, leave days, OT hours. HR opens an employee to see each day and correct it.
- Export the monthly timesheet to Excel for the accountant.

### 4.3 Leave
- Every type of leave the company grants, set by Admin (for example annual, sick, unpaid). Each type has its policy: maximum days per request (or none), a paid / unpaid flag, whether it accepts attachments and a color for the leave calendar. Only annual leave has yearly days and a balance; how they are earned (entitlement and carry-over) is set by Admin too. Paid personal leave (Labour Code Art. 115) is one type per event.
- The employee submits a leave request for themselves only, with a reason; HR approves or rejects it. A request shows the requester, the leave type, the dates, the reason and its status.
- Each request keeps its decision and its history: who changed its status and when.
- The leave balance updates automatically. An email is sent on submit and on decision.
- Leave calendar: a month with who is off, the public holidays, the make-up working days and the birthdays of employees.

### 4.4 Contracts
- Contracts of each employee: probation, definite term, indefinite term, each with its salary, allowances, appendices and signed scans. HR manages them; the employee views their own and downloads the signed scans but cannot change them.
- Allowance types, set by Admin.
- Word templates, uploaded by HR. The system fills one in and makes the contract or appendix file (`.docx`).
- Reminders on the dashboard for HR: contracts about to end or already ended, and active employees without a contract.
- The module gives the contract type and the official contract start date of an employee to the other modules. The profile only shows them.

### 4.5 Administration
- User accounts: every employee profile with its account. Admin invites an active profile without one, or another Admin by email, assigns the role (Admin / HR / Employee) and deactivates.
- Company settings: company details (name, tax code, address, legal representative and their title), departments, positions, shifts, public holidays and make-up working days.
- Audit log: who changed what and when.

### 4.6 Permissions

| Feature | Admin | HR | Employee |
| --- | :---: | :---: | :---: |
| Manage user accounts and roles | ✓ | – | – |
| Manage company settings (company details, departments, positions, shifts, holidays, leave types, leave policy, allowance types) | ✓ | – | – |
| View company settings | ✓ | ✓ | – |
| Assign shifts to employees | – | ✓ | – |
| View audit log | ✓ | – | – |
| Create / edit employee profiles, documents | – | ✓ | – |
| Create / edit contracts and appendices, contract templates | – | ✓ | – |
| View own contracts | – | ✓ | ✓ |
| View all employees | ✓ (name and email only) | ✓ | – |
| View own profile and documents | – | ✓ | ✓ |
| Request profile change | – | ✓ | ✓ |
| Check in / check out | – | ✓ | ✓ |
| Request attendance correction, register OT | – | ✓ | ✓ |
| View all attendance and leave | – | ✓ | – |
| Correct attendance | – | ✓ | – |
| Enter opening leave balances | – | ✓ | – |
| Request leave | – | ✓ | ✓ |
| Approve / reject requests (leave, OT, corrections, profile changes) | – | ✓¹ | – |
| View leave calendar | – | ✓ | ✓ (names, dates and birthdays, no leave type) |
| Export monthly reports | – | ✓ | – |

¹ Their own requests only when they are the only active HR user.

## 5. Business rules

### 5.1 Working calendar
- The work week is **Monday to Friday**. Saturday and Sunday are rest days.
- **Shifts:** Admin defines shifts (name, start time, end time); HR assigns **one fixed shift** to each employee. A shift change takes effect from a given date; earlier days keep the old shift.
- **Public holidays:** Admin enters them by hand each year, including Lunar New Year and compensatory days off. Admin can also mark a weekend date as a **make-up working day**.
- A **working day** for an employee is a Monday to Friday that is not a public holiday, plus any make-up working day.
- Assumption: shifts do not cross midnight.

### 5.2 Attendance
- One attendance record per employee per working day. The first check-in and the last check-out of the day count.
- **Late arrival:** check-in after the shift start time. There is no grace period. A day with approved leave in the morning is never a late arrival. Early leaving is not tracked.
- **Missing check-out:** the day is marked *incomplete* and is not counted as worked until HR corrects it or approves a correction request. A daily job emails a reminder to the employee.
- **Absence:** a working day with no check-in and no approved leave. With an approved half-day leave, only the other half counts as worked or absent.
- **Leave and check-in:** a day with approved full-day leave and a check-in counts as leave, not as worked, and the timesheet flags it. HR cancels the leave if the employee really worked.
- **Rest days and public holidays:** work on them counts only as overtime, never as a day worked.
- **Monthly timesheet:** the employee's working days run from their start date to their last working day. The current month counts up to yesterday and is marked provisional. A month is not locked: later corrections change it.
- Every correction keeps the original values, who corrected it and the note (audit log).

### 5.3 Overtime
- OT must be registered and approved by HR. Unapproved time after the shift does not count.
- **Counted OT** is the overlap between the approved OT window and the employee's actual check-in to check-out time.
- OT is reported in three groups: **weekday**, **rest day** and **public holiday**. The monthly total of each group is in hours with two decimals. The accountant applies the legal rates (150% / 200% / 300%). Emmaworks does not calculate pay.

### 5.4 Leave
- **Unit:** half day (morning or afternoon). Leave is counted in working days only; weekends and public holidays inside a request are not deducted. For example, Friday to Monday is 2 days.
- **Annual entitlement under 1 year of service:** 1 day for each full month worked in the year, granted in full at once: on the official contract start for a new employee, on 1 January otherwise. A month started after its first day does not count; the count starts the next month. For example, an employee whose official contract starts mid-July gets 5 days for August to December.
- **Annual entitlement from 1 full year of service:** a fixed **14 days for men** and **16.5 days for women**, the same for every position. It does not grow with longer service.
- **Service** is counted from the start of the official contract; probation does not count.
- **Recalculation:** the entitlement is recalculated from service on **1 January** each year. The official contract start date is not a recalculation point: an employee with less than 1 year of service on 1 January gets 1 day per month for that whole year.
- **Gender** for the yearly amount is the one on the national ID: male or female.
- **Rehire:** an employee who resigns and comes back gets a new profile and is counted from zero, as a new employee.
- **Rounding:** a pro-rata amount is rounded down to the nearest half day.
- **Policy:** Admin can change the days per month, the two yearly amounts and the carry-over cap.
- **Probation:** annual leave cannot be used while the contract type is *probation* or the employee has no contract. The employee can still take unpaid or sick leave.
- **Within the balance:** an annual leave request cannot be larger than the remaining balance; pending requests count as used. A half day counts as 0.5 day. The employee sends the extra days as a separate unpaid leave request.
- **Carry-over:** on 1 January, up to **6 days** of unused annual leave move to the new year; the rest is lost. Carried-over days **do not expire**, and the total carried never exceeds the cap. A request still pending on 1 January counts as used; if it is later rejected or cancelled, the carry-over is recalculated.
- **Next year:** a request for next year sent before 1 January uses next year's entitlement calculated ahead; the 1 January recalculation confirms it.
- **Submission time:** a request is sent on its start date at the latest. For sudden leave, it can be sent during the leave day. A request is never accepted after the leave day.
- **Validation:** the dates of a request are checked before it is accepted: it starts and ends on a working day, does not overlap another pending or approved request and, for annual leave, stays within one calendar year.
- **Public holiday added later:** the days of a request are recalculated, and a new holiday inside it returns to the balance.
- **Resignation:** the remaining balance is settled as the Labour Code requires. Emmaworks shows HR the balance on the last working day, from the full months worked that year, and does not calculate pay.
- **Policy change:** a change applies to entitlements calculated afterwards (new joiners, the next 1 January); entitlements already granted stay. A change to an employee's official contract start date or gender recalculates the current year's entitlement at once.
- **Changes:** a pending request cannot be edited; the employee cancels it and sends a new one. The requester can attach one file, and replace it, until the last day of the request.
- **Cancellation:** the employee can cancel a pending request at any time. They can cancel an approved request **before its start date**, and the days are refunded. After the start date, only HR can cancel.
- **Sick leave:** an attachment (medical certificate) is allowed but not required.
- **Leave calendar:** every employee sees names and dates; HR also sees the leave type. It has only approved leave, and a resigned employee is not on it, past leave included. It runs from January of last year to December of next year.
- **Birthdays:** the leave calendar shows the birthday of every active employee to everyone, never the year of birth or the age. A birthday on 29 February shows on 28 February in a year without that day.

### 5.5 Notifications (email)
- Invitation to a new user.
- Leave request submitted → the HR users who can approve it. Decision → the requester.
- Profile change request submitted → the HR users who can approve it. Decision → the requester.
- Daily reminder for a missing check-out.

### 5.6 Employee data and privacy
- **Sensitive fields:** national ID (CCCD) number, bank account, and the salary and allowances of a contract are **encrypted at column level**. Only HR and the employee can see them. The audit log records changes to the national ID and bank account with masked values (only the last 4 digits visible), and changes to salary and allowances without the amounts.
- **Resignation:** HR sets the status to *resigned* with a last working day. The account is **deactivated at once**, when HR saves the status. Leave requests after the last working day are cancelled, and the contract in effect ends on that day.
- **Retention:** data of a resigned employee is kept for **5 years** after the last working day, then deleted by a scheduled job.
- **Audit log** entries are kept for **2 years**.

### 5.7 Reports and import
- **Monthly Excel export** (format designed by us), always in Vietnamese and for the whole company, with two sheets:
  - Summary, one row per employee: working days of the month and of the employee, public holidays, days worked, late arrivals, absences, incomplete days, leave days by type (paid / unpaid), OT hours by group.
  - Days, one row per employee and one column per day, without the days that are empty for every employee: the status with the check-in and check-out times.
- HR cannot export a month while a counted day has a pending correction, overtime or leave request, or a missing check-out.
- **Go-live import** from one Excel template defined by us: departments, positions, employees. The development team runs it once with a script; there is no import screen.
- **Opening leave balances:** at go-live, HR enters each employee's remaining annual leave on a screen, carry-over included. HR can change it until the employee's first request. An employee on probation has none.

### 5.8 Contracts
- **Steps:** an employee moves through probation, then definite term, then indefinite term (Labour Code 2019, Art. 20 and 24). Each step has its own contract.
- **Contract:** contract number, type, start date, end date (none for indefinite term), salary and allowances. An allowance is a type from the list Admin sets, with a monthly amount.
- **Contract number:** made from a pattern, such as `012/2027/HĐLĐ`; HR can change it.
- **Profile:** the contract in effect sets the employee's contract type. The first contract that is not probation sets the official contract start date. Nobody edits these two on the profile.
- **No contract yet:** a new profile has no contract type until HR enters a contract. The employee can check in.
- **Existing employees:** HR enters only the contract now in effect, with the official contract start date (filled in from the profile) and the number of definite-term contracts signed before it. Until then the profile keeps its contract type and official contract start date.
- **Legal limits:** the system refuses a contract that breaks them:
  - A definite-term contract lasts at most 36 months (Art. 20).
  - After one definite-term contract, only one more may be signed; the next one is indefinite term (Art. 20).
  - Probation happens once per job and lasts at most 180, 60, 30 or 6 days, depending on the job group HR picks on the contract (Art. 24 and 25).
- **Legal exception:** HR can mark a contract as an exception to the definite-term limits, with its reason: older worker, foreign worker or union officer (Art. 149, 151 and 177). The system then does not refuse it.
- **No overlap:** a new contract that starts before the current one ends closes the current one on the day before. For example, probation runs to 30 April and a definite-term contract starts on 15 April: probation ends on 14 April.
- **Signed scan:** after both sides sign on paper, HR uploads the scan to the contract or appendix. HR can edit or delete it only until then; after that, terms change through an appendix. Deleting a wrong scan unlocks it again, and the audit log records it.
- **Appendix:** HR enters the changed terms, such as a new salary, and the date they apply from. An appendix does not change the dates of the contract (Art. 22).
- **Templates:** HR uploads one Word template with placeholders per contract type and one for appendices, and can replace them at any time. The system fills in the company, employee and contract data; HR may edit the `.docx` before printing.
- **Reminder:** the dashboard reminds HR of a contract 60, 30 and 7 days before its end date, and keeps reminding after it until a new contract is entered. The system never changes the contract type on its own, even though the law does after 30 days of work without a new contract (Art. 20).

## 6. Compliance (before go-live)

- Prepare the **impact assessment for transferring personal data abroad**, because the database is hosted by Supabase in Singapore (Decree 13/2023, PDP Law 2026).
- Accept the Supabase **data processing agreement**.
- Inform employees how their personal data is processed.

## Changelog

### Version 6 — 2026-12-20

- **Contracts:** a new module. HR keeps each employee's contracts and appendices with salary, allowances and signed scans, within the limits of the Labour Code, and is reminded before a contract ends.
- **Contract files:** made as `.docx` from the Word templates HR uploads, with the company details Admin sets.
- **Profile:** the contract type and the official contract start date come from the contracts; nobody edits them, and an HR user no longer asks to change their own. An employee without a contract cannot use annual leave.
- **Salary and allowances:** now stored, encrypted. Payroll calculation stays out of scope.

### Version 5 — 2026-12-17

- **Monthly timesheet:** shows the working days of the month next to those of the employee, public holidays and each day of an employee. The current month is provisional and counts up to yesterday.
- **Attendance:** a day with approved leave in the morning is not a late arrival. Full-day leave wins over a check-in. Work on a rest day or public holiday is only overtime.
- **Excel export:** has a second sheet with the days, is always in Vietnamese, and waits for pending requests and missing check-outs.

### Version 4 — 2026-12-17

- **Leave calendar:** shows a month instead of "who is off this week", from January of last year to December of next year, with public holidays and make-up working days. Only approved leave of active employees is on it.
- **Birthdays:** the leave calendar shows the birthdays of active employees to everyone, without the year.
- **Leave types:** each has a color, set by Admin.

### Version 3 — 2026-12-16

- **Company settings:** Admin sets departments, positions and shifts, as well as public holidays and leave types. HR views them, picks them on a profile and still assigns shifts to employees.
- **User accounts:** Admin sees every active employee profile with its account, and invites a profile that has none from there.

### Version 2 — 2026-12-15

- **Annual leave:** 1 day per full month under 1 year of service, then 14 days for men and 16.5 days for women, counted from the official contract start. Replaces 12 days a year with 1 more day every 5 years.
- **Balance:** a request over the balance is refused, not split into unpaid leave. Carry-over is 6 days that do not expire, not 5 days that expire on 30 June.
- **Leave types:** each has a maximum of days per request instead of yearly days; only annual leave has a balance.
- **Opening balances:** HR enters them on a screen instead of the go-live import.
- **Profile:** gender is required, male or female; the official contract start date is new. An HR user can ask to change their own contract through a profile change request.
- **Resignation:** leave requests after the last working day are cancelled.

### Version 1 — 2026-11-29

- First version. Its full text is in git history: `git show 8bda230:docs/BRD.md`.
