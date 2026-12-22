---
phase: 21
status: planned
---

# Phase 21: Document scan

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

HR fills the employee, contract and appendix forms from a national ID card, a degree, a contract or an appendix, checks the result and saves it.

## Scope

**In:** "Scan national ID" and "Scan degree" on the employee forms, "Scan from file" on the contract and appendix forms, highlighted and blank fields, both values on an edit form when they differ, refusal of an older ID card, of a wrong kind of document and of other file formats.

**Out:** The new profile fields and degrees, storing the scanned file, documents other than these four, reading an ID card issued before 1 July 2024.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- The new profile fields and degrees are a phase of their own, done first; this phase only fills the forms. Reason: the user's choice; the fields are useful without the model.
- Only the Căn cước card issued from 1 July 2024 is read; an older card is refused and HR types its fields. Reason: the user's choice; the profile follows the newest card.
- A national ID card is read from two files, its front and its back. Reason: the issue date and issue place are on the back.
- HR picks the kind of document by the action, "Scan national ID" or "Scan degree", instead of the model guessing it. Reason: the user's choice.
- Files are JPG, PNG or PDF, at most 10 MB; HEIC is refused. Reason: the user's choice; the model does not read HEIC.
- A Claude model on Amazon Bedrock in Singapore reads the documents, called from the API, so they are not sent to the ChatGPT or Claude apps. Haiku 5.5 is tested on real documents at DESIGN and used if accurate enough, otherwise Sonnet 5.5; the choice goes into an ADR. About 0.002 USD (Haiku) to 0.035 USD (Sonnet) for a 5-page document: about 10 USD at most once for the existing employees, then under 1 USD a month. Check against Bedrock prices for Singapore before the ADR.

## Deviations

None.

## Verification

None.
