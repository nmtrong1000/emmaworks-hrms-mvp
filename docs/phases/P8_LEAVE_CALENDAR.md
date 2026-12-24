---
phase: 8
status: done
---

# Phase 8: Leave calendar

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today nobody can see at a glance who is off on a day. This phase gives everyone one month calendar with the people on leave, the public holidays, the make-up working days and the birthdays. HR also sees the type of each leave by its color.

## In Scope

- Month calendar with one bar per approved leave
- Public holidays and make-up working days
- Birthdays of active employees
- Months from last year to next year
- Full list of a day
- Phone layout
- Leave type by color, for HR only
- Color of a leave type, set by Admin

## Out of Scope

- Week view
- Department filter
- Leave days in the monthly timesheet

## Tasks

### Database

- [x] **T-8.01**: Add a color to each leave type. The types that exist already get different colors; a new one starts gray.
  - Rule: BRD v4.4.3 · Depends on: —

### API

- [x] **T-8.02**: Let Admin set the color of a leave type when adding or changing it.
  - Rule: BRD v4.4.3 · Depends on: T-8.01
- [x] **T-8.03**: Return the approved leave, public holidays and make-up working days of a month to every user. Only HR gets the type of each leave.
  - Rule: BRD v3.4.5, v4.5.4, NFR-03 · Depends on: T-8.02
- [x] **T-8.04**: Add the birthdays of active employees to the month, without the year of birth.
  - Rule: BRD v4.4.3, v4.5.4 · Depends on: T-8.03

### Web

- [x] **T-8.05**: Add the color to the leave type dialog and list. Admin picks it from 20 colors.
  - Rule: BRD v4.4.3 · Depends on: T-8.02
- [x] **T-8.06**: Build the "Lịch nghỉ" page with the month grid and the color legend. Users change the month with buttons and open the full list of a day.
  - Rule: BRD v4.4.3, v4.5.4 · Depends on: T-8.03, T-8.04
- [x] **T-8.07**: Add the phone layout of the calendar. A day with events shows dots, and tapping it opens the list of its events.
  - Rule: BRD v4.4.3, NFR-24 · Depends on: T-8.06

### Infra

None.

### Docs

- [x] **T-8.08**: Write the staging checks of the phase, one for each acceptance criterion, and record their results under Verification.
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

### AC-8.01

- **Definition**: The calendar shows each leave as one bar over the days off, cut only at the end of a week and at days that are not working days.
- **Rule**: BRD v4.4.3, v4.5.4
- **Example**:
  - Given Chi has approved leave from 2027-09-08 to 2027-09-10, when An opens "Lịch nghỉ" for September 2027, then one bar "Nghỉ phép / Chi" covers the three days.

### AC-8.02

- **Definition**: Each event has two lines, its kind and its name, and opens nothing.
- **Rule**: BRD v4.4.3, v4.5.4
- **Example**:
  - Given An is off on 2027-09-08, when a user looks at that day, then it shows "Nghỉ phép" over "An"; a click on it does nothing.
  - Given 2027-09-02 is a public holiday, when a user looks at that day, then it shows "Ngày lễ" over "Quốc khánh".

### AC-8.03

- **Definition**: HR sees the leave type by its color, which the legend names; an employee sees neither.
- **Rule**: BRD v3.4.5, v3.5.4
- **Example**:
  - Given Bình is on sick leave on 2027-09-06, when HR user Mai opens the calendar, then his bar has the color that "Ghi chú màu" names "Nghỉ ốm".
  - Given the same leave, when Employee An opens the calendar, then the bar has the one color of all leave and "Nghỉ ốm" is nowhere on the page.

### AC-8.04

- **Definition**: Only approved leave of active employees is on the calendar.
- **Rule**: BRD v4.5.4
- **Example**:
  - Given Lan has a pending request, when a user opens the calendar, then Lan is not on it.
  - Given An has approved leave next week, when he cancels it, then his bar is gone.
  - Given Bình has past and future leave, when HR sets him to resigned, then all his bars are gone.

### AC-8.05

- **Definition**: The calendar shows the public holidays and make-up working days Admin sets; rest days and public holidays inside a request have no bar.
- **Rule**: BRD v3.5.1, v4.5.4
- **Example**:
  - Given Admin set 2027-09-02 as "Quốc khánh", when a user opens September 2027, then that day shows "Ngày lễ / Quốc khánh".
  - Given An is off from Friday 2027-09-10 to Monday 2027-09-13, when a user looks at those days, then Friday and Monday have a bar and the weekend has none.

### AC-8.06

