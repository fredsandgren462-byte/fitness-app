/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  globalSetup: '<rootDir>/test/globalSetup.js',
  setupFilesAfterEnv: ['<rootDir>/test/setupAfterEnv.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.expo/'],
  // Screen tests render whole screens on a real SQLite database; the first one in a file also pays
  // for module loading. ~0.5 s here, but shared 2-core CI runners can be 5x slower.
  testTimeout: 20_000,
  collectCoverageFrom: ['src/domain/**/*.ts', '!src/domain/**/*.test.ts'],
};
