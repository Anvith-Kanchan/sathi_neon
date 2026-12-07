module.exports = {
  // Keep Expo's SDK-matched resolver and transformIgnorePatterns. Overriding
  // transformIgnorePatterns here excluded expo-modules-core (an "expo-*" package)
  // and made Jest try to require its untransformed ESM entry as CommonJS.
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/**/*.test.(ts|tsx)'],
  // The mobile app intentionally imports platform-independent source from
  // ../frontend. Resolve those imports against the mobile workspace's modules.
  modulePaths: ['<rootDir>/node_modules'],
};
