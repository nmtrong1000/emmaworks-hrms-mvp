---
phase: 8
status: done
---

# Phase 8: Leave calendar

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Everyone sees who is off, the public holidays, the make-up working days and the birthdays in one month calendar; HR also sees the leave type.

## Scope

**In:** Leave calendar by month (a grid, one cell per day), the public holidays and make-up working days Admin sets, birthdays of active employees, moving through the months from last year to next year, the full list of a day, a phone layout, the leave type for HR, a color per leave type set by Admin.

**Out:** A week view, a department filter, leave days in the monthly timesheet (phase 10).

## Tasks

- [x] **T-8.05** `api` Add the color of a leave type, set by Admin
  - Rule: BRD v4.4.3 · Depends on: —
- [x] **T-8.01** `api` Add the leave calendar route for a month with approved leave, public holidays and make-up working days, with the leave type for HR only
  - Rule: BRD v3.4.5, v4.5.4, NFR-03 · Depends on: T-8.05
- [x] **T-8.06** `api` Add the birthdays of active employees to the leave calendar route, without the year
  - Rule: BRD v4.4.3, v4.5.4 · Depends on: T-8.01
- [x] **T-8.07** `web` Add the color to the leave type dialog and list for Admin
  - Rule: BRD v4.4.3 · Depends on: T-8.05
- [x] **T-8.02** `web` Build the "Lịch nghỉ" page with the month grid, the buttons to change month, and the full list of a day
  - Rule: BRD v4.4.3, v4.5.4 · Depends on: T-8.01, T-8.06
- [x] **T-8.03** `web` Add the phone layout: dots in the cells and the list of a day that is tapped
  - Rule: BRD v4.4.3, NFR-24 · Depends on: T-8.02
- [x] **T-8.04** `docs` Document the staging checks and record the deployed verification
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-8.01 | BRD v4.4.3, v4.5.4 | The calendar shows each leave as one bar over the days off, cut only at the end of a week and at days that are not working days. | Chi is off from 2027-09-08 to 2027-09-10: one bar "Nghỉ phép / Chi" over three cells. |
| AC-8.02 | BRD v4.4.3, v4.5.4 | Each event has two lines, its kind and its name, and opens nothing. | An is off: "Nghỉ phép" over "An". 2027-09-02: "Ngày lễ" over "Quốc khánh". |
| AC-8.03 | BRD v3.4.5, v3.5.4 | HR sees the leave type by its color, which the legend names; an employee sees neither. | Bình is on sick leave on 2027-09-06: both see "Nghỉ phép" over "Bình"; only Mai (HR) sees the color of "Nghỉ ốm", and reads it in the legend. |
| AC-8.04 | BRD v4.5.4 | Only approved leave of active employees is on the calendar. | Lan's pending request does not show. An cancels an approved request: the bar is gone. HR sets Bình to resigned: all bars of Bình are gone. |
| AC-8.05 | BRD v3.5.1, v4.5.4 | The calendar shows the public holidays and make-up working days Admin sets, with their names; rest days and public holidays inside a request have no bar. | An is off from the afternoon of 2027-09-10 to 2027-09-13: bars on Friday and Monday, none on the weekend. 2027-09-02 shows "Ngày lễ / Quốc khánh". |
| AC-8.06 | BRD v3.2, v4.5.4 | The calendar opens on today in Vietnam time; the user moves through the months of last year, this year and next year, and back to today. | On 2027-09-08 September 2027 opens; the user can move from January 2026 to December 2028. |
| AC-8.07 | BRD v4.4.3 | A day with more events than fit shows two and how many more; opening it lists all of them. | Six people are off on 2027-09-08: two bars and "+4"; opening it lists all six. |
| AC-8.08 | BRD v4.4.3, NFR-24 | On a phone a day with an event has a dot, and tapping the day opens the list of its events. | An taps 2027-09-08 on a 360 px wide phone: a dialog lists the people off that day. |
| AC-8.09 | BRD v4.4.3, v4.5.4 | Everyone sees the birthdays of active employees, without the year of birth or the age. | Bình was born on 1995-09-15: "Sinh nhật / Bình" shows on 2027-09-15. An employee with no date of birth does not show. |
| AC-8.10 | BRD v4.4.3 | Admin picks the color of a leave type, and the calendar of HR uses it. | Admin sets "Nghỉ ốm" to orange: the sick leave of Bình is orange for Mai (HR). |

