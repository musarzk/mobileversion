const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Exclude server directory from being bundled
config.resolver.blockList = [
  /server\/.*/,
];

// Exclude server from watch folders
config.watchFolders = [__dirname];

// Intercept missing IntersectionObserver modules so EAS cloud builds don't fail
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.includes('intersectionobserver/IntersectionObserverEntry')) {
    return {
      filePath: path.resolve(__dirname, 'stubs/IntersectionObserverEntry.js'),
      type: 'sourceFile',
    };
  }
  if (moduleName.includes('intersectionobserver/IntersectionObserver')) {
    return {
      filePath: path.resolve(__dirname, 'stubs/IntersectionObserver.js'),
      type: 'sourceFile',
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
