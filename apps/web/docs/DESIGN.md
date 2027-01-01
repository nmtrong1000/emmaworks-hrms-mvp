# Design

How the web app looks and behaves. This file is the only design reference: a screen follows it, not another screen. The values live in the Angular Material theme in `src/styles.scss`; each rule is written once in code, in the shared page classes of `src/_page.scss` or a shared component, and screens use those instead of their own styles. To change the design, change this file first.

## Theme

- Angular Material 3, defined once in `src/styles.scss`. Components take colors, type and shape from the theme's system variables (`--mat-sys-*`), never from hex values.
- Light and dark themes. The first visit follows the device setting; the toggle in the top bar overrides it and is remembered on that device.

| Item           | Choice                                                                |
| -------------- | --------------------------------------------------------------------- |
| Primary color  | Ocean, seed `#00629d`                                                 |
| Tertiary color | Indigo, seed `#4355b9`                                                |
| Font           | Inter (400, 500, 700), Material type scale                            |
| Icons          | Material Symbols Rounded; filled only for the active menu item        |
| Density        | Material default; no compact mode                                     |
| Logo           | Not designed yet; the shell shows the letter "E" on the primary color |

### Shape

| Element                              | Corner radius |
| ------------------------------------ | ------------- |
| Card, table container                | 12px          |
| Button, menu, segmented control      | 8px           |
| Form field, chip                     | 6px           |
| Dialog                               | 16px          |

### Where each color is used

| Role                   | Used for                                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Primary                | Main action button, links, active menu item, focus ring                                                                      |
| Tertiary container     | A number the user must act on (such as "Waiting for my approval"), avatars, the floating action button, the notification dot |
| Surface                | Page background, cards (with an outline)                                                                                     |
| Surface container high | Dialogs                                                                                                                      |
| Error                  | Field errors, error messages                                                                                                 |

### Status colors

Status colors are fixed and do not follow the primary or tertiary color. A status is always shown as a filled chip with a dot and the translated label, never by color alone.

| Status           | Light (background / text) | Dark (background / text) |
| ---------------- | ------------------------- | ------------------------ |
| `PENDING`        | `#ffefc2` / `#5c4300`     | `#4a3a00` / `#ffdf8a`    |
| `APPROVED`       | `#c8f0d0` / `#0b5121`     | `#0f3d1c` / `#a6e8b4`    |
| `REJECTED`       | `#ffdad6` / `#93000a`     | `#690005` / `#ffdad6`    |
| `CANCELLED`      | `#e3e3e8` / `#46464f`     | `#34343a` / `#c6c5d0`    |
| `ACTIVE`         | `#c8f0d0` / `#0b5121`     | `#0f3d1c` / `#a6e8b4`    |
| `DEACTIVATED`    | `#ffdad6` / `#93000a`     | `#690005` / `#ffdad6`    |
| `RESIGNED`       | `#e3e3e8` / `#46464f`     | `#34343a` / `#c6c5d0`    |
| `CLOSED`         | `#e3e3e8` / `#46464f`     | `#34343a` / `#c6c5d0`    |
| `PRESENT`        | `#c8f0d0` / `#0b5121`     | `#0f3d1c` / `#a6e8b4`    |
| `WORKING`        | `#c8f0d0` / `#0b5121`     | `#0f3d1c` / `#a6e8b4`    |
| `WORKING_DAY`    | `#c8f0d0` / `#0b5121`     | `#0f3d1c` / `#a6e8b4`    |
| `INCOMPLETE`     | `#ffefc2` / `#5c4300`     | `#4a3a00` / `#ffdf8a`    |
| `LATE`           | `#ffefc2` / `#5c4300`     | `#4a3a00` / `#ffdf8a`    |
| `ABSENT`         | `#ffdad6` / `#93000a`     | `#690005` / `#ffdad6`    |
| `NOT_CHECKED_IN` | `#e3e3e8` / `#46464f`     | `#34343a` / `#c6c5d0`    |
| `OFF`            | `#e3e3e8` / `#46464f`     | `#34343a` / `#c6c5d0`    |
| `DAY_OFF`        | `#e3e3e8` / `#46464f`     | `#34343a` / `#c6c5d0`    |