## Open questions

None.

## Decisions

- The calendar looks like the month view of Google Calendar; each leave is a bar. Reason: the user's choice. (PLANNING)
- There is no week view. Reason: leave has no hours, so a grid by hour stays almost empty, and the month already has the row of this week. (ASK QUESTIONS round 2)
- The calendar opens on the month view. Reason: the user's choice. (ASK QUESTIONS round 1)
- Pending requests are not on the calendar, for HR either. Reason: the user's choice; HR sees them in "Duyệt yêu cầu". (ASK QUESTIONS round 1)
- A cell shows two bars, then "+n" that opens the full list of the day. Reason: the user's choice at HUMAN REVIEW, replacing the three bars of ASK QUESTIONS round 2; a bar has two lines, and the weeks stay short and of the same height.
- HR has no department filter. Reason: the user's choice; few people are off on one day. (ASK QUESTIONS round 2)
- Everyone can see last year, this year and next year, with employees' leave and the public holidays and make-up working days Admin sets. Reason: the user's choice; annual leave can be requested up to next year. (ASK QUESTIONS round 3)
- A resigned employee is not on the calendar, past leave included. Reason: the user's choice. (ASK QUESTIONS round 3)
- A leave is one bar, half days included; the bar does not name the half day. Reason: the user's choice at DESIGN, replacing the answer of round 3.
- Birthdays of active employees are on the calendar for everyone, without the year or the age. Reason: the user's choice at DESIGN.
- Admin picks the color of each leave type. HR sees it on the event; an employee sees one color for all leave, so the type does not show. Reason: the user's choice at DESIGN.
- Every month has the same color legend under the calendar: public holidays, make-up days and birthdays for everyone, with every leave type in use for HR and one color for all leave for an employee. Reason: the user's choice at HUMAN REVIEW; a legend with only the types of the month disappeared in a month without leave.
- An event has two lines, the kind and the name, and a click on it does nothing; only "+n" opens the list of the day. The half days are no longer on the calendar or in its route, and HR reads the leave type from the legend. Reason: the user's choice at HUMAN REVIEW, replacing the details dialog of DESIGN; the dialog had nothing to do in it.
- The color of an event is a strip at its start, as tall as its two lines; the phone cells and the legend keep dots. Reason: the user's choice at HUMAN REVIEW.
- An event is tinted with its color, with the kind in light text and the name in bold. Reason: the user's choice at HUMAN REVIEW; gray bars all looked the same.
- The color of a leave type is stored as a hex code, gray by default, and Admin picks it from 20 preset swatches. Reason: the user's choice at HUMAN REVIEW, replacing the enum of 8 colors of DESIGN; a new preset then needs no migration. The API accepts any hex code; the presets are in the web app.
- On a phone a cell shows dots, and a tap on a day opens its events in a dialog. Reason: a cell about 45 px wide has no room for a name (ASK QUESTIONS round 2); the user's choice at HUMAN REVIEW, replacing a list under the calendar, which was below the screen, so a tap seemed to do nothing.
- The month is a text button, without a border or an icon, that opens a picker of months and years, at the right of the title after "Hôm nay" and between the arrows. Reason: the user's choice at HUMAN REVIEW.

## Deviations

None.

## Verification

- Local checks: lint, formatting, type checks and the api and web builds pass.
- API tests: 539/539. API unit tests: 207/207. Web unit tests: 178/178. End-to-end tests: 220 passed, 8 skipped (made for the other screen size). CI passes on PR #25.
- AC-8.01 to AC-8.10: covered by `apps/api/test/leave-calendar.api-spec.ts` and `apps/web/e2e/leave-calendar.e2e.ts`. A resigned employee leaving the calendar (AC-8.04) was checked by the API tests only.
- Staging, 2026-12-17, `feat/leave-calendar` at `cf91b4f` (PR #25), https://hrms-staging.emmaworks.store:

| Check | Result |
| --- | --- |
| API health | Pass: API and database `UP`. |
| AC-8.01–AC-8.10 smoke checks, in nine steps | Pass: deployed and checked on staging by the user. |
