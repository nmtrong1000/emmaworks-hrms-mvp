---
phase: 12
status: done
---

# Phase 12: Shared table

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Every list in the app works the same way: users search, filter, sort, choose their columns and page through it, on a computer and on a phone.

## Scope

**In:** One table component for every table in the app, for the profile change requests HR decides and for an employee's own leave, correction and overtime requests, with each function switched on or off per screen; search in all search fields at once; filter popup with "Apply" and "Clear"; filters with several values; search without accents; column settings (show, hide, reorder, reset), sorting and page size kept in the browser; sorting by column; paging; search, filters, sorting and page in the page address; the same functions on a phone except reordering columns; sorting and search in every list route; the API design and web design rules for lists.

**Out:** Changes to what a row of today's tables shows and its actions, the month navigation of a page, the initial data import (phase 11).

## Tasks

- [x] **T-12.01** `api` Add sorting and search to the shared list query, refusing fields a list does not offer
  - Rule: — · Depends on: —
- [x] **T-12.12** `api` Let a filter take several values and search match text without accents
  - Rule: — · Depends on: T-12.01
- [x] **T-12.02** `api` Support them in the lists of employees, departments, positions, shifts, documents and profile change requests
  - Rule: — · Depends on: T-12.01, T-12.12
- [x] **T-12.03** `api` Support them in the lists of accounts, working calendar and audit log
  - Rule: — · Depends on: T-12.01, T-12.12
- [x] **T-12.04** `api` Support them in the lists of leave types and leave requests
  - Rule: — · Depends on: T-12.01, T-12.12
- [x] **T-12.05** `api` Support them in the lists of daily attendance, timesheets, correction requests and overtime requests
  - Rule: — · Depends on: T-12.01, T-12.12
- [x] **T-12.06** `web` Build the table component with search, sorting, paging and its loading, empty and error states
  - Rule: NFR-24 · Depends on: T-12.01
- [x] **T-12.07** `web` Add the filter popup and the number of active filters
  - Rule: NFR-24 · Depends on: T-12.06
- [x] **T-12.08** `web` Add the column settings
  - Rule: NFR-24 · Depends on: T-12.06
- [x] **T-12.13** `web` Keep search, filters, sorting and page in the page address
  - Rule: NFR-24 · Depends on: T-12.06, T-12.07
- [x] **T-12.09** `web` Use the table on the employee and administration screens
  - Rule: NFR-24 · Depends on: T-12.02, T-12.03, T-12.04, T-12.07, T-12.08, T-12.13
- [x] **T-12.10** `web` Use the table on the attendance and leave screens
  - Rule: NFR-24 · Depends on: T-12.02, T-12.04, T-12.05, T-12.07, T-12.08, T-12.13
- [x] **T-12.11** `docs` Update the API design and web design rules and record the staging verification
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-12.01 | — | A user searches a list in all its search fields at once; the placeholder of the search box names them. | HR types "NV01" in "Search name, code, email": An (code NV01) is found. |
| AC-12.02 | — | A user sorts the whole list by a column, not only the page on screen: ascending, descending, then back to the default order. | 45 employees, 20 a page: sorting by name descending shows Yến first on page 1. |
| AC-12.11 | — | A user filters every column with a fixed set of values and every date column, the date by a range; those with a fixed set have no sorting unless the screen switches it on. | HR filters leave requests by type Annual leave from 2026-12-01 to 2026-12-31. The "Status" header has no arrow. |
| AC-12.03 | — | A user sets several filters in a popup; the list changes only on "Apply", and "Clear" goes back to the default filters of the list. | HR ticks departments Accounting and Sales: after "Apply" the list shows both. "Clear" shows every employee again, without those who have resigned. |
| AC-12.04 | — | The filter button shows how many filters are active. | Departments and status are filtered: the button shows 2. Emptying the status leaves 1. |
| AC-12.05 | — | A user shows, hides and reorders columns and can go back to the default; the name and actions columns always show. | HR hides "Position" and moves "Status" before "Department". "Reset" brings both back. |
| AC-12.06 | — | The columns, sorting and page size of each list are kept in the browser; search and filters are not. | HR hides "Position", sorts by department with 50 rows and filters Accounting. The next day in the same browser the filter is gone, the rest is as they left it. |
| AC-12.07 | — | Search, filters, sorting and page are in the page address: a copied link, a link from another page and going back all show the same list. | HR is on page 2 of Accounting sorted by name and sends the link to another HR user, who sees the same page, filter and order. |
| AC-12.08 | NFR-24 | On a phone a user can do everything they can on a computer, except reorder columns. | At 360 px HR searches by code, filters by department, sorts by name and hides "Position". |
| AC-12.10 | — | Search finds text typed with or without accents. | HR types "nguyen" or "nguyễn": Nguyễn Văn An is found both times. |
| AC-12.09 | — | Each screen can switch off any function of the table. | A screen with search and settings off shows only the rows, sorting and paging. |

