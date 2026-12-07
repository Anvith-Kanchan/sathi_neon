const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const repositoryRoot = path.resolve(projectRoot, '..');
const config = getDefaultConfig(projectRoot);

// ClearSign reuses the audited platform-independent implementation from
// frontend/src. Watch the repository root so Metro can resolve those modules.
config.watchFolders = [...new Set([...(config.watchFolders ?? []), repositoryRoot])];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(repositoryRoot, 'node_modules'),
];
config.resolver.assetExts = [...new Set([...config.resolver.assetExts, 'task'])];

module.exports = config;
