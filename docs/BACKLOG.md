# Backlog

> Requirements agreed for the next BRD version. Not in scope until that BRD is approved.

- A new requirement outside the current BRD goes here.
- A new entry is discussed first: all open questions in one round, each with a recommended answer. The entry is written only after the user agrees, and names the actors, flow, data, rules and edge cases, ready to move into the BRD as is.
- When the next BRD version is approved, `docs/BRD.md` is rewritten in full with the next `version` and a new subsection at the top of its Changelog, and the requirements it took leave this file. Older versions stay in git history.
- Each entry ends with a "Tech and cost" line. When its phase is planned, that line moves to README.md and an ADR.

## Attendance machine import

- Employees check in on the web or on an attendance machine. People at a construction site have no machine, so the web stays.
- HR uploads the Excel or CSV file that the machine vendor's software exports, and picks the columns for employee code and date-time. Any brand works this way; no real-time link to the machine.
- The employee code on the machine is the employee code in Emmaworks. No new field.
- The first punch of a day is the check-in, the last is the check-out. Status comes from the shifts and working calendar of BRD v1.5.1 and v1.5.2.
- A day with both web and machine data takes the machine data.
- Rows whose employee code matches no employee are skipped. HR sees a list of them with their codes, fixes the data and imports again.
- For each employee and day in a new file, its punches replace those of an earlier import, so importing the same file twice changes nothing.
- Tech and cost: a library that reads Excel and CSV files. No noticeable cost.

## Contract management

- An employee moves through probation, then definite term, then indefinite term (Labour Code 2019, Art. 20 and 24). Each step has its own contract, and the system makes the file.
- Each contract is a record on the employee: contract number, type, start date, end date (none for indefinite term), salary and allowances. Salary and allowances follow the national ID and bank account rule of BRD v1.5.6: encrypted at column level, and only HR and the employee can see them.
- The system makes the contract number from a pattern, such as `012/2027/HĐLĐ`; HR can change it.
- The employee sees their own contracts and appendices and downloads the signed scans; they cannot change them.
- HR uploads a Word template with placeholders, one per contract type and one for appendices, and can replace it without a deploy. The system fills the template with the company, employee and contract data and exports a `.docx`; HR may edit it before printing.
- Admin enters the company details in company settings: name, tax code, address, legal representative and their title.
- After both sides sign on paper, HR uploads the signed scan to that contract record.
- The contract in effect sets the employee's contract type, so the probation rule of BRD v1.5.4 keeps working.
- The system follows the Labour Code and refuses a contract that breaks it:
  - A definite-term contract lasts at most 36 months (Art. 20).
  - After one definite-term contract, only one more may be signed; the next one is indefinite term (Art. 20).
  - Probation happens once per job and lasts at most 180, 60, 30 or 6 days, depending on the job (Art. 24 and 25).
  - HR can mark a contract as a legal exception to the definite-term rules, with its reason: older worker, foreign worker or union officer (Art. 149, 151 and 177). The system then does not refuse it.
- A contract can have appendices, such as a salary change. HR enters the changed terms, the system makes the file from an appendix template the same way, and HR uploads the signed scan to that appendix.
- The dashboard reminds HR of a contract 60, 30 and 7 days before its end date, and keeps reminding after the end date until a new contract is entered. The system does not change the contract type on its own, even though the law turns the contract into the next type after 30 days of work without a new one (Art. 20).
- When an employee resigns, the contract in effect ends on their last working day.
- Existing employees: HR enters the contract now in effect.
- Tech and cost: a library that fills `.docx` templates; templates and generated files in S3. No noticeable cost.

## Payroll

- HR sets the pay period cut-off day in settings; for example, cut-off day 25 means the 26th of last month to the 25th of this month.
- After each pay period, the system calculates payroll for every employee. HR compares it with the accountant's result, fixes it where needed and locks the period.
- HR can reopen a locked period to fix an error and lock it again. The audit log records the reopen, and the corrected payslips are sent again.
- Gross pay: the salary of the contract in effect × paid days / standard working days of the period, plus allowances, overtime pay and night pay. Days and overtime come from attendance, leave and approved overtime requests.
  - Paid days are days worked, paid leave, sick leave and public holidays. Unpaid leave is not paid.
  - When an appendix changes the salary inside a period, the old salary pays the days before the change and the new salary the days from it.
  - Overtime pays 150% on working days, 200% on weekly rest days and 300% on public holidays (Labour Code 2019, Art. 98).
  - Hours worked between 22:00 and 06:00 get at least 30% more; overtime in those hours gets a further 20% of the daytime rate (Art. 98).
