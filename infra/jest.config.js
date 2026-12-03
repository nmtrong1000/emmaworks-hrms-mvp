/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  // The import alias of tsconfig.json.
  moduleNameMapper: { '^@infra/(.*)$': '<rootDir>/$1' },
};
