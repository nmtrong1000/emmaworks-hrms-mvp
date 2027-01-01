---
version: 20
status: active
date: 2026-12-31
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

**Not included:** paying salaries through a bank, filing tax or insurance, recruitment, performance reviews, training, mobile app, check-in location or IP restriction.

## 3. Users — 4 roles

| Role | Who | What they do |
| --- | --- | --- |
| **Admin** | Company owner or office manager (1–2 people) | Manages user accounts and roles, company settings (company details, departments, positions, shifts, public holidays, leave types, allowance types) and the Word templates of contracts. System administrator, not an employee |
| **HR** | HR staff (1–3 people) | Manages employee records and contracts, assigns shifts, reviews attendance, approves requests, exports monthly reports, runs payroll |
| **Manager** | Director or head of the company (1–2 people) | Everything HR does, for the whole company. Approves every request, those of HR users and their own included |
| **Employee** | Every staff member | Views own profile, contracts and documents, checks in and out, views own timesheet and payslips, requests leave, overtime and corrections |

Rules:

- Each user has exactly **one role**. Changing a role or deactivating a user takes effect within **1 hour**, when the user's login token is renewed.
- Every **HR**, **Manager** and **Employee** account is linked to exactly one employee record. An HR person or a Manager is also an employee: they check in, request leave and have a balance.
- **A Manager has every HR permission**, sensitive and payroll data included. Wherever this document says HR, a Manager can do it too, unless a rule says otherwise. A Manager has no Admin permission.
- **Admin accounts have no employee record.** They do not check in, have no attendance, do not request leave and do not see attendance or leave. A person who is both an owner and a working employee uses two accounts.
- Login is by **email and password** only (no Google/Microsoft SSO, no mandatory MFA).
- **Approval** of leave, overtime, attendance corrections, profile changes and changes to own data:
  - An Employee's request is approved by an HR user or a Manager.
  - An HR user's request is approved by a Manager only. No HR user approves a request of their own or of another HR user.
  - A Manager approves any request, their own included; only a Manager approves the request of a Manager. The audit log marks a Manager's approval of their own request as self-approved.
  - The approver sees the same request details whatever their role.
  - Annual leave that starts today or later needs no approver, whatever the role of the requester (5.4).
- **Own data:** an HR user or a Manager never changes their own data directly, except their phone and address. Every other change is a request with the new values: employee record, shift, documents, attendance, contracts and appendices, number of dependants, insurance salary, added items and other deductions.
  - The change applies when the request is approved, by the approval rules above: an HR user's by a Manager, a Manager's by any Manager, themselves included.
  - **Data of others:** an HR user changes directly only the data of Employees, never that of another HR user or of a Manager. A Manager changes the data of Employees and HR users directly.
- **Opening leave balance and started leave:** these are never requests. An HR user enters the opening leave balance and cancels approved leave after its start date only for Employees; a Manager does it for anyone, themselves included. The audit log records who did it.
- **Last Manager:** the system always has at least one active Manager. It refuses to deactivate the last active Manager, change their role or set them to resigned, until Admin gives another user the role.

## 4. Modules

| Module | Problem it solves | Why it cannot be left out |
| --- | --- | --- |
| **Employees** | Employee information is spread over several spreadsheets and is often out of date | It is the base of the system: attendance and leave records must belong to an employee |
| **Attendance** | Attendance is tracked by hand and checked only at the end of the month | The monthly timesheet is what payroll and the accountant use to pay salaries |
| **Leave** | Leave requests come through chat or email, and nobody knows the real remaining balance | Approved leave changes the timesheet: a day on leave is not an absence |
| **Contracts** | Contracts are Word files made by hand, kept outside the system | The contract decides whether an employee can use annual leave and from when it is counted |
| **Payroll** | Only the accountant can calculate pay, and nobody in the company can check the result | It turns contracts, attendance and leave into pay, and gives each employee a payslip |
| **Administration** | — (supports the other five) | Roles need accounts; Attendance needs working days to find absences; Leave needs public holidays to count days; sensitive HR data needs an audit log |