### Event colors

An event on the calendar has its color in its bar and its avatar, and as a dot (`app-color-dot`) in a phone cell and a filter tag; the kind is always written, never shown by color alone. Every color is a hex code; the dark theme mixes it with white (`getThemedColor`).

- Admin picks the color of a leave type in a select that opens 20 preset swatches, never a free color; the list is `LEAVE_TYPE_COLORS`. A type starts gray, `#5f6368`.
- Fixed colors: public holidays `#c62828`, make-up working days `#8a6d00`, birthdays `#4355b9`, and every leave `#0b6bcb` when an employee looks at it. They are not among the presets, except the last one.

## Page structure

### Shell

- Width 900px and above: side menu always open (256px), top bar (64px), content up to 1280px wide with 24px padding.
- Below 900px: the menu opens as a drawer from the menu button, content padding is 16px.
- Every screen works from 360px wide (NFR-24).
- The top bar shows the page title, the language switch, the theme toggle and the user menu (email, role, log out).
- The footer shows the copyright and the time zone.

### Menu

- Items are grouped: the user's own pages first, without a heading, then "Manage" and "Administration" with a heading each.
- A role sees only the items it may open.
- Each item has an icon and a label; the icon of the active item is filled.

### Page head

- Every page starts with its title (`h1`) and, at the right, its main actions as buttons with an icon and a label: one filled button for the main action, outlined buttons for the others.
- A page head button that only opens a dialog is never disabled; the dialog disables its own buttons.
- A page opened from a list shows a breadcrumb (`app-breadcrumb`) above the title: the list as a link, then the page.

### Tabs

- Related pages of one area are tabs under the page head (`app-page-tabs`), such as the kinds of request in "Approvals". Each tab is its own route.
- Pages that one role edits one by one and another role only views can be tabs of one menu item for the viewer, such as "Company policies" for HR. The page head then shows the menu item's name.

## Showing data

### Tables

- Every list is an `app-data-table`: the page gives it its columns, search placeholder, filters and a function that loads a page, and templates for the cells that are not plain text. A screen switches off what it does not need; everything else below is the same on every list.
- A progress bar runs over the top edge while it loads. The paginator is at the bottom with 20, 50 or 100 rows a page.
- Text, long text too, numbers, dates and times can be sorted by a click on the header: ascending, descending, then the default order. A column with a fixed set of values has a filter instead; department, position, shift and days have both.
- Numbers, days and money are right-aligned and use tabular figures.
- No column is hidden by the width of the screen: the table scrolls sideways, and the actions column stays at the right edge.
- The reload button asks the API for the data again; the search, the filters, the sorting and the page stay.
- The gear opens the column settings: show, hide, move by dragging or with the arrow keys, and reset. A change applies at once. The first column and the actions always show.
- The browser keeps the columns, their order, the sorting and the page size of each list. Search and filters are not kept.
- Search, filters (the default ones too), sorting and page are always in the page address, which wins over what the browser keeps. A link to a filtered list writes them in its query.
- Below 600px each row is a card: the first column on top, then a line with the header and the value of each visible column, then the actions. Sorting has its own button next to the filters, and columns cannot be moved.

#### Row actions

These rules hold for the rows of a table and for its cards alike.

- The main action of a row is the one done most with it: open its page, edit it, correct it. It runs on a click anywhere on the row. A pointer and a hover background (`.clickable`) show that the row can be clicked.
- The row's name is a `.row-link`, so the keyboard reaches the main action: a link to the page, or a button labeled with the action and the name, such as "Edit: Office hours", whose click goes up to the row.
- A row whose main action is not allowed cannot be clicked. A list with no main action, such as an approval queue, has rows that cannot be clicked.
- The other actions are in the last column, which has no header (at the right of a card):
  - One action: a text button with a label and no icon.
  - Actions that are a choice, such as "Reject" and "Approve": a button each, with a label and no icon. "Reject" is a text button, "Approve" a filled button.
  - Two or more actions that are not a choice: one menu, opened by an icon button (`more_vert`) labeled "Actions" for screen readers. Each menu item has an icon and a label.
  - A choice and other actions: the buttons of the choice, then the menu with the others.
