/** Unit tests: next to the code, no database. */
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testRegex: '\\.spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  moduleNameMapper: {
    // The @api/ alias of tsconfig.json.
    '^@api/(.*)$': '<rootDir>/src/$1',
    // Imports written for Node's module resolution end in .js (the generated Prisma client); map them to the .ts source.
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
