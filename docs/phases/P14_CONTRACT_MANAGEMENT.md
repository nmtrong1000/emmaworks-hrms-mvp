---
phase: 14
status: planned
---

# Phase 14: Contract management

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today HR keeps contracts on paper, and the system knows only the contract type. This phase lets HR keep every contract and appendix within the limits of the Labour Code, with a reminder before one ends; employees see their own. The contract type and official start date now come from the contract, not the profile.

## In Scope

- Contracts and their history, with contract numbers
- Allowance types, set by Admin
- Salary and allowances, stored encrypted
- Legal limits and their exceptions
- Appendices
- Signed scans, which lock the contract
- Contract type and official start date taken from the contract
- Contract now in effect of existing employees
- End of the contract at resignation
- Own contracts for employees
- Reminders on the dashboard

## Out of Scope

- Company details
- Word templates and contract files
- Payroll calculation
- Reading a contract from a scan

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

- Contracts are a module of their own, not part of Employees.
- The contract type and the official contract start date come from the contracts and are no longer edited on the profile. Reason: one source, so the profile cannot differ from the contract.
- HR picks the job group of a probation contract on the contract, not Admin per position.
- A contract is locked by its signed scan, not from the start. Reason: the record must match the signed paper.
- A new contract closes the one in effect by itself. Reason: no separate step for HR.
- For an existing employee HR enters only the contract in effect, plus the official contract start date and the number of earlier definite-term contracts. Reason: without them annual leave and the definite-term limit would be wrong.
- Allowances are picked from a list of types. Reason: payroll needs to know the type of each one.

## Verification

None.
