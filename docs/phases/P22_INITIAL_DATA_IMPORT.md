---
phase: 22
status: planned
---

# Phase 22: Initial data import

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today the company's departments, positions and employees are in Excel, not in the system. This phase loads them once from an Excel template, so HR does not type every profile at go-live.

## In Scope

- Excel template with every profile field
- One-time import of departments, positions and employees
- Trial run on staging

## Out of Scope

- Import screen
- Opening leave balances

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

- Runs after the document scan. Reason: the template then holds every profile field.

## Verification

None.