- An action that changes with the state, such as "Deactivate" or "Activate", counts as one action.
- The kind is chosen for the whole list, by the row with the most actions. A row hides the actions it may not do.
- A click on a button of the actions column does that action only, never the row's main action.
- A list that the user may only view, such as the company policies Admin sets and HR views, is the same list with no add button, no main action and no actions column.

### Filters and search

- Above the table, in one row: the search box, the filter button, the reload button and the gear. Below 600px the search box has a row of its own and the others share the next one.
- The search box searches every search field of the list at once; its placeholder names them: "Search name, code".
- Search runs when the user stops typing.
- The filters are in a panel under their button, the whole screen below 600px. The list changes only on "Apply"; "Clear" goes back to the default filters of the list; closing the panel changes nothing.
- The button shows how many filters are active; what they are is only in the panel, so the table never moves.
- "Clear filters" appears only in the empty state of a searched or filtered list.
- The month or year of a page stays outside the table, at the page head or above the list. The day of a list that is a filter is written after the title, with a "·" between them.

### Detail pages

- A record is shown in a `.form-card`: its name as the title, then groups with a heading, each a grid of label and value laid out as the form fields of the same record.

### Calendar

- A month is a grid of whole weeks, Monday to Sunday, in a `.table-card`, with lines between the weeks only. Days that are not working days have a darker background, days of other months a lighter number, and today a filled circle.
- A public holiday or make-up working day has the number in a filled circle of its color and its name below, on a plain background. It always shows; no filter hides it. When it is today, the circle has the color of today.
- The month is chosen at the right of the title: the month (`yyyy-MM`, `title-large`) between the previous and next buttons. The month is a text button that opens a picker of the twelve months, with buttons for the year.
- An event is a light bar over its days, tinted with its color (16% on the surface), with the avatar of the employee (24px, filled with that color) at the start and two lines: the kind (the leave type for HR and Manager) in light text, then the name in bold. A birthday has a cake icon before its kind. Each line that is too long is cut with "…"; the card of the day shows it whole.
- Above the calendar, at the left, is a row of tags: "Tất cả", up to three leave types with the most leave in the month, then birthdays, each with its color and count. The other types are in a list under "+n loại khác". A tag filters at once, and several can be picked. An employee has one tag for all leave.
- At the right of the tags, HR and Manager have the filter button of the tables (`app-filter-button`), with department and position.
- A day shows two events, then "+n sự kiện". A click anywhere in a day, with or without events, opens the card of the day and outlines the day.
- The card of a day (360px) is beside the day, over a calendar that is not dimmed; below 600px it is a sheet at the bottom, over a dimmed one. Its header is tinted with the color of the holiday or make-up day, or else the main color, and has the day as a large number, the weekday, the date and buttons to the day before and after. Then come who is off (40px avatar, leave type, dates, and which day of the leave it is), and the birthdays. An empty day has an icon and one line that says why. At the bottom is a button that opens the leave request form with that day, or, on a day too long ago, a line with the first day that can be requested. A day that is not a working day has neither.
- Below 1100px an event has no avatar. Below 600px a day shows up to three dots instead of events, and the tags are one row that scrolls sideways.

### Values

- A person is shown with an avatar of their initials, then their name, and a detail line under it when needed.
- A status is shown with `app-status-chip`, in the colors of "Status colors".
- A card of figures has one large number (`.key-figure`) with its total beside it and a bar of its parts (`.share-bar`) below. The other figures are small text next to it, grouped by what they say, and zeros are left out. What needs attention is in the error color.
- Pay periods next to each other are one outlined card each, one under the other below 900px. The current one is filled with the primary container color.
- A missing value is shown as a muted text that says so ("None", "Not set"), never as an empty cell or a dash.

