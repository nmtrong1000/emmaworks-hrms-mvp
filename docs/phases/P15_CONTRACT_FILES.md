---
phase: 15
status: planned
---

# Phase 15: Contract files

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today HR types every contract and appendix by hand in Word. This phase lets HR make the file from a Word template that the system fills with the company, employee and contract data.

## In Scope

- Company details in the company settings, set by Admin
- Word template per contract type, and one for appendices
- Upload and replacement of templates by HR
- Contract and appendix files made from a template
- Download of the files as `.docx`

## Out of Scope

- Contract records, appendices and signed copies
- PDF files
- Electronic signatures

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

- The workplace of a contract comes from the company address and replaces the temporary one stored now. Whether each contract still keeps its own is decided at DESIGN, with BRD v14.5.8.
- Contract management is split into two phases: contract management and contract files. Reason: together they pass the limit of 15 acceptance criteria.
- A library fills the `.docx` templates and the files are kept in S3, at no noticeable cost; the library needs an ADR at DESIGN.

## Verification

None.
