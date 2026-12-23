---
phase: 12
status: done
---

# Phase 12: Shared table

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today every list works in its own way, and many cannot be searched, filtered or sorted. This phase gives every list the same table: users search, filter, sort, choose their columns and page through it, on a computer and on a phone.

## In Scope

- One table component for every list
- Search in all search fields, with or without accents
- Filter popup with several values per filter
- Sorting by column
- Column settings: show, hide, reorder, reset
- Paging
- Columns, sorting and page size kept in the browser
- Search, filters, sorting and page in the page address
- Phone layout with the same functions
- Design rules for lists

## Out of Scope

- What a row shows and its actions
- Month navigation of a page
- Initial data import

## Tasks

### Database

- [x] **T-12.01**: Add a text comparison without accents and Vietnamese sorting to the database, so that "nguyen" finds "Nguyễn" and "Đ" comes after "D".
  - Rule: — · Depends on: —

### API

- [x] **T-12.02**: Add search and sorting to the shared list query. A list refuses to sort by a field it does not offer.
  - Rule: — · Depends on: —
- [x] **T-12.03**: Let a filter take several values, and let search find text typed without accents.
  - Rule: — · Depends on: T-12.01, T-12.02
- [x] **T-12.04**: Add search, filters and sorting to the lists of employees, departments, positions, shifts, documents and profile change requests.
  - Rule: — · Depends on: T-12.02, T-12.03
- [x] **T-12.05**: Add search, filters and sorting to the lists of accounts, working calendar and audit log.
  - Rule: — · Depends on: T-12.02, T-12.03
- [x] **T-12.06**: Add search, filters and sorting to the lists of leave types and leave requests.
  - Rule: — · Depends on: T-12.02, T-12.03
- [x] **T-12.07**: Add search, filters and sorting to the lists of daily attendance, timesheets, correction requests and overtime requests.
  - Rule: — · Depends on: T-12.02, T-12.03

### Web

- [x] **T-12.08**: Build the table with search, sorting and paging. It shows its own loading, empty and error states, and each screen can switch a function off.
  - Rule: NFR-24 · Depends on: T-12.02
- [x] **T-12.09**: Add the filter popup. The list changes only on "Áp dụng"; "Xoá" goes back to the default filters, and the button shows how many filters are active.
  - Rule: NFR-24 · Depends on: T-12.08
- [x] **T-12.10**: Add the column settings. The user shows, hides and moves columns; the name and actions columns always show, and "Đặt lại" restores the default.
  - Rule: NFR-24 · Depends on: T-12.08
- [x] **T-12.11**: Keep search, filters, sorting and page in the page address. A copied link, or going back, shows the same list.
  - Rule: NFR-24 · Depends on: T-12.08, T-12.09
- [x] **T-12.12**: Use the new table on every list of employees, profile changes, accounts and company settings, and on the audit log.
  - Rule: NFR-24 · Depends on: T-12.04, T-12.05, T-12.06, T-12.09, T-12.10, T-12.11
- [x] **T-12.13**: Use the new table on every list of attendance, timesheets and leave, an employee's own requests included.
  - Rule: NFR-24 · Depends on: T-12.04, T-12.06, T-12.07, T-12.09, T-12.10, T-12.11

### Infra

None.

### Docs

- [x] **T-12.14**: Add the rules for lists to the API design and web design documents, and record the results of the staging checks under Verification.
  - Rule: — · Depends on: all other tasks

## Acceptance criteria

### AC-12.01

- **Definition**: A user searches a list in all its search fields at once; the placeholder of the search box names them.
- **Rule**: —
- **Example**:
  - Given An has the code NV01, when HR types "NV01" into "Tìm họ tên, mã nhân viên, email" under "Nhân viên", then An is listed.
  - Given nobody matches "Zed", when HR types it, then the list says "Không có dữ liệu."

### AC-12.02

- **Definition**: A user sorts the whole list by a column, not only the page on screen: ascending, descending, then back to the default order.
- **Rule**: —
- **Example**:
  - Given 45 employees with 20 a page, when HR clicks the name header twice, then Yến is first on page 1.
  - Given the same list, when HR clicks the header a third time, then the default order is back.

### AC-12.03

- **Definition**: A user sets several filters in a popup; the list changes only on "Apply", and "Clear" goes back to the default filters.
- **Rule**: —
- **Example**:
  - Given HR ticked "Kế toán" and "Kinh doanh" under "Bộ lọc", when HR clicks "Áp dụng", then the list shows both departments.
  - Given HR ticked them, when HR closes the popup without "Áp dụng", then the list does not change.
  - Given the filters are applied, when HR clicks "Xoá", then every employee shows again, without those who have resigned.

### AC-12.04

- **Definition**: The filter button shows how many filters are active.
- **Rule**: —
- **Example**:
  - Given HR filters by department and status, when HR looks at the button "Bộ lọc", then it shows 2; after emptying the status it shows 1.

### AC-12.05

- **Definition**: A user shows, hides and reorders columns and can go back to the default; the name and actions columns always show.
- **Rule**: —
- **Example**:
  - Given HR opened "Cài đặt bảng" under "Nhân viên", when HR hides "Chức vụ" and moves "Trạng thái" before "Phòng ban", then the table changes at once.
  - Given that, when HR clicks "Đặt lại", then both columns are back in their place.
  - Given the same settings, when HR looks for the name column, then it cannot be hidden.

### AC-12.06

