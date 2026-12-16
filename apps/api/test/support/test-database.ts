const DEFAULT_TEST_DATABASE_URL = 'postgresql://emmaworks:emmaworks@localhost:5432/emmaworks_test';

/** Refuses a database whose name does not end in `_test`: the tests empty every table. */
export function getTestDatabaseUrl(): string {
  const url = process.env['DB_TEST_URL'] ?? DEFAULT_TEST_DATABASE_URL;
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(
      `API tests empty their database, so they run only on one whose name ends in _test, not "${name}"`,
    );
  }
  return url;
}
