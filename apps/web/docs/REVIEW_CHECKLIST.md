# Review checklist

## Project

### Best practices

- [ ] New files are in the folder that `docs/PROJECT_STRUCTURE.md` gives them.
- [ ] Every text shown to users has a Vietnamese and an English translation.
- [ ] Vietnamese is the default language.
- [ ] Dates and times are shown in Asia/Ho_Chi_Minh.
- [ ] Every route that only some roles may open has a role guard.
- [ ] The menu shows only the items the user's role allows.
- [ ] API calls go through the API Client in `core/`.
- [ ] The HTTP Interceptor adds the JWT to every API request.
- [ ] Files are uploaded and downloaded directly with S3 through a pre-signed URL.
- [ ] Reference data (departments, positions, leave types, holidays) is fetched once per session by a service and reused by every page.

### Anti-patterns

- DON'T hard-code text in a template or component.
- DON'T fetch data the user's role may not see and hide it in the UI.
- DON'T call `HttpClient` from a feature.
- DON'T add the JWT to a request by hand.
- DON'T send file contents to the API.
- DON'T format dates with the browser's time zone.
- DON'T import code from one feature folder into another feature folder.
- DON'T import `features/` or `core/` from `shared/`.
- DON'T store personal data in `localStorage` or `sessionStorage`.
- DON'T check roles inside a component.

## TypeScript

### Best practices

- [ ] `strict` mode stays on.
- [ ] Exported functions declare their parameter and return types.
- [ ] Values of unknown type are typed `unknown` and narrowed before use.
- [ ] An object whose shape depends on a `kind` or `status` field is a discriminated union on that field.
- [ ] Data that must not change is `readonly`.
- [ ] Possibly missing values are handled with `?.` and `??`.
- [ ] Type-only imports use `import type`.
- [ ] A fixed set of values (roles, statuses) is defined once as a union type or `as const` object.
- [ ] An existing type is imported, not written again.

### Anti-patterns

- DON'T use `any`.
- DON'T use the non-null assertion `!` to silence the compiler.
- DON'T use `as` to force a type without a check.
- DON'T use `@ts-ignore` or `@ts-expect-error` without a comment explaining why.
- DON'T redefine a type in another file.

## Angular

### Best practices

- [ ] Components are standalone.
- [ ] Components use `ChangeDetectionStrategy.OnPush`.
- [ ] Component state is held in signals.
- [ ] Values derived from other signals use `computed()`.
- [ ] Template bindings read signals or `computed()` values.
- [ ] Inputs and outputs use `input()` and `output()`.
- [ ] Dependencies are injected with `inject()`.
- [ ] Templates use the built-in control flow (`@if`, `@for`, `@switch`).
- [ ] Every `@for` tracks items by a stable id.
- [ ] The DOM changes only through template bindings.
- [ ] Components in `pages/` load data.
- [ ] Components in `components/` receive data through inputs.

### Anti-patterns

- DON'T call component methods in template bindings.
- DON'T change the DOM through `document` or `ElementRef.nativeElement`.
- DON'T fetch data in a component in `components/`.
- DON'T create new `NgModule`s.
- DON'T use `effect()` to copy one signal into another.

## Angular Router

### Best practices

- [ ] Each feature's routes are lazy loaded with `loadChildren` or `loadComponent`.
- [ ] Guards are functional guards.
- [ ] Route parameters reach components as inputs, with `withComponentInputBinding()`.
- [ ] A wildcard route handles unknown paths.
- [ ] Links in templates use `routerLink`.
- [ ] Navigation in code uses `router.navigate()` with command arrays.

### Anti-patterns

- DON'T build navigation paths by string concatenation.

## RxJS

### Best practices

- [ ] Streams used in a template are turned into signals with `toSignal()`.
- [ ] Subscriptions made in code end with `takeUntilDestroyed()`.
- [ ] Requests where only the latest result matters, such as search, use `switchMap`.
- [ ] Every HTTP stream handles errors with `catchError` or an error callback.

### Anti-patterns

- DON'T call `subscribe` inside another `subscribe`.
- DON'T use a `Subject` to hold component state.

## Reactive Forms

### Best practices

- [ ] Forms are typed.
- [ ] Controls that must not be null use `NonNullableFormBuilder`.
- [ ] Client validation rules match the API's DTO validation rules.
- [ ] Each field shows its error after it is touched.
- [ ] A form cannot be submitted again while it is saving.
- [ ] Custom validators are pure functions.
- [ ] Values that include disabled controls are read with `getRawValue()`.

### Anti-patterns

- DON'T use template-driven forms (`ngModel`) for new forms.
- DON'T use `form.value` when disabled controls are needed.

## Angular Material

### Best practices

- [ ] Buttons, inputs, selects, date pickers, tables and dialogs use the Angular Material component.
- [ ] Colors, typography and density come from the theme.
- [ ] Every form field has a `mat-label`.
- [ ] Icon-only buttons have a translated `aria-label`.
- [ ] Tables of employees, attendance or leave requests use `mat-paginator` with paging done by the API.
- [ ] Dialogs return their result through `afterClosed()`.

### Anti-patterns

- DON'T override Material styles with `::ng-deep`.
- DON'T write color values in component styles.
- DON'T use a placeholder as the field label.

## Testing

### Best practices

- [ ] New services, guards, pipes and validators have a Jest unit test.
- [ ] Each new user flow, such as submitting a leave request, has a Playwright test.
- [ ] Component tests find elements by visible text or ARIA role.
- [ ] HTTP calls in unit tests are mocked with `HttpTestingController`.
- [ ] Each test runs on its own, in any order.

### Anti-patterns

- DON'T write snapshot tests of whole pages.
- DON'T read component fields in component tests.
- DON'T write tests that depend on the current date or the machine's time zone.
- DON'T use fixed waits (`waitForTimeout`, `setTimeout`) in Playwright tests.
