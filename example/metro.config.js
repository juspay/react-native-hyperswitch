const path = require('path');
const { getDefaultConfig } = require('@react-native/metro-config');
const { withMetroConfig } = require('react-native-monorepo-config');

const root = path.resolve(__dirname, '..');

const escape = (value) => value.replace(/[|\\{}()[\]^$+*?.-]/g, '\\$&');
const sep = '[/\\\\]';

/**
 * Metro configuration
 * https://facebook.github.io/metro/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = withMetroConfig(getDefaultConfig(__dirname), {
  root,
  dirname: __dirname,
});

// Extend withMetroConfig's blockList instead of replacing it.
config.resolver.blockList = [
  ...[config.resolver.blockList].flat().filter(Boolean),
  // client-core is a separate RN app with its own node_modules: never crawl it or the wrapper's copy.
  ...[
    'packages/@juspay-tech/hyperswitch-client-core',
    'packages/@juspay-tech/react-native-hyperswitch/client-core',
  ].map(
    (dir) => new RegExp(`^${escape(path.join(root, dir))}(${sep}|$)`)
  ),
  // Native build output inside workspace packages.
  new RegExp(
    `^${escape(path.join(root, 'packages'))}${sep}.+${sep}(ios${sep}(Pods|build)|android${sep}(app${sep})?(build|\\.cxx|\\.gradle))(${sep}|$)`
  ),
];

config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  '@juspay-tech/react-native-hyperswitch': path.resolve(
    root,
    'packages/@juspay-tech/react-native-hyperswitch'
  ),
  '@juspay-tech/react-native-hyperswitch-payment-methods': path.resolve(
    root,
    'packages/@juspay-tech/react-native-hyperswitch-payment-methods'
  ),
  '@juspay-tech/react-native-hyperswitch-vault': path.resolve(
    root,
    'packages/@juspay-tech/react-native-hyperswitch-vault'
  ),
  '@juspay-tech/react-native-hyperswitch-scancard': path.resolve(
    root,
    'packages/@juspay-tech/react-native-hyperswitch-scancard'
  ),
  '@juspay-tech/react-native-hyperswitch-paypal': path.resolve(
    root,
    'packages/@juspay-tech/react-native-hyperswitch-paypal'
  ),
};

module.exports = config;