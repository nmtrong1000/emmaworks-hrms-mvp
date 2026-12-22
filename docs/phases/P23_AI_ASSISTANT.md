---
phase: 23
status: planned
---

# Phase 23: AI assistant

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Employees, HR users and Managers connect Emmaworks to their AI app and ask about their days, leave, requests and pay in plain language.

## Scope

**In:** A remote MCP server as a separate app, sign-in with the Emmaworks account, read-only tools for employees, HR users and Managers that call the API as the user, the estimated pay of the current period, the audit log of every tool call.

**Out:** Tools that change data, reading uploaded documents or signed scans, the national ID and the bank account, a company setting to turn it off, Admin access.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- HR users and Managers ask about the pay of any employee, as on the web. Reason: the user's choice.
- Any AI app that connects to a remote MCP server with OAuth can use it; it is tested with ChatGPT and Claude. Reason: the MCP standard does not tie the server to one app.
- Every tool call goes into the audit log, without the answer or its amounts. Reason: the user's choice; pay leaves the company through a third-party AI app, so Admin must see who asked about whom.
- It is always on, with no company setting. Reason: a user is blocked by deactivating their account.
- The MCP server is a new Lambda behind API Gateway, at about 1 USD a month on AWS; the users' AI app plans are not part of the system cost. Sign-in goes through Cognito with the OAuth flow that MCP requires; Cognito has no dynamic client registration, so the server needs its own, and the design needs an ADR at DESIGN.

## Deviations

None.

## Verification

None.
