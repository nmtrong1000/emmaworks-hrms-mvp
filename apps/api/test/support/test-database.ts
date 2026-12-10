/** The database of the API tests when DB_TEST_URL is not set: the Docker Compose server. */
const DEFAULT_TEST_DATABASE_URL = 'postgresql://emmaworks:emmaworks@localhost:5432/emmaworks_test';

/**
 * Connection string of the API tests' own database. The tests empty every table, so they refuse a
 * database whose name does not end in `_test`, such as the local development one.
 */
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