## Decisions

- The API sorts every data column of a list and filters every column with a fixed set of values, department, position, shift and dates. Which of them a screen offers is set on the table. Reason: changing a screen needs no API change. (ASK QUESTIONS round 6)
- By default the table offers sorting for text, long text too, numbers, dates and times; only a filter for a fixed set of values (status, role, type, yes or no); both for department, position, shift and dates. Reason: one rule for every list. (ASK QUESTIONS rounds 4 and 6)
- The employee list leaves out employees who have resigned unless HR ticks that status in the filter. Without a status filter the button counts none and the list still leaves them out. Reason: the user's choice. (ASK QUESTIONS round 6)
- Every table in the app uses the shared table; the user decides per screen which functions to switch off. Reason: one standard for the project. (Before ASK QUESTIONS)
- Search always covers every search field of the list, with no choice of a field; the placeholder names the fields. Reason: the choice adds nothing to searching all of them. (HUMAN REVIEW)
- The filter popup has "Apply" and "Clear". Reason: several filters are set at once. (Before ASK QUESTIONS)
- The month navigation of a page stays outside the table; the day of the daily attendance list is a filter. Reason: the day applies to the table only. (ASK QUESTIONS round 6)
- Column settings are kept in localStorage. Reason: no database change. (Before ASK QUESTIONS)
- A phone has every function except reordering columns. Reason: the user's choice. (Before ASK QUESTIONS)
- A filter can take several values. Reason: HR looks at two departments in one list. (ASK QUESTIONS round 1)
- "Clear" goes back to the default filters, such as today in the daily attendance list. Reason: the list is as when the page opens. (ASK QUESTIONS round 1)
- The browser keeps everything a user can set: columns, their order, sorting and page size. Reason: the user's choice. (ASK QUESTIONS round 1)
- Filters are not kept for the next visit. Reason: a forgotten filter looks like missing employees. (ASK QUESTIONS round 2)
- The profile change requests HR decides and an employee's own requests move to the shared table too. Reason: one standard for every list. (ASK QUESTIONS round 2)
- Search, filters, sorting and page are in the page address, and the address wins over what the browser keeps. Reason: a copied link or a link from another page shows the same list. (ASK QUESTIONS round 2)
- Search matches text typed without accents. Reason: HR types "nguyen" to find "Nguyễn". (ASK QUESTIONS round 2)
- An employee's own correction and overtime requests are two tabs, one table each, instead of one mixed list. Reason: each has its own list, so sorting and paging are right. (ASK QUESTIONS round 3)
- Every column with a fixed set of values and every date column gets a filter, also where there is none today, such as position, account status and leave type. Reason: the user's choice. (ASK QUESTIONS round 4)
- No column is hidden by the width of the screen any more; the table scrolls sideways. Reason: the user chooses the columns. (ASK QUESTIONS round 4)
- What the browser keeps is shared by every account that uses it. Reason: the user's choice. (ASK QUESTIONS round 4)
- Search runs when the user stops typing. Reason: as today. (ASK QUESTIONS round 5)
- On a phone sorting has its own button next to the filter button. Reason: it applies at once, without "Apply". (ASK QUESTIONS round 5)
- Every list opens with 20 rows a page. Reason: one standard; the browser keeps another choice. (ASK QUESTIONS round 5)
- The header row scrolls with the page. Reason: as today. (ASK QUESTIONS round 5)
- A person column is sorted by the full name as written, not by given name. Reason: names are sorted like any other text. (ASK QUESTIONS round 6)
- The active filters are not shown as tags above the table. Reason: the table jumped up and down when a filter changed. (HUMAN REVIEW)
- The default filters are in the page address too. Reason: the address always says what the table shows. (HUMAN REVIEW)

## Deviations

- The accounts and the people not invited are two pages, `/accounts` and `/accounts/not-invited`, shown as tabs. Reason: each tab is its own route in the web design rules.
- The actions column stays at the right edge while the table scrolls sideways. Reason: at 1280px "Approve" was cut off in the approvals.

## Verification

- Local checks: lint, formatting, type checks and the api and web builds pass.
- API tests: 697/697. API unit tests: 277/277. Web unit tests: 241/241. Infra tests: 62/62. End-to-end tests: 283 passed, 11 skipped (made for the other screen size). CI passed with the same numbers.
- AC-12.01 to AC-12.11: covered by `apps/api/test/list-queries.api-spec.ts`, `apps/web/e2e/table.e2e.ts` and `apps/web/src/app/shared/table-state.spec.ts`.
- Staging, 2026-12-20, `feat/shared-table` at `95bc90f` (PR #28):

| Check | Result |
| --- | --- |
| AC-12.01–AC-12.11 smoke checks | Pass: deployed and checked on staging by the user, who confirmed that every function of the tables works. |
