---
phase: 23
status: planned
---

# Phase 23: AI assistant

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today users open the right screen, or ask HR, to learn about their days, leave or pay. This phase lets employees, HR users and Managers ask in plain language from the AI app they already use. The assistant only answers: it changes nothing and shows no more than the web does.

## In Scope

- Connection from AI apps such as ChatGPT and Claude
- Sign-in with the Emmaworks account
- Questions about own days, leave, requests and pay
- Questions of HR and Managers about approvals, leave and pay
- Estimated pay of the current period
- Audit log of every question

## Out of Scope

- Changing data from the assistant
- Reading uploaded documents or signed copies
- National ID and bank account
- Company setting to turn it off
- Admin access

## Tasks

### Database

None.

### API

None.

### Web

None.

### Infra

None.

### Docs

None.

## Acceptance criteria

None.

## Decisions

- HR users and Managers ask about the pay of any employee, as on the web.
- Any AI app that connects to a remote MCP server with OAuth can use it; it is tested with ChatGPT and Claude. Reason: the MCP standard does not tie the server to one app.
- Every tool call goes into the audit log, without the answer or its amounts. Reason: pay leaves the company through a third-party AI app, so Admin must see who asked about whom.
- It is always on, with no company setting. Reason: a user is blocked by deactivating their account.
- The MCP server is a new Lambda behind API Gateway, at about 1 USD a month on AWS; the users' AI app plans are not part of the system cost. Sign-in goes through Cognito with the OAuth flow that MCP requires; Cognito has no dynamic client registration, so the server needs its own, and the design needs an ADR at DESIGN.

## Verification

None.
