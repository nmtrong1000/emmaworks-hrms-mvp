---
phase: 20
status: planned
---

# Phase 20: Profile fields

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the profile misses some fields of the national ID card, and the employee's degrees are only scanned files. This phase adds both to the profile: HR edits them, and the employee asks to change them through a profile change request.

## In Scope

- Place of birth registration and place of residence
- Issue date and issue place on the profile screens
- Degrees with name, school and graduation year
- All of them in profile change requests

## Out of Scope

- Filling them from a scanned document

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

- The profile follows the Căn cước card issued from 1 July 2024: place of birth registration and place of residence instead of hometown and permanent address. Reason: follow the newest card.
- Place of residence is a new field; the existing address stays as the contact address. Reason: the card's value and where the employee can be reached may differ.
- HR edits degrees; the employee sees their own and asks to change them through a profile change request. Reason: same as the other profile fields.

## Verification

None.
