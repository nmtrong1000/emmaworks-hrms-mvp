# Review checklist

## Project

### Best practices

- [ ] New files are in the folder that `docs/PROJECT_STRUCTURE.md` gives them.
- [ ] Comments follow `docs/conventions/COMMENTS.md`.
- [ ] Names, texts and API use follow `docs/conventions/`; screens follow `apps/web/docs/DESIGN.md`, and a new screen or layout change is checked with screenshots at 1280 and 360 px wide before HUMAN REVIEW.
- [ ] Every route that only some roles may open has a role guard.
- [ ] The menu shows only the items the user's role allows.
- [ ] Features call the API only through the API Client in `core/` and never see the response envelope.
- [ ] Files are uploaded and downloaded directly with S3 through a pre-signed URL.
- [ ] Reference data (departments, positions, leave types, holidays) is fetched once per session by a service and reused by every page.
- [ ] A button that sends a request is disabled until the request finishes and shows its loading state with `appBusy`.

### Anti-patterns

- DON'T fetch data the user's role may not see and hide it in the UI.
- DON'T add the JWT to a request by hand.
- DON'T store personal data in `localStorage` or `sessionStorage`.
- DON'T check roles inside a component.

## TypeScript

### Best practices

- [ ] An object whose shape depends on a `kind` or `status` field is a discriminated union on that field.
- [ ] Data that must not change is `readonly`.
- [ ] Function and method names start with a verb, except the cases `docs/conventions/NAMING.md` lists.
- [ ] Functions, constants and types come before classes.
- [ ] A fixed set of values (roles, statuses) is defined once as a union type or `as const` object.
- [ ] An existing type is imported, not written again.

### Anti-patterns

- DON'T use `as` to force a type without a check.

## Angular

### Best practices

- [ ] Component state is held in signals.
- [ ] Values derived from other signals use `computed()`.
- [ ] Every `@for` tracks items by a stable id.
- [ ] Components in `pages/` load data.
- [ ] Components in `components/` receive data through inputs.

### Anti-patterns

- DON'T use `effect()` to copy one signal into another.

## Angular Router

### Best practices

- [ ] Each feature's routes are lazy loaded with `loadChildren` or `loadComponent`.
- [ ] Guards are functional guards.
- [ ] Route parameters reach components as inputs, with `withComponentInputBinding()`.
- [ ] A wildcard route handles unknown paths.
- [ ] Every route has a translated `title`.
- [ ] Links in templates use `routerLink`.
- [ ] Navigation in code uses `router.navigate()` with command arrays.

## RxJS

### Best practices

- [ ] Streams used in a template are turned into signals with `toSignal()`.
- [ ] Subscriptions made in code end with `takeUntilDestroyed()`.
- [ ] Requests where only the latest result matters, such as search, use `switchMap`.
- [ ] Every HTTP stream handles errors with `catchError` or an error callback.

## Reactive Forms

### Best practices

- [ ] Controls that must not be null use `NonNullableFormBuilder`.
- [ ] Client validation rules match the API's DTO validation rules.
- [ ] Each field shows its error after it is touched.
- [ ] Custom validators are pure functions.
- [ ] Values that include disabled controls are read with `getRawValue()`.
- [ ] A form shows the error of its request with `FormErrorToast`, and every form field has `<mat-error [appServerError]>` for the message of the API.
- [ ] A dialog with a form sends its own request and stays open when it fails.

## Angular Material

### Best practices

- [ ] Buttons, inputs, selects, date pickers, tables and dialogs use the Angular Material component.
- [ ] Colors, typography and density come from the theme.
- [ ] Every form field has a `mat-label`.
- [ ] Icon-only buttons have a translated `aria-label`.
- [ ] Every action works with the keyboard, and focus is always visible.
- [ ] Tables of employees, attendance or leave requests use `mat-paginator` with paging done by the API.
- [ ] Dialogs return their result through `afterClosed()`.
- [ ] Dialog cancel buttons close with `undefined`; the result is checked with `=== true` or a type check, never `!== undefined`.

## Testing

### Best practices

- [ ] New services, guards, pipes and validators have a Jest unit test.
- [ ] Each new user flow, such as submitting a leave request, has a Playwright test.
- [ ] Component tests find elements by visible text or ARIA role.
- [ ] HTTP calls in unit tests are mocked with `HttpTestingController`.
- [ ] Each test runs on its own, in any order.

### Anti-patterns

- DON'T read component fields in component tests.
- DON'T write tests that depend on the current date or the machine's time zone.
