---
phase: 15
status: planned
---

# Phase 15: Contract files

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR makes a contract or appendix file from a Word template instead of typing it by hand.

## Scope

**In:** Company details in the company settings, set by Admin. In the Contracts module: Word templates uploaded and replaced by HR (one per contract type and one for appendices), filling a template with the company, employee and contract data, `.docx` download for contracts and appendices.

**Out:** Contract records, appendices and signed scans, PDF files, electronic signatures.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- Contract management is split into two phases: contract management and contract files. Reason: together they pass the limit of 15 acceptance criteria.
- A library fills the `.docx` templates and the files are kept in S3, at no noticeable cost; the library needs an ADR at DESIGN.

## Deviations

None.

## Verification

None.
