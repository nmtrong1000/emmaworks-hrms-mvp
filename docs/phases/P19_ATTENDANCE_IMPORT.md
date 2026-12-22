---
phase: 19
status: planned
---

# Phase 19: Attendance import

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR loads the attendance machine's export file, checks the preview and saves it; the machine's punches become the attendance of those days.

## Scope

**In:** Upload of the machine's Excel or CSV file, choice of columns remembered for the next import, matching by employee code, the list of skipped codes, refusal of a file with invalid rows, first and last punch of a day, machine data replacing web check-ins and corrections, preview and confirmation, audit log of each import.

**Out:** A real-time link to the machine, storing the uploaded file.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- HR picks one date-time column or a date column and a time column, and the system remembers the choice. Reason: vendors export either form. (Decided by the user before PLANNING, 2026-12-22)
- A single punch is a check-in and the day is incomplete. Reason: same as a missing web check-out. (Decided by the user before PLANNING, 2026-12-22)
- Machine data replaces a day already corrected by HR or by an approved correction request. Reason: the user's choice; the machine is the source of truth. (Decided by the user before PLANNING, 2026-12-22)
- Days in a locked pay period are imported and the locked payroll stays as it is. Reason: same as a correction. (Decided by the user before PLANNING, 2026-12-22)
- An HR user's own rows are imported. Reason: machine data is not a direct change by HR; the audit log records the import. (Decided by the user before PLANNING, 2026-12-22)
- The file is at most 5 MB and is not stored. Reason: the audit log is enough. (Decided by the user before PLANNING, 2026-12-22)
- A row with an invalid date or time refuses the whole file, while a row with an unknown employee code is only skipped. Reason: the user's choice; a bad date means a bad export, an unknown code means data to fix in Emmaworks. (Decided by the user before PLANNING, 2026-12-22)
- HR sees a preview and confirms before anything is saved. Reason: the import can replace corrected days. (Decided by the user before PLANNING, 2026-12-22)
- A library reads the Excel and CSV files, at no noticeable cost; the library needs an ADR at DESIGN. (Decided by the user before PLANNING, 2026-12-22)

## Deviations

None.

## Verification

None.
