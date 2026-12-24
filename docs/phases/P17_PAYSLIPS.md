---
phase: 17
status: planned
---

# Phase 17: Payslips

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today an employee has to ask HR how their pay was calculated. This phase gives each employee their payslip in the app and by email as soon as HR locks the pay period.

## In Scope

- Own payslips in the app
- Payslip as a PDF with a password
- Email with the payslip after the lock
- Corrected payslips sent again after a reopened period is locked

## Out of Scope

- Payroll calculation
- Lock and reopen of a period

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

- Payroll is split into two phases: payroll and payslips. Reason: together they pass the limit of 15 acceptance criteria.
- A library makes the password-protected PDFs, payslips are stored in S3 and sent through SES, at no noticeable cost; the library needs an ADR at DESIGN.

## Verification

None.
