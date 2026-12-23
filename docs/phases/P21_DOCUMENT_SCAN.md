---
phase: 21
status: planned
---

# Phase 21: Document scan

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today HR types every field of an ID card, a degree or a contract into the forms by hand. This phase fills the employee, contract and appendix forms from the document itself. HR checks the result and saves it; nothing is saved before that.

## In Scope

- Scan of a national ID card and of a degree
- Scan of a contract and of an appendix
- Highlighted fields when the system is unsure
- Blank fields when it cannot read them
- Both values on an edit form when they differ
- Refusal of an older ID card
- Refusal of a wrong kind of document
- Refusal of other file formats

## Out of Scope

- New profile fields and degrees
- Storing the scanned file
- Documents other than these four
- ID cards issued before 1 July 2024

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

- The new profile fields and degrees are a phase of their own, done first; this phase only fills the forms. Reason: the fields are useful without the model.
- Only the Căn cước card issued from 1 July 2024 is read; an older card is refused and HR types its fields. Reason: the profile follows the newest card.
- A national ID card is read from two files, its front and its back. Reason: the issue date and issue place are on the back.
- HR picks the kind of document by the action, "Scan national ID" or "Scan degree", instead of the model guessing it.
- Files are JPG, PNG or PDF, at most 10 MB; HEIC is refused. Reason: the model does not read HEIC.
- A Claude model on Amazon Bedrock in Singapore reads the documents, called from the API, so they are not sent to the ChatGPT or Claude apps. Haiku 5.5 is tested on real documents at DESIGN and used if accurate enough, otherwise Sonnet 5.5; the choice goes into an ADR. About 0.002 USD (Haiku) to 0.035 USD (Sonnet) for a 5-page document: about 10 USD at most once for the existing employees, then under 1 USD a month. Check against Bedrock prices for Singapore before the ADR.

## Verification

None.
