---
id: adr-0016
status: accepted
date: 2026-12-08
---

# ADR 0016: One date format in every language

## Context

The web app shows dates in Vietnamese and English (BRD v1.2). `docs/conventions/I18N.md` gave each language its own date format (`dd/MM/yyyy` and `dd MMM yyyy`), while the code and `apps/web/docs/DESIGN.md` used `dd/MM/yyyy` in both. A format per language needs code that follows the UI language for every date shown. The API already sends a calendar day as `YYYY-MM-DD` and a moment as an ISO 8601 timestamp.

## Decision

- Every language uses the same formats, written in Angular's date pattern letters:

| Value | Format | Example |
| --- | --- | --- |
| Date | `yyyy-MM-dd` | `2026-12-08` |
| Date and time | `yyyy-MM-dd HH:mm:ss` | `2026-12-08 08:05:09` |

- Any other date or time value takes its part of these two: month `yyyy-MM`, time `HH:mm:ss`.
- Date pickers are typed in and show `yyyy-MM-dd`.
- Times are shown in Asia/Ho_Chi_Minh (`docs/conventions/I18N.md`).
- The web app sets the format and time zone once, as the defaults of Angular's `DatePipe`.

## Alternatives

- **A format per language (`dd/MM/yyyy` and `dd MMM yyyy`):** rejected by the user. Every date needs a pipe that follows the UI language, for no gain in an internal app.
- **`dd/MM/yyyy` in every language:** rejected by the user. English readers may take it for `MM/dd/yyyy`, and it differs from the API's format.

## Consequences

- A date reads the same in both languages and in API responses, and `yyyy-MM-dd` is never read with day and month swapped.
- A calendar day from the API is shown as it is, with no conversion.
- Users who are used to `dd/MM/yyyy` type dates in a new order; the date picker hint shows `yyyy-MM-dd`.
- The pattern letters are `yyyy` and `dd`, not `YYYY` and `DD`: in Angular `YYYY` is the week-based year, which shows the next year for some days at the end of December.
