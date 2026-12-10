# Design

How the web app looks and behaves. The values live in the Angular Material theme in `src/styles.scss`; this file says which one to use where. The approved look of the layout, a list, an empty list, a form and the login page is [ui-mockup.html](ui-mockup.html); shared page classes are in `src/_page.scss`.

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
| Button, menu item, segmented control | 8px           |
| Form field, chip                     | 6px           |
| Dialog                               | 16px          |

### Where each color is used

| Role                   | Used for                                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Primary                | Main action button, links, active menu item, focus ring                                                                      |
| Primary container      | Secondary action button (tonal), such as "Approve"                                                                           |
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

## Layout

- Every screen works from 360px wide (NFR-24).
- Width 900px and above: side menu always open (256px), top bar (64px), content up to 1280px wide with 24px padding.
- Below 900px: the menu opens as a drawer from the menu button, content padding is 16px.
- Below 1100px: tables hide columns that are not needed to act (such as department).

## Data

- Numbers, days and money are right-aligned in tables and use tabular figures.
- A person is shown with an avatar of their initials, then their name.
- Form fields, search boxes and filters are outlined; filters above a list are one density step smaller.
- One line is kept under each form field even without a message, so fields side by side stay aligned; a longer hint or error pushes the fields below it down. Search boxes and filters keep none.
- Below 600px a table becomes a list of cards with the same fields.
- A list with nothing to show says so with an icon, a title and, when filtered, a button to clear the filters.
- Dates are typed with a date picker.
- A button that sends a request shows a small spinner before its label and is disabled until the answer comes.
- When the API refuses a form, a toast says why and stays until it is closed; each refused field shows the reason under it.
