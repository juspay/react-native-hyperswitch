#!/usr/bin/env node
// Asserts what the published tarball contains. Run after `yarn prepare`.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: pkgRoot, encoding: 'utf8' });
if (res.status !== 0) {
  console.error(res.stderr);
  process.exit(1);
}
// npm runs `prepare` before packing, and that build logs to stdout ahead of npm's JSON.
const [info] = JSON.parse(res.stdout.slice(res.stdout.search(/^\[$/m)));
const files = info.files.map((f) => f.path);
const has = (p) => files.includes(p);
const problems = [];

// One bundle per React Native minor and platform, and nothing else under bundles/.
const minors = Object.keys(JSON.parse(readFileSync(path.join(pkgRoot, 'scripts', 'bundle-variants.json'), 'utf8')).variants);
const bundles = minors.flatMap((m) => ['ios', 'android'].map((platform) => `bundles/${m}/${platform}/hyperswitch.payments.bundle`));

const required = [
  'package.json',
  'HyperswitchSdkReactNative.podspec',
  'react-native.config.js',
  'bundle-manifest.json',
  ...bundles,
  'android/build.gradle',
  'lib/commonjs/index.bundle.js',
  'lib/module/index.bundle.js',
  'client-core/LICENSE',
  'client-core/ios/hyperswitchSDK/Shared/Hyperswitch.swift',
  'client-core/ios/hyperswitchSDK/ReactNative/SurfaceHost.swift',
  'client-core/ios/hyperswitchSDK/Core/NativeModule/RNViewManager.swift',
  'client-core/ios/hyperswitchSDK/Include/HyperReactPrelude.h',
  'client-core/android/hyperswitch-sdk-android/consumer-rules.pro',
  'client-core/android/hyperswitch-sdk-android/src/main/kotlin/io/hyperswitch/react/ReactNativeController.kt',
  'client-core/android/hyperswitch-sdk-android-react-native/src/main/kotlin/io/hyperswitch/react/SdkReactHost.kt',
  'client-core/android/hyperswitch-sdk-android-api/src/main/kotlin',
];
for (const p of required) {
  if (p.endsWith('kotlin') ? !files.some((f) => f.startsWith(p + '/')) : !has(p)) problems.push(`missing ${p}`);
}

const forbidden = [
  [/^client-core\/.*\.bundle$/, "client-core's own JS bundles"],
  [/(^|\/)\.git(\/|$)/, 'git metadata'],
  [/(^|\/)node_modules\//, 'node_modules'],
  [/(^|\/)Pods\//, 'CocoaPods output'],
  [/(^|\/)build\//, 'build output'],
  [/^client-core\/(src|web|shared-code|maestro|patches)\//, 'client-core JS sources'],
  [/^client-core\/ios\/(?!hyperswitchSDK\/)/, 'client-core iOS project files'],
  [/^client-core\/android\/(?!hyperswitch-sdk-android(-react-native|-api)?\/src\/main\/|hyperswitch-sdk-android\/consumer-rules\.pro$)/, 'client-core Android project files'],
  [/^client-core\/android\/[^/]+\/src\/main\/assets\//, "client-core's Android assets"],
  [/^client-core\/package\.json$/, "client-core's package.json"],
  [/^\.env/, 'env files'],
  [/^ios\/Resources\/|^android\/src\/main\/assets\//, 'a bundle outside bundles/'],
  [/^scripts\//, 'build scripts'],
];
for (const file of files) {
  if (file.startsWith('bundles/') && !bundles.includes(file)) problems.push(`ships an unexpected file under bundles/: ${file}`);
  for (const [pattern, what] of forbidden) {
    if (pattern.test(file)) problems.push(`ships ${what}: ${file}`);
  }
}

// About 4.5 MB per bundle, plus the sources.
const MAX_UNPACKED = (bundles.length * 5 + 10) * 1024 * 1024;
if (info.unpackedSize > MAX_UNPACKED) problems.push(`unpacked size ${info.unpackedSize} exceeds ${MAX_UNPACKED}`);

if (problems.length) {
  console.error(`Tarball check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Tarball OK: ${files.length} files, ${(info.unpackedSize / 1024 / 1024).toFixed(1)} MB unpacked, ${(info.size / 1024 / 1024).toFixed(1)} MB packed`);