### Empty lists

- A list with nothing to show says so with `app-empty-state`: an icon, a title, a message and, when filtered, a button to clear the filters.

## Forms

### Page or dialog

- A form opens in a dialog, unless the record has parts of its own that are managed on the same screen (such as an employee's documents, shifts and leave balance); then it is a page.

### Fields

- Fields are outlined.
- The same spacing in every form, on a page and in a dialog, set once in `src/styles.scss` (filters differ, see "Filters and search"):
  - Under each field one line is kept for its hint or error, even when it has none, so fields side by side stay aligned. A longer hint or error pushes what is below it down; it never overlaps the next field.
  - After that line comes a 16px gap (`--form-field-gap`) to the next field, row or text.
  - So two fields one under the other are 32px apart, border to border, with or without a message.
- A choice between two or three short options is a switch (`mat-button-toggle-group`), set once in `src/styles.scss`: as high as a field, choices equally wide, no tick, the chosen one filled inside the border. Next to a field it stays on the same row; below 600px it takes the full width.
- Dates are typed with a date picker.
- Times are typed, or picked from a column of hours and a column of minutes (`appTimeInput` with `app-time-picker`), in 24 hours whatever the computer is set to: `8`, `830` and `8:30` all become `HH:mm`.
- A page form is a `.form-card`: groups with a heading, each a grid of three columns, two below 1100px, one below 600px. The actions are at the bottom right, under a line: the main action as a filled button, then the others; an action that ends the record (such as delete) is at the left.

### Dialogs

- A dialog has a title that says what is being done, its content, and its actions at the bottom right: "Cancel" as a text button, then the main action as a filled button.
- Three widths, each at most 96% of the screen, set by a class on the dialog component's host:
  - `dialog-small`, 400px: one or two fields, or a message, such as a confirmation or a reason to reject.
  - `dialog-medium`, 560px: one column of fields; a from–to pair (dates, times) side by side.
  - `dialog-large`, 760px: groups with a heading, laid out as a page form, or a long form such as a leave request.
- The content of every dialog shows its fields and texts one under the other with the gap of "Fields"; a dialog does not set its own spacing. A 760px dialog laid out as a page form (`.form-card`) uses the page form's spacing.
- Below 600px every dialog has one column.

### Confirmation

- An action that cannot be undone (delete, cancel, deactivate, resign, approve) asks first in a confirmation dialog that names the record. Rejecting asks for the reason in its own dialog, which is the confirmation. Saving a form asks nothing.
- The confirm button has the same color as any main action.

### Files

- A file is added or replaced in a dialog: its type when it has one, then a full-width field to choose the file (`app-file-picker`), with the allowed types and size shown until one is chosen. A wrong type or size shows under the file before anything is sent.
- A file is downloaded from the menu of its row; it opens directly.

## Feedback

### Loading

- A list or page that loads shows a progress bar; the first load keeps room for a few rows so the page does not jump.
- A button that sends a request is disabled until the answer comes and keeps its color (`appBusy`). After 300 ms it shows a small spinner before its label.

### Errors

- A page that cannot load shows the reason in a `.page-notice.error` in place of its content.
- When the API refuses a form, a toast says why and stays until it is closed, and each refused field shows the reason under it.
- A check made before sending shows under the field it concerns; a check of two fields together, such as an end time before the start time, shows under the first of them.
- When the API refuses an action on a row, such as deleting a department that still has employees, a toast says why and stays until it is closed.

### Success

- A done action shows a toast for 3 seconds (the `Notifier` default).

## Writing

- A button label is a verb, with the object when it is not clear: "Save", "Send request".
- A dialog title says what is being done: "New shift", "Reject the request of An".
- A success toast says what was done: "Request sent".
- No exclamation marks.

## Accessibility

- An icon button has a label for screen readers.
- A status is never shown by color alone.
- An error or notice that appears is announced: `role="alert"` for errors, `role="status"` for the rest.
