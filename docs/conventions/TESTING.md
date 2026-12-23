# Tests

## When to write a test

When in a task each kind is written is in [WORKFLOW.md](../WORKFLOW.md). Test each rule once, at the lowest level that can catch its bug.

| Kind | Write one for | Not for |
| --- | --- | --- |
| Unit | Logic with branches that runs without the database or the browser: calculations, date rules, validation, mapping, guards, stores with state. | Code that only passes calls between layers, such as a service that only calls HTTP. |
| API | Every route and every case of each acceptance criterion: each boundary, each role allowed and refused, database constraints, the audit log, the emails sent. | A calculation a unit test covers: one case shows the route uses it. |
| End-to-end | The main flow of each screen. | Business rules: the API tests cover them. |
| Infra | Properties that protect data and access: removal policies, public access blocks, the authorizer on routes, encryption. | Whole templates. |

Each acceptance criterion gets one test for each case under its Example in the phase file, each condition in its Definition, each boundary, and one allowed case next to each refused one.

## Structure

Every test has three parts:

- **given**: the state before the action. A `describe('given ...')` that builds it in `beforeEach`.
- **when**: one action: one call to the code under test, one API request, or in Playwright the steps of one user task that end in one submit, such as filling a form and pressing Save.
- **then**: the results of that action.

```ts
describe('AC-7.06 a leave request is refused when it breaks a rule', () => {
  describe('given An has 3.5 days of annual leave', () => {
    let an: Actor;

    beforeEach(async () => {
      world.setNow('2027-09-01T09:00:00+07:00');
      an = await addEmployee('NV101', 'Nguyễn Văn An', { availableDays: 3.5 });
    });

    it('when An asks for 4 days, then it is refused as over the balance', async () => {
      const response = await requestLeave(an, { from: '2027-09-13', to: '2027-09-16' });

      expect(readError(response).code).toBe('LEAVE_OVER_BALANCE');
    });

    it('when An asks for 3.5 days, then it is pending', async () => {
      const response = await requestLeave(an, { from: '2027-09-13', to: '2027-09-16', endHalf: 'MORNING' });

      expect(readData(response).status).toBe('PENDING');
    });
  });
});
```

- The outer `describe` is the acceptance criterion: its ID, then the criterion in a few words. A test that covers no criterion uses the name of the function, class or screen.
- The second `describe` is always `given ...`. One `given` holds as many `it('when ..., then ...')` as share its state.
- A test that needs another state gets its own `given`, even if it is the only test in it.
- The outer `describe` may have a `beforeEach` for the state all its `given` share, and the file may have one for what every test needs, such as a clean database and the logged-in users.
- A `given` may have no `beforeEach` when a `beforeEach` above it already builds its state; it still names that state.
- A `given` names a concrete state, with real names, values and dates: `given An has 3.5 days of annual leave`. For a pure function, it names the fixed data or condition all its cases share: `given the working days of 9 to 14 September 2027`, `given the company is in Vietnam, at UTC+7`.
- The title of an `it.each` row reads `when ..., then ...` too, with the values filled in: `when the moment is %s, then the day in Vietnam is %s`.
- Exactly two levels of `describe`.
- Playwright uses the same structure with `test.describe` and `test`.

## Best practice

- Put the state the tests share in the `beforeEach` of their `given`.
- Write one action per test and check only its results. In Playwright, an `await expect` between steps may wait for the page to be ready.
- Split the body of a test into setup, action and checks with blank lines.
- Put cases that differ only in their values in one `it.each`, one row a case; in Playwright, use a `for` loop.
- Set the time each test needs; test date logic around midnight, month end and year end.
- Find elements by visible text or ARIA role.
- Run API tests against the `emmaworks_test` database.
- Fake only what is outside the app: Cognito, SES and S3 in API tests (`apps/api/test/support/`), Cognito and the API in Playwright (`apps/web/e2e/support/`).
- Mock HTTP in web unit tests with `HttpTestingController`.
- Move service logic that needs a unit test into a pure function.

## Anti-patterns

- A test title that starts with `given`: the `given` is a `describe`.
- A test outside a `given` describe.
- A `given` inside a `given`.
- A `given` that names no state, such as `given a day` or `given the service`.
- A setup helper that each test calls instead of a `beforeEach`.
- Two actions in one test, such as create then edit, or check in then check out.
- `// Given`, `// When`, `// Then` comments.
- A test that depends on the current date, the machine's time zone, the order tests run in, or data another test made.
- Mocking Prisma or the database.
- Reading component fields in a component test.
- Testing business rules in Playwright.
- Full-template snapshot tests in infra.
