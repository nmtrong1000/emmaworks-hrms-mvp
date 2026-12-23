---
phase: 19
status: planned
---

# Phase 19: Attendance import

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the attendance machine's data stays outside the system, so those employees also have to check in on the web. This phase lets HR upload the machine's file, check a preview and save it. The machine's punches then replace what those days had, web check-ins and corrections included.

## In Scope

- Upload of the machine's Excel or CSV file
- Choice of columns, remembered for the next import
- Matching by employee code, with a list of skipped codes
- Refusal of a file with invalid rows
- First and last punch as check-in and check-out
- Machine data replacing web check-ins and corrections
- Preview and confirmation
- Audit log of each import

## Out of Scope

- Real-time link to the machine
- Storing the uploaded file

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

- HR picks one date-time column or a date column and a time column, and the system remembers the choice. Reason: vendors export either form.
- A single punch is a check-in and the day is incomplete. Reason: same as a missing web check-out.
- Machine data replaces a day already corrected by HR or by an approved correction request. Reason: the machine is the source of truth.
- Days in a locked pay period are imported and the locked payroll stays as it is. Reason: same as a correction.
- An HR user's own rows are imported. Reason: machine data is not a direct change by HR; the audit log records the import.
- The file is at most 5 MB and is not stored. Reason: the audit log is enough.
- A row with an invalid date or time refuses the whole file, while a row with an unknown employee code is only skipped. Reason: a bad date means a bad export, an unknown code means data to fix in Emmaworks.
- HR sees a preview and confirms before anything is saved. Reason: the import can replace corrected days.
- A library reads the Excel and CSV files, at no noticeable cost; the library needs an ADR at DESIGN.

## Verification

None.
