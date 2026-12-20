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
- Forms with a "Scan from file" action: create employee, edit employee, and the contract and appendix forms of BRD v6.5.8.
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
- An HR user cannot change their own employee record or correct their own attendance directly. They submit a request, and a Manager approves it. They can change those of another HR user or of a Manager directly.
- A Manager does not change their own record or attendance directly either: they submit a request and approve it themselves.
- The approver sees the same request details HR sees today.
- New requests are emailed to everyone who can approve them and appear in their pending list (BRD v1.5.5).
- The system must always have at least one active Manager: it refuses to deactivate the last active Manager or change their role. This replaces the same rule for the last active HR user.
- Tech and cost: no new service. No noticeable cost.
