/** API tests: Supertest against the app and the local PostgreSQL from Docker Compose. */
/** @type {import('jest').Config} */
module.exports = {
  rootDir: '..',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testRegex: '\\.api-spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  moduleNameMapper: {
    // The @api/ alias of tsconfig.json.
    '^@api/(.*)$': '<rootDir>/src/$1',
    // Imports written for Node's module resolution end in .js (the generated Prisma client); map them to the .ts source.
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
