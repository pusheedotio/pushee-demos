// The Pushee SDK is linked from ../../.sdks (`file:` dependency, not on npm yet). Watch that folder
// and resolve every package from this app's node_modules only, so React and React Native are never
// loaded twice (the SDK folder has its own dev copies for its unit tests).
// Delete this file once the app depends on @pushee/react-native-expo from npm.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const sdkRoot = path.resolve(projectRoot, '../../.sdks/pushee-react-native');
const escape = (p) => p.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [sdkRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.disableHierarchicalLookup = true;
config.resolver.blockList = [new RegExp(`^${escape(path.join(sdkRoot, 'node_modules'))}\\/.*$`)];

module.exports = config;
