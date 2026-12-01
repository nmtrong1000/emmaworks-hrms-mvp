/** API tests: Supertest against the app and the local PostgreSQL from Docker Compose. */
/** @type {import('jest').Config} */
module.exports = {
  rootDir: '..',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testRegex: '\\.api-spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
};
