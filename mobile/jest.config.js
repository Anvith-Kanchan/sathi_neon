module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/tests/**/*.test.(ts|tsx)'],
  setupFilesAfterEnv: ['@testing-library/jest-native/extend-expect']
};