### 4.1 Employees
- Employee profile: personal info, contact, gender (male or female, as on the national ID), national ID with its issue date and issue place, place of birth registration and place of residence as on the national ID, degrees, department, position, shift, start date, status (active / resigned), last working day, number of dependants and insurance salary (5.9).
- **Degrees:** an employee can have several, each with its name, school and graduation year. HR edits them; the employee sees their own and asks to change them through a profile change request.
- **Scan from file:** HR fills the employee form from the national ID card or a degree instead of typing each field (5.10).
- Departments and positions, set by Admin.
- Upload documents to the profile (ID copy, degrees). Signed copies of contracts belong to Contracts. The employee can view and download their own documents but cannot change them.
- **Changing one's own profile:**
  - Phone and address are saved at once, without approval, also while a request waits. The audit log records the change.
  - Date of birth, gender and the national ID (number, issue date, issue place) change through a profile change request with a picture of both sides of the card.
  - The bank account changes through a profile change request, without a file.
  - Employee code, full name, work email, department, position, shift and start date: an Employee cannot ask to change them. An HR user or a Manager can, and can also ask to change their documents; no picture is needed.
- **Profile change request:** HR compares the new values with the files, then approves (the change is applied at once and the files are kept in the employee's documents) or rejects it with a reason (the files are deleted). An employee has one waiting request at a time; one request can add and delete many documents.

### 4.2 Attendance
- Check in / check out from the web, from any location.
- **Attendance machine import:** HR uploads the file the attendance machine's software exports. People at a site without a machine keep using the web.
- Daily attendance list for HR.
- **Attendance correction:** the employee submits a correction request (date, times, reason) and HR approves it. HR can also correct directly with a note.
- **Overtime (OT):** the employee registers OT (date, start, end, reason) and HR approves it.
- Monthly timesheet per employee: working days of the month and of the employee, public holidays, days worked, late arrivals, absences, incomplete days, leave days, OT hours. HR opens an employee to see each day and correct it.
- Export the monthly timesheet to Excel for the accountant.

### 4.3 Leave
- Every type of leave the company grants, set by Admin (for example annual, sick, unpaid). Each type has its policy: maximum days per request (or none), a paid / unpaid flag, whether it accepts attachments and a color for the leave calendar. Only annual leave has yearly days and a balance; how they are earned (entitlement and carry-over) is set by Admin too. Paid personal leave (Labour Code Art. 115) is one type per event.
- The employee submits a leave request for themselves only, with a reason; HR approves or rejects it, except annual leave that is approved automatically (5.4). A request shows the requester, the leave type, the dates, the reason and its status.
- Each request keeps its decision and its history: who changed its status and when.
- The leave balance updates automatically. Emails follow 5.5.
- Leave calendar: a month with who is off, the public holidays, the make-up working days and the birthdays of employees.

### 4.4 Contracts
- Contracts of each employee: probation, definite term, indefinite term, each with its job title, salary, allowances, appendices and signed copies. HR manages them; the employee views their own and downloads the signed copies but cannot change them.
- Allowance types, set by Admin.
- Word templates, uploaded by Admin. From one, HR gets the contract or appendix file (`.docx`), filled in by the system.
- **Scan from file:** HR fills the contract and appendix forms from the signed paper (5.10).
- The module gives the contract type and the official contract start date of an employee to the other modules. The profile only shows them.

### 4.5 Payroll
- Payroll of each pay period for every employee: gross pay, deductions, net pay and the employer's share. HR compares it with the accountant's result, fixes it and locks the period.
- Payroll settings, set by HR: the cut-off day, and the rates and limits that change with the law.
- Payslip: after the lock, each employee sees their own in the app and gets it by email as a PDF.

### 4.6 Administration
- User accounts: every employee profile with its account. Admin invites an active profile without one, or another Admin by email, assigns the role (Admin / HR / Manager / Employee) and deactivates. HR also invites a person when creating their profile, or later from the profile, always as Employee, and sends the invitation again until the person has logged in.
- Company settings: company details (name, tax code, address, legal representative and their title), departments, positions, shifts, public holidays and make-up working days.
- Audit log: who changed what and when.

### 4.7 Permissions

| Feature | Admin | HR | Manager | Employee |
| --- | :---: | :---: | :---: | :---: |
| Manage user accounts and roles | ✓ | – | – | – |
| Invite an employee, as Employee only | ✓ | ✓² | ✓³ | – |
| Manage company settings (company details, departments, positions, shifts, holidays, leave types, leave policy, allowance types) | ✓ | – | – | – |
| View company settings | ✓ | ✓ | ✓ | – |
| Assign shifts to employees | – | ✓² | ✓³ | – |
| View audit log | ✓ | – | – | – |
| Create / edit employee profiles, documents | – | ✓² | ✓³ | – |
| Manage contract templates | ✓ | – | – | – |
| Create / edit contracts and appendices | – | ✓² | ✓³ | – |
| Download contract and appendix files (`.docx`) | – | ✓ | ✓ | – |
| View own contracts | – | ✓ | ✓ | ✓ |
| View all employees | ✓ (name and email only) | ✓ | ✓ | – |
| View own profile and documents | – | ✓ | ✓ | ✓ |
| Request profile change | – | ✓ | ✓ | ✓ |
| Check in / check out | – | ✓ | ✓ | ✓ |
| Request attendance correction, register OT | – | ✓ | ✓ | ✓ |
| View all attendance and leave | – | ✓ | ✓ | – |
| Correct attendance | – | ✓² | ✓³ | – |
| Import attendance machine files | – | ✓ | ✓ | – |
| Enter opening leave balances | – | ✓⁴ | ✓ | – |
| Request leave | – | ✓ | ✓ | ✓ |
| Approve / reject requests (leave, OT, corrections, profile changes) | – | ✓¹ | ✓ | – |
| View leave calendar | – | ✓ | ✓ | ✓ (names, dates and birthdays, no leave type) |
| Export monthly reports | – | ✓ | ✓ | – |
| Manage payroll settings, calculate, lock and reopen payroll | – | ✓² | ✓³ | – |
| View all payroll and payslips | – | ✓ | ✓ | – |
| View own payslips | – | ✓ | ✓ | ✓ |
| Ask the AI assistant | – | ✓ | ✓ | ✓ |

¹ Only the requests of Employees (3).
² Only for Employees; their own data only through a request (3).
³ Only for Employees and HR users; their own data only through a request (3).
⁴ Only for Employees (3).

### 4.8 AI assistant
- Employees, HR users and Managers connect Emmaworks to their AI app, such as ChatGPT or Claude, and ask questions about Emmaworks data in plain language. It only answers; it changes nothing (5.11).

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
- **Monthly timesheet:** the employee's working days run from their start date to their last working day. It covers the pay period (5.9), not the calendar month. The employee's own daily list covers the same period. The current period counts up to yesterday and is marked provisional. A timesheet is not locked: later corrections change it, but not a locked payroll.
- Every correction keeps the original values, who corrected it and the note (audit log).

### 5.3 Overtime
- OT must be registered and approved by HR. Unapproved time after the shift does not count.
- **Counted OT** is the overlap between the approved OT window and the employee's actual check-in to check-out time.
- OT is reported in three groups: **weekday**, **rest day** and **public holiday**. The monthly total of each group is in hours with two decimals. Payroll applies the legal rates to them.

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
- **Automatic approval:** an annual leave request that starts today or later is approved as soon as it is sent, when it passes the checks of this section. Its history shows that the system approved it. Annual leave that starts on a past day and every other type of leave wait for approval. *Example:* on Monday 2027-08-02 An asks for annual leave on 2027-08-03: approved at once. He asks for 2027-07-30: HR decides.
- **Submission time:** a request can be sent before, during or after the leave. For sudden leave, it can start as far back as the first day of last month; an earlier day is refused. A late request for annual leave of last year takes days off the carry-over, and is refused when they are already used this year.
- **Validation:** the dates of a request are checked before it is accepted: it starts and ends on a working day, does not overlap another pending or approved request and, for annual leave, stays within one calendar year.
- **Public holiday added later:** the days of a request are recalculated, and a new holiday inside it returns to the balance.
- **Resignation:** the remaining balance is settled as the Labour Code requires. Emmaworks shows HR the balance on the last working day, from the full months worked that year. HR works out the pay for it and enters it as an added item of the last payroll.
- **Policy change:** a change applies to entitlements calculated afterwards (new joiners, the next 1 January); entitlements already granted stay. A change to an employee's official contract start date or gender recalculates the current year's entitlement at once.
- **Changes:** a pending request cannot be edited; the employee cancels it and sends a new one. The requester can attach one file, and replace it, until the last day of the request.
- **Cancellation:** the employee can cancel a pending request at any time. They can cancel an approved request **before its start date**, and the days are refunded. After the start date, only HR can cancel; the leave of an HR user or a Manager, only a Manager (3).
- **Sick leave:** an attachment (medical certificate) is allowed but not required. It can be added while the request is pending, and until the last day of the leave once approved.
- **Leave calendar:** every employee sees names and dates; HR also sees the leave type. It has only approved leave, and a resigned employee is not on it, past leave included. It runs from January of last year to December of next year.
- **Birthdays:** the leave calendar shows the birthday of every active employee to everyone, never the year of birth or the age. A birthday on 29 February shows on 28 February in a year without that day.

### 5.5 Notifications (email)
- Invitation to a new user.
- Pending requests → the approvers, at 08:00 (Asia/Ho_Chi_Minh) on every working day of the company calendar. One email per approver with the number of leave, profile change, attendance correction and overtime requests that wait, those of earlier days included. No email when nothing waits; a new request alone sends none.
  - Requests of Employees go to the HR users, or to the Managers when no HR user is active.
  - Requests of HR users and Managers go to the Managers, their own included.
  - *Example:* An sends 100 requests on Friday 2027-03-05: HR users Lan and Mai get one email each on Monday 2027-03-08 at 08:00, Manager Hùng none.
- Decision on a leave or profile change request → the requester. No email when leave is approved automatically.
- Daily reminder for a missing check-out.
- Payslip, as a PDF with a password → the employee, after HR locks the pay period.

### 5.6 Employee data and privacy
- **Sensitive fields:** national ID (CCCD) number, bank account, the salary and allowances of a contract, and payroll data are **encrypted at column level**. Only HR and the employee can see them. The audit log records changes to the national ID and bank account with masked values (only the last 4 digits visible), and changes to salary, allowances and payroll without the amounts.
- **Resignation:** HR sets the status to *resigned* with a last working day. An HR user does it only for Employees; a Manager for anyone, another Manager included, except the last active Manager (3). The account is **deactivated at once**, when HR saves the status. Leave requests after the last working day are cancelled, and the contract in effect ends on that day.
- **Retention:** data of a resigned employee is kept for **5 years** after the last working day, then deleted by a scheduled job.
- **Audit log** entries are kept for **2 years**.

### 5.7 Reports and import
- **Monthly Excel export** (format designed by us), always in Vietnamese and for the whole company, with two sheets that cover the pay period:
  - Summary, one row per employee: working days of the period and of the employee, public holidays, days worked, late arrivals, absences, incomplete days, leave days by type (paid / unpaid), OT hours by group.
  - Days, one row per employee and one column per day, without the days that are empty for every employee: the status with the check-in and check-out times.
- HR cannot export a period while a counted day has a pending correction, overtime or leave request, or a missing check-out.
- **Attendance machine import:**
  - **File:** the Excel (`.xlsx`) or CSV file that the machine vendor's software exports, at most 5 MB. The first sheet is read and its first row holds the column names. Any brand works this way; there is no real-time link to the machine. The file is not stored; the audit log records who imported it, the file name and the number of rows.
  - **Columns:** HR picks the employee code column, then either one date-time column or a date column and a time column. The system remembers the choice for the next import. Times are in Asia/Ho_Chi_Minh.
  - **Employee code:** the code on the machine is the employee code in Emmaworks. Rows whose code matches no employee are skipped and listed with their codes; HR fixes the data and imports again.
  - **Invalid rows:** a row whose date or time cannot be read, or whose date is before the employee's start date, after their last working day or in the future, refuses the whole file. HR sees the list of those rows.
  - **Punches:** the first punch of a day is the check-in, the last is the check-out. A single punch is a check-in, and the day is incomplete (5.2). Status comes from the shifts and the working calendar (5.1, 5.2).
  - **Machine wins:** for each employee and day in the file, its punches replace what the day had: web check-ins, a direct correction by HR, an approved correction request or an earlier import. Importing the same file twice changes nothing. The audit log keeps the replaced values.
  - **Preview:** before saving, HR sees the number of employees and days, the days whose data will be replaced and the skipped rows, then confirms.
  - **Own data:** the own rows of an HR user or a Manager are imported like the others; machine data is not a direct change (3).
  - **Locked payroll:** days in a locked pay period are imported; like a correction, they change the timesheet but not the locked payroll (5.2).
- **Go-live import** from one Excel template defined by us: departments, positions, employees. The development team runs it once with a script; there is no import screen.
- **Opening leave balances:** at go-live, HR enters each employee's remaining annual leave on a screen, carry-over included. HR can change it until the employee's first request. An employee on probation has none.

### 5.8 Contracts
- **Steps:** an employee moves through probation, then definite term, then indefinite term (Labour Code 2019, Art. 20 and 24). Each step has its own contract.
- **Contract:** contract number, type, start date, end date (none for indefinite term), job title, salary and allowances. The workplace of every contract is the company address. The job title is filled in from the position on the profile; a later change of the profile does not change the contract, nor the other way round. An allowance is a type from the list Admin sets, with a monthly amount.
- **Contract number:** made from a pattern, such as `012/2027/HĐLĐ`; HR can change it.
- **Profile:** the contract in effect sets the employee's contract type. The first contract that is not probation sets the official contract start date. Nobody edits these two on the profile.
- **No contract yet:** a new profile has no contract type until HR enters a contract. The employee can check in.
- **Existing employees:** HR enters only the contract now in effect, with the official contract start date (filled in from the profile) and the number of definite-term contracts signed before it. Until then the profile keeps its contract type and official contract start date.
- **Legal limits:** the system refuses a contract that breaks them:
  - A definite-term contract lasts at most 36 months (Art. 20).
  - After one definite-term contract, only one more may be signed; the next one is indefinite term (Art. 20).
  - Probation happens once per job and lasts at most 180, 60 or 30 days, or 6 working days, depending on the job group HR picks on the contract (Art. 24 and 25).
- **Legal exception:** HR can mark a contract as an exception to the definite-term limits, with its reason: older worker, foreign worker or union officer (Art. 149, 151 and 177). The system then does not refuse it.
- **No overlap:** a new contract that starts before the current one ends closes the current one on the day before. For example, probation runs to 30 April and a definite-term contract starts on 15 April: probation ends on 14 April.
- **Signed copy:** after both sides sign on paper, HR uploads a scan of the paper to the contract or appendix. HR can edit or delete it only until then; after that, terms change through an appendix. Deleting a wrong signed copy unlocks it again, and the audit log records it.
- **Appendix:** HR enters the changed terms and the date they apply from: job title, salary, allowances, or any other change as text. An appendix does not change the dates of the contract (Art. 22).
  - Only a contract with a signed copy gets an appendix; before that, HR edits the contract itself.
  - A contract has at most one appendix without a signed copy: HR edits or deletes it, or uploads its signed copy, before adding the next one.
- **Templates:** Admin uploads one Word template per contract type and one for appendices, and can replace them at any time. A template is made once from the company's own form, outside the system, and comes as two files: the Word file, and the list of what goes into each of its blanks.
  - Two files that do not belong together are refused, and so is a template that asks for data the system does not have. Admin can download a trial file filled with made-up data.
- **Contract files:** HR downloads the `.docx` of a contract or appendix that has no signed copy yet, filled in with the company, employee and contract data of that moment, and may edit it before printing.
  - Where data is missing, the dots of the form stay. The file of an appendix holds only the terms it changes.
  - Amounts can be in numbers and in words; a date fills one blank, 01/07/2027, or three: the day, the month and the year.
- **After the end date:** the system never changes the contract type on its own, even though the law does after 30 days of work without a new contract (Art. 20).

### 5.9 Payroll
- **Pay period:** HR sets the cut-off day; the end of the month is the default. Cut-off day 25 means the 26th of last month to the 25th of this month. The cut-off day is 1 to 28 or the end of the month.
- **Change of the cut-off day:** it applies from the current period or a later one; earlier periods keep their dates. The first period after the change starts the day after the one before it ends, so it can be shorter or longer than a month. HR sees its dates before saving. For example, from the end of the month to day 25 from April 2027: April is 1 to 25 April, May is 26 April to 25 May.
- **Who is paid:** every employee with a contract in effect during the period. HR sees a list of the active employees without one.
- **Standard days:** the working days of the period, plus the public holidays on a Monday to Friday.
- **Paid days:** days worked, public holidays on a Monday to Friday, and leave of a type marked as paid, sick leave included. A type marked as unpaid is not paid.
- **Gross pay:** contract salary × paid days / standard days, plus allowances, overtime pay, night pay and added items.
- **Salary change inside a period:** the old salary pays the days before the change and the new salary the days from it.
- **Allowances:** always paid in full, also with unpaid leave or when the employee joins or leaves inside the period. Admin marks each allowance type as taxable or tax-free, with its tax-free limit if any (the part above it is taxable), and as part of the insurance salary or not.
- **Overtime pay:** counted OT (5.3) at 150% on weekdays, 200% on rest days and 300% on public holidays (Labour Code 2019, Art. 98). Hourly pay is the contract salary / standard days / 8 hours.
- **Night pay:** hours worked between 22:00 and 06:00 get 30% more; overtime in those hours gets a further 20% of the daytime rate (Art. 98).
- **Added items and other deductions:** HR enters them for an employee in a period, with a name and an amount: for example a bonus, a 13th-month salary, unused annual leave or a salary advance. HR marks an added item as taxable or tax-free.
- **Insurance:** the employee pays social, health and unemployment insurance (8%, 1.5% and 1%) on the insurance salary, each up to its legal cap. The insurance salary is the contract salary plus the allowances marked as part of it; HR can enter another amount for an employee, which stays when the contract changes.
- **No insurance:** an employee on a probation contract, or without pay for 14 or more working days in the period, pays none (Social Insurance Law 2024, Art. 33).
- **Personal income tax:** the progressive scale on taxable pay after insurance, the personal deduction and the deduction for each dependant. HR enters the number of dependants of each employee. A probation contract under 3 months pays a flat 10% instead, without deductions, when the payment reaches the legal threshold. Overtime pay and night pay within the legal hours are tax-free (Personal Income Tax Law 2025, Art. 4).
- **Net pay:** gross pay minus insurance, personal income tax and other deductions.
- **Employer's share:** the payroll report also shows the employer's insurance and the union fee.
- **Rates and limits:** insurance rates and caps, the union fee, tax brackets, the flat rate and its threshold, and the deductions change with the law. HR sets them with the date they apply from; they are not fixed in code. A period uses those in force on its last day.
- **Dependants and insurance salary of an employee:** HR picks the first period a change applies to, a past one included; it counts for that whole period. The employee sees both but cannot change them.
- **Fixing a result:** HR corrects the source (attendance, leave, contract, settings) and calculates again, or enters an added item or a deduction. Nobody types over a calculated amount.
- **Lock:** HR locks a period after it ends. The system refuses while a day of the period has a pending correction, overtime or leave request, or a missing check-out, and lists them.
- **Reopen:** HR can reopen a locked period to fix an error and lock it again. The audit log records it, and the corrected payslips are sent again.
- **Payslip:** shows paid days and the pay for them, each allowance, overtime pay, night pay, each added item, each insurance, personal income tax, each other deduction and net pay. The PDF password is the last 6 digits of the employee's national ID.
- **Accountant:** the monthly timesheet export stays, so the accountant can still run payroll and HR can compare the two results.

### 5.10 Scan from file
- **Forms:** create employee and edit employee have two actions, "Scan national ID" and "Scan degree". The contract form and the appendix form have one, "Scan from file". HR picks the action, so the system knows the kind of document.
- **Files:** a national ID card takes two files, its front and its back, each an image or a one-page PDF. Any other document takes one file, at most 20 pages. Each file is JPG, PNG or PDF, at most 10 MB; other formats such as HEIC are refused, and HR converts them first.
- **National ID card:** only the Căn cước card issued from 1 July 2024 is read. An older card is refused, and HR types its fields.
- **What each document fills:**
  - National ID card: national ID number, full name, date of birth, gender, place of birth registration, place of residence, issue date, issue place.
  - Degree: one degree with its name, school and graduation year.
  - Labour contract: contract number, type, start date, end date, salary, and the allowances whose name matches an allowance type.
  - Contract appendix: the changed terms and the date they apply from.
- **HR still fills** what is not on the documents: employee code, email, department, position, shift, role, and an allowance that matches no type.
- **Check before saving:** the form fills itself, and nothing is saved until HR checks it and saves it; the usual validation and audit log apply. A field the system is unsure of is highlighted; a field it cannot read stays blank. A file of the wrong kind fills nothing and shows a message.
- **Edit form:** when the document differs from a saved value, the form shows both and HR keeps or replaces each.
- **Not stored:** the file only fills the form. To keep a document on the profile, HR uploads it as in 4.1; a signed copy goes on the contract as in 5.8.

### 5.11 AI assistant
- **Connection:** the user connects Emmaworks to the AI app they use, such as ChatGPT or Claude; any AI app that can connect to an outside service works. It is always on; there is no company setting for it.
- **Sign-in:** the user signs in with their Emmaworks account. Admin cannot. An answer holds only what the user sees on the web (4.7). A deactivated account or a changed role takes effect as on the web (3).
- **Read only:** the assistant changes no data and does not read uploaded documents or signed copies.
- **Never returned:** the national ID and the bank account.
- **Examples of questions:**
  - An employee: their days worked in the current pay period, their leave balance, the status of their requests, and their estimated pay for the current period: the payroll calculation (5.9) on the days so far.
  - HR and Managers: the requests waiting for their approval (profile changes, attendance corrections, overtime, leave), who is on leave today, and the pay of any employee.
- **Audit log:** every question is recorded: who asked, what they asked for (such as a leave balance or pay), about which employee, and when. The answer and its amounts are not recorded.

## 6. Compliance (before go-live)

- Prepare the **impact assessment for transferring personal data abroad**, because the database is hosted by Supabase in Singapore (Decree 13/2023, PDP Law 2026).
- The impact assessment also covers the **AI service that reads scanned documents** (5.10) and the **AI apps** employees connect to the AI assistant, through which its answers pass (5.11).
- Accept the Supabase **data processing agreement**.
- Inform employees how their personal data is processed, including that the AI assistant's answers pass through the AI app they connect.

## Changelog

### Version 20 — 2026-12-31

- **Pay period:** the allowed cut-off days, and the first period after a change. Reason: no day is missed or paid twice.
- **Rates and limits:** a period uses those in force on its last day.
- **Dependants and insurance salary:** each change applies from a period HR picks. The employee sees their own.

### Version 19 — 2026-12-30

- **Annual leave:** a request that starts today or later is approved automatically, for HR users and Managers too. A past day still needs approval. Reason: a request sent afterwards must not remove an absence without HR.

### Version 18 — 2026-12-29

- **Own profile:** phone and address are saved at once, without approval, for HR users and Managers too. A change of the ID card details needs pictures of both sides of the card.
- **Bank account:** a change needs approval but no file. Reason: any picture can be uploaded, so it proves nothing.
- **Documents:** one request can add and delete many documents.

### Version 17 — 2026-12-29

- **Late leave requests:** an employee can ask for leave after the leave day, back to the first day of last month, not only until the start date. HR still approves it.
- **Attachments:** a file can be added to a request as long as it is pending, also after the leave has ended.

### Version 16 — 2026-12-28

- **User accounts:** HR invites the employees they add, always as Employee, without waiting for Admin. Admin still invites, and alone gives the role HR or Manager.

### Version 15 — 2026-12-25

- **Contract templates:** Admin, not HR, uploads the Word templates. A template is made outside the system and uploaded as two files, and Admin checks it with a trial file.
- **Contract files:** HR downloads them only until the contract or appendix is signed. The file of an appendix holds only the terms it changes.
- **Workplace:** a contract or appendix no longer has a workplace of its own; it is the company address.
- **Appendix:** only a signed contract gets one, and only one at a time waits for its signed copy.

### Version 14 — 2026-12-24

- **Contracts:** a contract also holds the job title and the workplace, as the Labour Code requires (Art. 21), and an appendix can change them.
- **Reminders:** the reminders before a contract ends are removed.
- **Probation:** the shortest limit is 6 working days, not 6 days (Labour Code 2019, Art. 25).

### Version 13 — 2026-12-22

- **Emails:** a new request is no longer emailed. Every working day at 08:00 each approver gets one email with the number of requests that wait, attendance correction and overtime included. An Employee's requests go to the Managers only when no HR user is active. Who can approve does not change.

### Version 12 — 2026-12-22

- **Own data:** an HR user or a Manager changes their own data only through a request, except the opening leave balance and the cancellation of started leave, which only a Manager does for them. A Manager approves every request, their own included.
- **Data of others:** an HR user no longer changes the data of another HR user or of a Manager.
- **Resignation:** a Manager can set anyone to resigned, except the last active Manager.

### Version 11 — 2026-12-22

- **AI assistant:** employees, HR users and Managers ask questions about Emmaworks data from an AI app such as ChatGPT or Claude. It answers only what the user sees on the web, changes nothing, and every question is in the audit log.
- **Compliance:** the impact assessment and the notice to employees cover the AI service that reads scanned documents and the AI apps.

### Version 10 — 2026-12-22

- **Scan from file:** HR fills the employee, contract and appendix forms from the national ID card, a degree, a contract or an appendix, then checks and saves.
- **Profile:** new fields from the Căn cước card: place of birth registration and place of residence. The national ID issue date and issue place are listed. Degrees are a list on the profile.

### Version 9 — 2026-12-22

- **Attendance machine import:** HR uploads the file exported by the attendance machine's software. For each employee and day in the file, the machine's punches replace the web check-ins and earlier corrections. The web check-in stays.

### Version 8 — 2026-12-22

- **Manager:** a fourth role with every HR permission, given by Admin. The system always has at least one active Manager.
- **Approval:** an HR user's request is approved by a Manager, no longer by another HR user or by themselves. A Manager approves their own requests, marked as self-approved.
- **Own data:** an HR user does not change their own record, attendance, contracts or payroll data; a Manager does.
- **Emails:** a new request goes to everyone who can approve it, Managers included.

### Version 7 — 2026-12-20

- **Payroll:** a new module. The system calculates gross pay, insurance, personal income tax and net pay for each pay period; HR checks, fixes and locks it.
- **Payslips:** each employee sees their own in the app and gets it by email as a PDF with a password.
- **Pay period:** HR sets the cut-off day. The monthly timesheet and its Excel export now cover the pay period instead of the calendar month.
- **Allowance types:** Admin also marks each as taxable or tax-free and as part of the insurance salary or not.

### Version 6 — 2026-12-20

- **Contracts:** a new module. HR keeps each employee's contracts and appendices with salary, allowances and signed copies, within the limits of the Labour Code, and is reminded before a contract ends.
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