- **Definition**: The columns, sorting and page size of each list are kept in the browser; search and filters are not.
- **Rule**: —
- **Example**:
  - Given HR hid "Chức vụ", sorted by department, chose 50 rows and filtered "Kế toán", when HR opens the list the next day in the same browser, then only the filter is gone.

### AC-12.07

- **Definition**: Search, filters, sorting and page are in the page address: a copied link, a link from another page and going back show the same list.
- **Rule**: —
- **Example**:
  - Given Mai is on page 2 of "Kế toán" sorted by name, when she sends the link to HR user Lan, then Lan sees the same page, filter and order.
  - Given Mai is on page 2, when she opens an employee and goes back, then page 2 shows again.

### AC-12.08

- **Definition**: On a phone a user can do everything they can on a computer, except reorder columns.
- **Rule**: NFR-24
- **Example**:
  - Given HR uses a phone 360 px wide, when HR searches by code, filters by department, sorts by name and hides "Chức vụ", then each works.
  - Given the same phone, when HR opens "Cài đặt bảng", then columns cannot be moved.

### AC-12.09

- **Definition**: Each screen can switch off any function of the table.
- **Rule**: —
- **Example**:
  - Given the timesheet of one employee has search and paging switched off, when HR opens it, then it has only the filter and the settings.

### AC-12.10

- **Definition**: Search finds text typed with or without accents.
- **Rule**: —
- **Example**:
  - Given Nguyễn Văn An is an employee, when HR types "nguyen" and then "nguyễn", then he is listed both times.

### AC-12.11

- **Definition**: A user filters every column with a fixed set of values and every date column, the date by a range; a column with fixed values has no sorting by default.
- **Rule**: —
- **Example**:
  - Given HR is on the leave requests, when HR filters "Phép năm" from 2026-12-01 to 2026-12-31, then only annual leave of those days is listed.
  - Given the same list, when HR looks at the header "Trạng thái", then it has no sort arrow.

## Decisions

- The API sorts every data column of a list and filters every column with a fixed set of values, department, position, shift and dates. Which of them a screen offers is set on the table. Reason: changing a screen needs no API change.
- By default the table offers sorting for text, long text too, numbers, dates and times; only a filter for a fixed set of values (status, role, type, yes or no); both for department, position, shift and dates. Reason: one rule for every list.
- The employee list leaves out employees who have resigned unless HR ticks that status in the filter. Without a status filter the button counts none and the list still leaves them out.
- Every table in the app uses the shared table; the user decides per screen which functions to switch off. Reason: one standard for the project.
- Search always covers every search field of the list, with no choice of a field; the placeholder names the fields. Reason: the choice adds nothing to searching all of them.
- The filter popup has "Apply" and "Clear". Reason: several filters are set at once.
- The month navigation of a page stays outside the table; the day of the daily attendance list is a filter. Reason: the day applies to the table only.
- Column settings are kept in localStorage. Reason: no database change.
- A phone has every function except reordering columns.
- A filter can take several values. Reason: HR looks at two departments in one list.
- "Clear" goes back to the default filters, such as today in the daily attendance list. Reason: the list is as when the page opens.
- The browser keeps everything a user can set: columns, their order, sorting and page size.
- Filters are not kept for the next visit. Reason: a forgotten filter looks like missing employees.
- The profile change requests HR decides and an employee's own requests move to the shared table too. Reason: one standard for every list.
- Search, filters, sorting and page are in the page address, and the address wins over what the browser keeps. Reason: a copied link or a link from another page shows the same list.
- Search matches text typed without accents. Reason: HR types "nguyen" to find "Nguyễn".
- An employee's own correction and overtime requests are two tabs, one table each, instead of one mixed list. Reason: each has its own list, so sorting and paging are right.
- Every column with a fixed set of values and every date column gets a filter, also where there is none today, such as position, account status and leave type.
- No column is hidden by the width of the screen any more; the table scrolls sideways. Reason: the user chooses the columns.
- What the browser keeps is shared by every account that uses it.
- Search runs when the user stops typing. Reason: as today.
- On a phone sorting has its own button next to the filter button. Reason: it applies at once, without "Apply".
- Every list opens with 20 rows a page. Reason: one standard; the browser keeps another choice.
- The header row scrolls with the page. Reason: as today.
- A person column is sorted by the full name as written, not by given name. Reason: names are sorted like any other text.
- The active filters are not shown as tags above the table. Reason: the table jumped up and down when a filter changed.
- The default filters are in the page address too. Reason: the address always says what the table shows.
- The accounts and the people not invited are two pages, shown as tabs. Reason: each tab is its own route in the web design rules.
- The actions column stays at the right edge while the table scrolls sideways. Reason: at 1280 px "Approve" was cut off in the approvals.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-12.01 | ✅ | Every named field is searched. |
| AC-12.02 | ✅ | The whole list is sorted, and the third click restores the order. |
| AC-12.03 | ✅ | The list changes only on "Áp dụng"; "Xoá" restores the default. |
| AC-12.04 | ✅ | The button shows the number of active filters. |
| AC-12.05 | ✅ | Columns hide, move and reset; the name column stays. |
| AC-12.06 | ✅ | Only the filter is gone on the next visit. |
| AC-12.07 | ✅ | The link and going back show the same list. |
| AC-12.08 | ✅ | All functions work at 360 px, without moving columns. |
| AC-12.09 | ✅ | The switched-off functions are not shown. |
| AC-12.10 | ✅ | Both spellings find the employee. |
| AC-12.11 | ✅ | Fixed values and dates have a filter; the status has no sorting. |
