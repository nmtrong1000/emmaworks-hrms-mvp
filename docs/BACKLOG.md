# Backlog

> Requirements agreed for the next BRD version. Not in scope until that BRD is approved.

- A new requirement outside the current BRD goes here.
- A new entry is discussed first: all open questions in one round, each with a recommended answer. The entry is written only after the user agrees, and names the actors, flow, data, rules and edge cases, ready to move into the BRD as is.
- When the next BRD version is approved, `docs/BRD.md` is rewritten in full with the next `version` and a new subsection at the top of its Changelog, and the requirements it took leave this file. Older versions stay in git history.
- Each entry ends with a "Tech and cost" line. When its phase is planned, that line moves to README.md and an ADR.

## AI assistant over MCP

- A separate app is a remote MCP server. HR and employees add it as a connector in ChatGPT or Claude and ask questions about Emmaworks data in plain language. Admin does not use it.
- It only answers questions: it changes nothing in the database and does not read uploaded documents.
- Users sign in with their Emmaworks account. Each tool calls the backend API as that user, so the answer holds only what the user can see on the web (BRD v1.4.5).
- Examples of questions:
  - An employee: how many days they worked this month, their leave balance, the status of their requests, and their estimated pay this month (the payroll calculation on the days so far; needs payroll).
  - HR: the requests waiting for approval (profile changes, attendance corrections, overtime, leave), who is on leave today, and any employee's pay.
- No tool returns the national ID or bank account.
- Tech and cost: a new Lambda behind API Gateway for the MCP server. Sign-in through Cognito with the OAuth flow that MCP requires, which needs an ADR. About 1 USD a month on AWS; the users' ChatGPT or Claude plans are not part of the system cost.
