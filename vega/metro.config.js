const path = require('path');
const root = __dirname;
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
// The React Native CLI installs this resolver (react-native -> @amazon-devices/react-native-kepler on Vega) unless the
// project defines its own resolveRequest, so keep it and put the aliases in front of it.
const { reactNativePlatformResolver } = require(path.join(root, 'node_modules/@react-native/community-cli-plugin/dist/utils/metroPlatformResolver.js')) // by file path: the package doesn't export it;
const platformResolver = reactNativePlatformResolver({ kepler: '@amazon-devices/react-native-kepler' });

/**
 * The Vega app is the same app as the Expo/Android one: its code lives in ../src and is bundled from there. Only what
 * has to differ on Vega is Vega-specific, in two ways:
 *   - `Foo.kepler.ts(x)` next to `Foo.ts(x)` in ../src replaces it (Metro prefers the `kepler` platform extension);
 *   - ALIASES below swap a package the shared code imports for the Vega package with the same API.
 */
const shared = path.resolve(root, '../src');

const ALIASES = {
  'expo-linear-gradient': '@amazon-devices/expo-linear-gradient',
  '@react-native-async-storage/async-storage': '@amazon-devices/react-native-async-storage__async-storage',
  'react-native-svg': '@amazon-devices/react-native-svg',
  // expo-video's player API, on top of the W3C media player (see platform/vegaVideo.tsx).
  'expo-video': path.resolve(root, 'platform/vegaVideo.tsx'),
};

const config = {
  watchFolders: [shared, path.resolve(root, '../assets')], // the shared code also require()s its images from ../assets
  resolver: {
    // Shared files sit outside this project, so Node's usual walk up from ../src would find the Expo app's
    // node_modules (a second copy of React). Resolve every package from this project's node_modules only.
    nodeModulesPaths: [path.resolve(root, 'node_modules')],
    disableHierarchicalLookup: true,
    resolveRequest: (context, moduleName, platform) => {
      const target = ALIASES[moduleName];
      return platformResolver(context, target ?? moduleName, platform);
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(root), config);