- Deductions: the employee's social, health and unemployment insurance (8%, 1.5% and 1%) on the insurance salary up to the legal cap; personal income tax on the progressive scale after the personal and dependant deductions; other deductions such as salary advances.
- Net pay is gross pay minus deductions.
- Insurance rates, caps, tax brackets and deductions change with the law. HR sets them, with the date they apply from; they are not fixed in code.
- HR marks each allowance type as taxable or tax-free, with its legal cap if any.
- The payroll report also shows the employer's share: insurance and the union fee.
- New employee data: number of dependants, and the insurance salary when it differs from the contract salary.
- Payroll data follows the salary rule of contract management: encrypted at column level, and only HR and the employee can see it.
- The payslip shows paid days, pay for those days, each allowance, overtime pay, night pay, each insurance, personal income tax, other deductions and net pay.
- After the lock, each employee sees their payslip in the app and gets it by email as a PDF. The PDF password is the last 6 digits of the employee's national ID.
- The monthly timesheet export stays, so the accountant can still run payroll and HR can compare the two results.
- Tech and cost: a library that makes password-protected PDFs; payslips stored in S3 and sent through SES. No noticeable cost.

## AI assistant over MCP

- A separate app is a remote MCP server. HR and employees add it as a connector in ChatGPT or Claude and ask questions about Emmaworks data in plain language. Admin does not use it.
- It only answers questions: it changes nothing in the database and does not read uploaded documents.
- Users sign in with their Emmaworks account. Each tool calls the backend API as that user, so the answer holds only what the user can see on the web (BRD v1.4.5).
- Examples of questions:
  - An employee: how many days they worked this month, their leave balance, the status of their requests, and their estimated pay this month (the payroll calculation on the days so far; needs payroll).
  - HR: the requests waiting for approval (profile changes, attendance corrections, overtime, leave), who is on leave today, and any employee's pay.
- No tool returns the national ID or bank account.
- Tech and cost: a new Lambda behind API Gateway for the MCP server. Sign-in through Cognito with the OAuth flow that MCP requires, which needs an ADR. About 1 USD a month on AWS; the users' ChatGPT or Claude plans are not part of the system cost.

## Profile entry from scanned documents

- HR fills forms from a document instead of typing each field. Only HR uses it.
- Forms with a "Scan from file" action: create employee, edit employee, and the contract and appendix forms of contract management.
- HR presses "Scan from file" and picks one file: PDF, JPG or PNG, a scan or a phone photo, at most 10 MB and 20 pages. The form fills itself from the document. Nothing is saved until HR checks the form and saves it; the usual validation and audit log apply.
- What each document fills:
  - National ID card: national ID number, full name, date of birth, gender, hometown, permanent address, issue date, issue place.
  - Labour contract: contract number, type, start date, end date, position, salary, allowances.
  - Contract appendix: the changed terms, such as a new salary.
  - Degree: degree name, school, graduation year.
- New profile fields: hometown, national ID issue date and issue place, and degrees (an employee can have several).
- HR still fills what is not on the documents: employee code, email, department, shift and role.
- On an edit form, when the document differs from the saved value, the form shows both and HR keeps or replaces each.
- A field the model is unsure of is highlighted for HR to check; a field it cannot read stays blank for HR to type.
- The file only fills the form and is not stored. To keep a document on the profile, HR uploads it the existing way.
- Tech and cost: a Claude model on Amazon Bedrock, called from the API in the company's AWS account, so documents are not sent to the ChatGPT or Claude apps. The model and the AWS region need an ADR. About 0.035 USD for a 5-page document with Claude Sonnet 5.5, or 0.002 USD with Claude Haiku 5.5: about 10 USD once to enter the existing employees (about 300 documents), then under 1 USD a month. Check against Bedrock prices for Singapore before the ADR.

## Manager role and request approval

- Replaces the rule of BRD v1.3 that HR users approve each other's requests and the only active HR user approves their own.
- A fourth role, **Manager**, is given by Admin and covers the whole company, not one department. Each user still has one role.
- A Manager has every HR permission, in the current BRD and in this backlog, including sensitive and payroll data. A Manager is also an employee with an employee record.
- Approval of leave, overtime, attendance corrections and profile changes:
  - An Employee's request is approved by an HR user or a Manager.
  - An HR user's request is approved by a Manager only. No HR user approves a request of their own or of another HR user.
  - A Manager approves any request, their own included. The audit log marks a Manager's approval of their own request as self-approved.
- An HR user cannot change their own employee record or correct their own attendance directly. They submit a request, and a Manager approves it.
- The approver sees the same request details HR sees today.
- New requests are emailed to everyone who can approve them and appear in their pending list (BRD v1.5.5).
- The system must always have at least one active Manager: it refuses to deactivate the last active Manager or change their role. This replaces the same rule for the last active HR user.
- Tech and cost: no new service. No noticeable cost.
