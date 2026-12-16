# Tests

## Which kind of test

Test each rule once, at the lowest level that can catch its bug.

| Kind | Write one for | Not for |
| --- | --- | --- |
| Unit | Logic with branches that runs without the database or the browser: calculations, date rules, validation, mapping. | Code that only passes calls between layers; with everything mocked, nothing is left to check. |
| API | Every route and every case of each acceptance criterion: each boundary, each role allowed and refused, database constraints, the audit log, the emails sent. | A calculation a unit test covers: one case shows the route uses it. |
| End-to-end | The main flow of each screen, the happy path only. | Business rules: the API tests cover them. |

## All tests

### DO

- Write the cases of each acceptance criterion: one for each example in its row of the phase file, one for each condition in its sentence, one for each boundary, and one allowed case next to each refused one.
- Check one case per test: one action and its results.
- Put cases that differ only in their values in one `it.each`, one row a case.
- Test date logic around midnight, month end and year end.
- Set the time each test needs in the test.

### DON'T

- Depend on the current date or the machine's time zone.
- Depend on the order tests run in, or on data another test made.

## Web

### DO

- Unit test in Jest the services and stores with logic (caching, merging state, mapping), guards, pipes, validators and model mapping.
- Mock HTTP in unit tests with `HttpTestingController`.
- Test a component that has display logic, such as a button hidden by role, a form error or an empty state.
- Render a component under test with `TestBed.createComponent`.
- Find elements by visible text or ARIA role.
- Write a Playwright test for the main flow of each screen.
- Fake Cognito and the API in the browser in Playwright tests (`apps/web/e2e/support/`).

### DON'T

- Unit test a service that only calls HTTP.
- Test a component that only shows data.
- Read component fields in a component test.
- Test business rules in Playwright.

## API

### DO

- Unit test pure functions, wherever they live, such as `helpers/` and `common/datetime/`.
- Move service logic that needs a unit test into a pure function.
- Write a Supertest test for every route.
- Run API tests against the `emmaworks_test` database.
- Cover every role on each route, allowed and refused.
- Fake only what is outside the app: Cognito, SES and S3 (`apps/api/test/support/fakes.ts`).
- Create the data each test needs in the test or its `beforeEach`.

### DON'T

- Mock Prisma or the database.
- Write end-to-end tests.

## Infra

### DO

- Check with CDK assertions the properties that protect data and access: removal policies, public access blocks, the authorizer on routes, encryption.

### DON'T

- Use full-template snapshot tests.
- Write end-to-end tests: the smoke checks after DEPLOY STAGING take their place.

## Structure

```ts
describe('AC-7.06 a leave request is refused when it breaks a rule', () => {
  beforeEach(() => world.setNow('2027-09-01T09:00:00+07:00'));

  describe('given An has 3.5 days of annual leave', () => {
    let an: Actor;

    beforeEach(async () => {
      an = await addEmployee('NV101', 'Nguyễn Văn An', { availableDays: 3.5 });
    });

    it('when An asks for 4 days, then it is refused as over the balance', async () => {
      const response = await requestLeave(an, { from: '2027-09-13', to: '2027-09-16' });

      expect(readError(response).code).toBe('LEAVE_OVER_BALANCE');
    });
  });
});
```

- The outer `describe` is the acceptance criterion the tests cover: its ID, then the criterion in a few words. A test that covers no criterion uses the name of the function, class or screen.
- A second `describe` starts with `given` and sets up what its tests share in `beforeEach`. A setup used by one test only stays in that test.
- An API or end-to-end test reads `when ..., then ...`. A unit test of a pure function names the case directly: `counts the month of a start on its first day`.
- At most two levels of `describe`.
- The body of a test is three blocks split by blank lines: setup, action, checks. No `// Given` comments.
- Playwright tests follow the same structure with `test.describe` and `test`.