- **Definition**: The calendar opens on today in Vietnam time; the user moves through the months of last year, this year and next year, and back to today.
- **Rule**: BRD v3.2, v4.5.4
- **Example**:
  - Given today is 2027-09-08, when a user opens "Lịch nghỉ", then it shows September 2027.
  - Given the same day, when the user goes back to January 2026, then "Tháng trước" is disabled; December 2028 is the last month they can pick.
  - Given the user is on another month, when they click "Hôm nay", then September 2027 shows again.

### AC-8.07

- **Definition**: A day with more events than fit shows two and how many more; opening it lists all of them.
- **Rule**: BRD v4.4.3
- **Example**:
  - Given six people are off on 2027-09-08, when a user looks at that day, then it shows two bars and "+4".
  - Given the same day, when the user clicks "+4", then a dialog lists all six.

### AC-8.08

- **Definition**: On a phone a day with an event has a dot, and tapping the day opens the list of its events.
- **Rule**: BRD v4.4.3, NFR-24
- **Example**:
  - Given people are off on 2027-09-08, when An taps that day on a phone 360 px wide, then a dialog lists them.

### AC-8.09

- **Definition**: Everyone sees the birthdays of active employees, without the year of birth or the age.
- **Rule**: BRD v4.4.3, v4.5.4
- **Example**:
  - Given Bình was born on 1995-09-15, when a user opens September 2027, then 2027-09-15 shows "Sinh nhật / Bình" and no year or age.
  - Given Chi has no date of birth on her profile, when a user looks through 2027, then she has no birthday on the calendar.

### AC-8.10

- **Definition**: Admin picks the color of a leave type, and the calendar of HR uses it.
- **Rule**: BRD v4.4.3
- **Example**:
  - Given Bình is on sick leave in September 2027, when Admin sets "Nghỉ ốm" to orange under "Loại nghỉ phép", then his bar is orange for HR user Mai.

## Decisions

- The calendar looks like the month view of Google Calendar; each leave is a bar.
- There is no week view. Reason: leave has no hours, so a grid by hour stays almost empty, and the month already has the row of this week.
- The calendar opens on the month view.
- Pending requests are not on the calendar, for HR either. Reason: HR sees them in "Duyệt yêu cầu".
- A cell shows two bars, then "+n" that opens the full list of the day. Reason: a bar has two lines, and the weeks stay short and of the same height.
- HR has no department filter. Reason: few people are off on one day.
- Everyone can see last year, this year and next year, with employees' leave and the public holidays and make-up working days Admin sets. Reason: annual leave can be requested up to next year.
- A resigned employee is not on the calendar, past leave included.
- A leave is one bar, half days included; the bar does not name the half day.
- Birthdays of active employees are on the calendar for everyone, without the year or the age.
- Admin picks the color of each leave type. HR sees it on the event; an employee sees one color for all leave, so the type does not show.
- Every month has the same color legend under the calendar: public holidays, make-up days and birthdays for everyone, with every leave type in use for HR and one color for all leave for an employee. Reason: a legend with only the types of the month disappeared in a month without leave.
- An event has two lines, the kind and the name, and a click on it does nothing; only "+n" opens the list of the day. The half days are no longer on the calendar or in its route, and HR reads the leave type from the legend. Reason: a dialog with details would add nothing.
- The color of an event is a strip at its start, as tall as its two lines; the phone cells and the legend keep dots.
- An event is tinted with its color, with the kind in light text and the name in bold. Reason: gray bars all looked the same.
- The color of a leave type is stored as a hex code, gray by default, and Admin picks it from 20 preset swatches. Reason: a new preset then needs no migration. The API accepts any hex code; the presets are in the web app.
- On a phone a cell shows dots, and a tap on a day opens its events in a dialog. Reason: a cell about 45 px wide has no room for a name, and a list under the calendar would be below the screen, so a tap would seem to do nothing.
- The month is a text button, without a border or an icon, that opens a picker of months and years, at the right of the title after "Hôm nay" and between the arrows.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-8.01 | ✅ | One bar covers the three days. |
| AC-8.02 | ✅ | Each event shows its kind and name; a click does nothing. |
| AC-8.03 | ✅ | HR reads the type from the color; an employee does not see it. |
| AC-8.04 | ✅ | Pending, cancelled and resigned employees' leave is not shown. |
| AC-8.05 | ✅ | Holidays show with their names; weekends inside a leave have no bar. |
| AC-8.06 | ✅ | It opens on today and stops at January 2026 and December 2028. |
| AC-8.07 | ✅ | Two bars and "+4"; the dialog lists all six. |
| AC-8.08 | ✅ | A tap on the day opens the list of its events. |
| AC-8.09 | ✅ | Birthdays show without year or age. |
| AC-8.10 | ✅ | The bar takes the color Admin picked. |
