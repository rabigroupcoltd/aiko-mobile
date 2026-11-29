const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.blockList = [
  ...config.resolver.blockList,
  /[\\/]android[\\/](?:app[\\/])?build(?:[\\/]|$)/,
  /[\\/]\.gradle(?:[\\/]|$)/,
  /[\\/]\.cxx(?:[\\/]|$)/,
  /[\\/]ios[\\/](?:Pods|build)(?:[\\/]|$)/,
];

// Web (customer PWA) only: swap native-only packages for browser versions.
// The native app is untouched — these apply only when platform === 'web'.
const WEB_ALIASES = {
  '@maplibre/maplibre-react-native': path.resolve(__dirname, 'src/web/maplibreReactNative.tsx'),
};

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_ALIASES[moduleName]) {
    return { type: 'sourceFile', filePath: WEB_ALIASES[moduleName] };
  }
  return defaultResolve
    ? defaultResolve(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
