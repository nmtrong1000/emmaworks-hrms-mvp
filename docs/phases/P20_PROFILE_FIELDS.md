---
phase: 20
status: planned
---

# Phase 20: Profile fields

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

The profile holds what the Căn cước card says and the employee's degrees; HR edits them and the employee asks to change them.

## Scope

**In:** The profile fields place of birth registration and place of residence, the national ID issue date and issue place on the profile screens, degrees with their name, school and graduation year, all of them in profile change requests.

**Out:** Filling them from a scanned document.

## Tasks

None.

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Decisions

- The profile follows the Căn cước card issued from 1 July 2024: place of birth registration and place of residence instead of hometown and permanent address. Reason: the user's choice; follow the newest card.
- Place of residence is a new field; the existing address stays as the contact address. Reason: the card's value and where the employee can be reached may differ.
- HR edits degrees; the employee sees their own and asks to change them through a profile change request. Reason: same as the other profile fields.

## Deviations

None.

## Verification

None.
