#!/usr/bin/env node
// Builds one SDK bundle per React Native minor. Flags: --only, --update-locks, --prune, --check.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as fsConstants, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const coreDir = path.join(pkgRoot, '..', 'hyperswitch-client-core');
const manifestPath = path.join(pkgRoot, 'bundle-manifest.json');
const variantsPath = path.join(pkgRoot, 'scripts', 'bundle-variants.json');
const locksDir = path.join(pkgRoot, 'scripts', 'bundle-locks');
const workRoot = process.env.HYPERSWITCH_BUNDLE_WORK_DIR
  ? path.resolve(process.env.HYPERSWITCH_BUNDLE_WORK_DIR)
  : path.join(os.homedir(), '.cache', 'hyperswitch-rn-bundles');

// The native hosts look the bundle up by this name.
const BUNDLES_DIR = 'bundles';
const PLATFORMS = ['ios', 'android'];
const bundlePath = (minor, platform) => `${BUNDLES_DIR}/${minor}/${platform}/hyperswitch.payments.bundle`;
const ENTRY_FILE = 'index.payments.js';

// Not copied into a variant's workspace.
const WORKSPACE_EXCLUDES = new Set(['.git', 'ios', 'android', 'node_modules', 'patches', '.env']);
// Pinned per variant besides react-native and react, and tooling that bundling does not use.
const RN_TOOLCHAIN = ['@react-native/babel-preset', '@react-native/metro-config'];
const UNUSED_TOOLING = ['@react-native/eslint-config', '@react-native/jest-preset', '@react-native/typescript-config'];
const CLI_TOOLCHAIN = ['@react-native-community/cli', '@react-native-community/cli-platform-android', '@react-native-community/cli-platform-ios'];

// Optional keys: inlined as "" when absent. Every other key the bundle reads is required.
const OPTIONAL_ENV = ['SENTRY_DSN', 'SENTRY_ENV'];
// Inside a merchant's app the SDK must never initialise the merchant's native Sentry client.
const FORCED_ENV = { SENTRY_ENABLE_NATIVE: 'false' };

const fail = (message) => {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
};

const run = (cmd, args, opts = {}) => {
  const res = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (res.error) fail(`${cmd} ${args.join(' ')}: ${res.error.message}`);
  if (res.status !== 0) fail(`${cmd} ${args.join(' ')} exited with ${res.status}`);
};

const git = (args, cwd = coreDir) => {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (res.status !== 0) fail(`git ${args.join(' ')} failed in ${cwd}: ${res.stderr.trim()}`);
  // trimEnd: `git submodule status` lines start with a meaningful status column.
  return res.stdout.trimEnd();
};

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

const argValue = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1] ?? fail(`${name} needs a value`);
};

function readVariants() {
  const { variants } = JSON.parse(readFileSync(variantsPath, 'utf8'));
  for (const [minor, v] of Object.entries(variants)) {
    if (!/^0\.\d+$/.test(minor)) fail(`bundle-variants.json: "${minor}" is not a React Native minor (e.g. "0.88")`);
    if (!v['react-native']?.startsWith(`${minor}.`)) fail(`bundle-variants.json: ${minor} pins react-native ${v['react-native']}`);
    if (!v.react || !v.cli) fail(`bundle-variants.json: ${minor} needs react and cli versions`);
  }
  return variants;
}

function describeSubmodule() {
  if (!existsSync(path.join(coreDir, 'package.json'))) {
    fail('client-core is not checked out. Run: git submodule update --init --recursive');
  }
  const submodules = {};
  for (const line of git(['submodule', 'status']).split('\n').filter(Boolean)) {
    // " <sha> <path>", prefixed '-' when not initialised, '+' when off the pinned commit
    const match = line.match(/^([ +\-U])([0-9a-f]{40}) (\S+)/);
    if (!match) fail(`cannot parse submodule status line: ${line}`);
    const [, state, sha, subPath] = match;
    if (state === '-') fail(`client-core/${subPath} is not initialised. Run: git submodule update --init --recursive`);
    if (state !== ' ') fail(`client-core/${subPath} is not at the commit client-core pins (${state}). Run: git -C ${coreDir} submodule update`);
    submodules[subPath] = sha;
  }
  const dirty = git(['status', '--porcelain']) !== '';
  const pkg = JSON.parse(readFileSync(path.join(coreDir, 'package.json'), 'utf8'));
  return {
    commit: git(['rev-parse', 'HEAD']),
    version: pkg.version,
    submodules,
    dirty,
    dependencies: Object.keys(pkg.dependencies ?? {}),
  };
}

// Every process.env key client-core's sources in [root] read (after the ReScript build).
function referencedEnvKeys(root) {
  const keys = new Set();
  for (const dir of ['src', path.join('shared-code', 'sdk-utils')]) {
    for (const rel of readdirSync(path.join(root, dir), { recursive: true })) {
      if (!/\.(js|jsx|ts|tsx|mjs|cjs)$/.test(rel) || rel.includes('node_modules') || rel.includes('__tests__')) continue;
      const code = readFileSync(path.join(root, dir, rel), 'utf8');
      for (const m of code.matchAll(/process\.env(?:\.([A-Z_][A-Z0-9_]*)|\[["']([A-Z_][A-Z0-9_]*)["']\])/g)) keys.add(m[1] ?? m[2]);
    }
  }
  keys.delete('NODE_ENV');
  return [...keys].sort();
}

function readEnvFile(referenced) {
  const file = process.env.HYPERSWITCH_BUNDLE_ENV_FILE
    ? path.resolve(process.env.HYPERSWITCH_BUNDLE_ENV_FILE)
    : path.join(pkgRoot, '.env.bundle');
  const required = referenced.filter((k) => !OPTIONAL_ENV.includes(k) && !(k in FORCED_ENV));
  if (!existsSync(file)) {
    fail(`bundle env file not found: ${file}\n  Create it (it is gitignored) with: ${required.join(', ')} (optional: ${OPTIONAL_ENV.join(', ')})`);
  }
  const values = {};
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) fail(`malformed line in ${file}: ${line}`);
    let value = line.slice(eq + 1).trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    values[line.slice(0, eq).trim()] = value;
  }
  const missing = required.filter((key) => !values[key]);
  if (missing.length) fail(`${file} is missing values for: ${missing.join(', ')}`);
  for (const key of Object.keys(FORCED_ENV)) {
    if (key in values && values[key] !== FORCED_ENV[key]) fail(`${file} sets ${key}; the wrapper's bundles always use ${key}=${FORCED_ENV[key]}`);
  }
  const unused = Object.keys(values).filter((k) => !referenced.includes(k));
  if (unused.length) console.warn(`⚠ ${path.basename(file)} sets keys the bundle does not read: ${unused.join(', ')}`);
  const env = {};
  for (const key of referenced) env[key] = values[key] ?? '';
  return { file, env: { ...env, ...FORCED_ENV } };
}

// No package-manager lifecycle variables, and none of the bundle keys from the shell.
function cleanEnv(extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(npm_|YARN_|BERRY_)/i.test(key) || key === 'INIT_CWD' || key === 'PROJECT_CWD') continue;
    // No bundle configuration may come from the developer's shell.
    if (/^(HYPERSWITCH_|SENTRY_)|_ASSETS_END_POINT$/.test(key)) continue;
    env[key] = value;
  }
  return { ...env, ...extra };
}


// A copy of client-core's JS sources whose package.json pins [toolchain], installed.
function prepareWorkspace(minor, toolchain, updateLocks) {
  const dir = path.join(workRoot, minor);
  mkdirSync(dir, { recursive: true });
  // Sources are copied afresh every build; the install is kept while its inputs are unchanged.
  for (const entry of readdirSync(dir)) {
    if (entry !== 'node_modules') rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
  for (const entry of readdirSync(coreDir)) {
    if (WORKSPACE_EXCLUDES.has(entry)) continue;
    cpSync(path.join(coreDir, entry), path.join(dir, entry), { recursive: true, mode: fsConstants.COPYFILE_FICLONE });
  }

  const pkg = JSON.parse(readFileSync(path.join(coreDir, 'package.json'), 'utf8'));
  const pin = (name, version) => {
    for (const field of ['dependencies', 'devDependencies']) if (pkg[field]?.[name]) pkg[field][name] = version;
  };
  pin('react-native', toolchain['react-native']);
  pin('react', toolchain.react);
  pin('react-dom', toolchain.react);
  pin('react-test-renderer', toolchain.react);
  for (const name of RN_TOOLCHAIN) pin(name, toolchain['react-native']);
  for (const name of UNUSED_TOOLING) for (const field of ['dependencies', 'devDependencies']) delete pkg[field]?.[name];
  for (const name of CLI_TOOLCHAIN) pin(name, toolchain.cli);
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');

  // client-core's own lock is the starting point when (re)resolving a variant's.
  const lock = path.join(locksDir, `${minor}.yarn.lock`);
  const immutable = !updateLocks;
  if (immutable) {
    if (!existsSync(lock)) fail(`no lockfile for React Native ${minor}. Run: yarn build:bundles --update-locks --only ${minor}`);
    copyFileSync(lock, path.join(dir, 'yarn.lock'));
  }
  const inputs = createHash('sha256').update(readFileSync(path.join(dir, 'package.json'))).update(readFileSync(path.join(dir, 'yarn.lock'))).digest('hex');
  const stamp = path.join(dir, 'node_modules', '.hyperswitch-wrapper-install');
  if (!(immutable && existsSync(stamp) && readFileSync(stamp, 'utf8') === inputs)) {
    console.log(`Installing client-core dependencies for React Native ${toolchain['react-native']}…`);
    const res = spawnSync('corepack', ['yarn', 'install', ...(immutable ? ['--immutable'] : [])], {
      cwd: dir,
      stdio: 'inherit',
      env: cleanEnv({ YARN_ENABLE_IMMUTABLE_INSTALLS: String(immutable) }),
    });
    if (res.status !== 0) {
      fail(
        immutable
          ? `installing React Native ${minor}'s workspace failed. If client-core's dependencies changed, run: yarn build:bundles --update-locks`
          : `installing React Native ${minor}'s workspace failed`
      );
    }
    if (!immutable) {
      mkdirSync(locksDir, { recursive: true });
      copyFileSync(path.join(dir, 'yarn.lock'), lock);
      console.log(`Wrote ${path.relative(pkgRoot, lock)}; commit it with the bundles.`);
    }
    writeFileSync(stamp, immutable ? inputs : createHash('sha256').update(readFileSync(path.join(dir, 'package.json'))).update(readFileSync(lock)).digest('hex'));
  }
  const installed = (name) => JSON.parse(readFileSync(path.join(dir, 'node_modules', name, 'package.json'), 'utf8')).version;
  if (installed('react-native') !== toolchain['react-native']) fail(`React Native ${minor}'s workspace has react-native ${installed('react-native')}`);
  if (installed('react') !== toolchain.react) fail(`React Native ${minor}'s workspace has react ${installed('react')}`);
  applyCorePatches(dir);
  return dir;
}

// client-core's patches, where the variant installed the version they are for.
function applyCorePatches(dir) {
  const from = path.join(coreDir, 'patches');
  const to = path.join(dir, 'patches');
  for (const file of existsSync(from) ? readdirSync(from) : []) {
    const [, name, version] = file.match(/^(.+)\+([^+]+)\.patch$/) ?? [];
    const pkg = name && path.join(dir, 'node_modules', ...name.split('+'), 'package.json');
    if (!pkg || !existsSync(pkg) || JSON.parse(readFileSync(pkg, 'utf8')).version !== version) continue;
    mkdirSync(to, { recursive: true });
    copyFileSync(path.join(from, file), path.join(to, file));
  }
  if (existsSync(to)) run('corepack', ['yarn', 'patch-package'], { cwd: dir, env: cleanEnv() });
}

// Native modules the bundle may call; Android's SDK host registers only these.
function nativeDependencies(workspace, dependencies) {
  return dependencies
    .filter((name) => {
      const dir = path.join(workspace, 'node_modules', name);
      return existsSync(path.join(dir, 'android', 'build.gradle')) || existsSync(path.join(dir, 'android', 'build.gradle.kts'));
    })
    .sort();
}

function bundleVariant(minor, dir, envFileValues, outDir) {
  console.log(`\n▸ React Native ${minor}: compiling ReScript…`);
  run('corepack', ['yarn', 're:build'], { cwd: dir, env: cleanEnv() });
  const env = envFileValues(referencedEnvKeys(dir));
  const outputs = {};
  for (const platform of PLATFORMS) {
    console.log(`▸ React Native ${minor}: bundling ${platform}…`);
    const out = path.join(outDir, `${minor}-${platform}.bundle`);
    run(
      path.join(dir, 'node_modules', '.bin', 'react-native'),
      ['bundle', '--reset-cache', '--dev', 'false', '--minify', 'true', '--platform', platform, '--entry-file', ENTRY_FILE, '--bundle-output', out],
      { cwd: dir, env: cleanEnv({ ...env, NODE_ENV: 'production' }) }
    );
    const code = readFileSync(out, 'utf8');
    // client-core's own keys must all be inlined; third-party code guards its own.
    const leftovers = Object.keys(env).filter((key) => new RegExp(`process\\.env\\.${key}\\b`).test(code));
    if (leftovers.length) fail(`${minor} ${platform} bundle still reads ${leftovers.map((k) => `process.env.${k}`).join(', ')} at runtime.`);
    if (statSync(out).size < 1_000_000) fail(`${minor} ${platform} bundle is suspiciously small (${statSync(out).size} bytes)`);
    outputs[platform] = out;
  }
  return { env, outputs };
}

function build() {
  const variants = readVariants();
  const only = argValue('--only')?.split(',').map((m) => m.trim());
  const updateLocks = process.argv.includes('--update-locks');
  for (const minor of only ?? []) if (!variants[minor]) fail(`--only ${minor}: not in bundle-variants.json`);
  const selected = only ?? Object.keys(variants);

  const core = describeSubmodule();
  if (core.dirty) {
    console.warn('⚠ client-core has uncommitted changes: these bundles can be used locally but not published.');
  }
  if (existsSync(path.join(coreDir, '.env'))) {
    fail('client-core/.env exists. react-native-dotenv would read it; remove it so only the bundle env file applies.');
  }

  // Bundles of variants not rebuilt now stay only if they were built from this client-core.
  let previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
  if (only) {
    const sameCore = previous?.clientCore?.commit === core.commit && JSON.stringify(previous?.clientCore?.submodules) === JSON.stringify(core.submodules) && !previous?.clientCore?.dirty && !core.dirty;
    const kept = Object.keys(variants).filter((m) => !selected.includes(m));
    if (!sameCore && kept.some((m) => previous?.variants?.[m])) {
      fail(`the other variants (${kept.join(', ')}) were built from a different client-core. Build them all: yarn build:bundles`);
    }
  } else {
    previous = null;
  }

  let envFile;
  const envFileValues = (referenced) => {
    const { file, env } = readEnvFile(referenced);
    envFile = file;
    return env;
  };

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'hyperswitch-bundles-'));
  // Also when a step fails (fail() exits) or the build is interrupted.
  process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130));
  const built = {};
  let env;
  let deps;
  try {
    for (const minor of selected) {
      const dir = prepareWorkspace(minor, variants[minor], updateLocks);
      const result = bundleVariant(minor, dir, envFileValues, tmp);
      if (env && JSON.stringify(env) !== JSON.stringify(result.env)) fail(`React Native ${minor}'s bundle reads different env keys from the others`);
      env = result.env;
      deps ??= nativeDependencies(dir, core.dependencies);
      built[minor] = result.outputs;
      if (process.argv.includes('--prune')) rmSync(dir, { recursive: true, force: true });
    }
    if (previous && JSON.stringify(previous.env?.keys) !== JSON.stringify(Object.keys(env).sort())) {
      fail('the env keys changed since the other variants were built. Build them all: yarn build:bundles');
    }
    // Only now that every variant built: replace what is on disk.
    if (!only) rmSync(path.join(pkgRoot, BUNDLES_DIR), { recursive: true, force: true });
    for (const [minor, outputs] of Object.entries(built)) {
      rmSync(path.join(pkgRoot, BUNDLES_DIR, minor), { recursive: true, force: true });
      for (const [platform, out] of Object.entries(outputs)) {
        const dest = path.join(pkgRoot, bundlePath(minor, platform));
        mkdirSync(path.dirname(dest), { recursive: true });
        renameSync(out, dest);
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  const describe = (minor) => ({
    reactNative: variants[minor]['react-native'],
    react: variants[minor].react,
    bundles: Object.fromEntries(
      PLATFORMS.map((platform) => {
        const file = path.join(pkgRoot, bundlePath(minor, platform));
        return [platform, { path: bundlePath(minor, platform), sha256: sha256(file), bytes: statSync(file).size }];
      })
    ),
  });
  const manifest = {
    clientCore: {
      commit: core.commit,
      version: core.version,
      submodules: core.submodules,
      dirty: core.dirty,
    },
    entryFile: ENTRY_FILE,
    env: {
      keys: Object.keys(env).sort(),
      sentryDsn: env.SENTRY_DSN !== '',
      sentryEnableNative: env.SENTRY_ENABLE_NATIVE !== 'false',
    },
    nativeDependencies: previous && !deps ? previous.nativeDependencies : deps,
    variants: Object.fromEntries(Object.keys(variants).filter((m) => built[m] || previous?.variants?.[m]).map((m) => [m, describe(m)])),
  };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\n✔ Bundles for React Native ${selected.join(', ')} built from client-core ${core.commit.slice(0, 10)} (${core.version}) with ${path.relative(pkgRoot, envFile)}`);
}

function check() {
  if (!existsSync(manifestPath)) fail('bundle-manifest.json is missing. Run: yarn build:bundles');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const variants = readVariants();
  const core = describeSubmodule();
  const problems = [];
  if (core.dirty) problems.push('client-core has uncommitted changes');
  if (manifest.clientCore?.dirty) problems.push('the bundles were built from a client-core with uncommitted changes');
  if (manifest.clientCore?.commit !== core.commit) {
    problems.push(`bundles were built from client-core ${manifest.clientCore?.commit}, but ${core.commit} is checked out`);
  }
  if (JSON.stringify(manifest.clientCore?.submodules) !== JSON.stringify(core.submodules)) {
    problems.push('client-core submodules differ from the ones the bundles were built with');
  }
  if (manifest.env?.sentryEnableNative !== false) problems.push('bundles were built with native Sentry enabled');
  for (const [minor, toolchain] of Object.entries(variants)) {
    const recorded = manifest.variants?.[minor];
    if (!recorded) {
      problems.push(`no bundles for React Native ${minor}`);
      continue;
    }
    if (recorded.reactNative !== toolchain['react-native']) problems.push(`React Native ${minor}'s bundles were built with ${recorded.reactNative}, not ${toolchain['react-native']}`);
    if (!existsSync(path.join(locksDir, `${minor}.yarn.lock`))) problems.push(`scripts/bundle-locks/${minor}.yarn.lock is missing`);
    for (const platform of PLATFORMS) {
      const rel = bundlePath(minor, platform);
      const file = path.join(pkgRoot, rel);
      if (!existsSync(file)) problems.push(`${rel} is missing`);
      else if (recorded.bundles?.[platform]?.sha256 !== sha256(file)) problems.push(`${rel} does not match bundle-manifest.json`);
    }
  }
  // The podspec and build.gradle choose among the directories present, so nothing else may be there.
  const dirs = existsSync(path.join(pkgRoot, BUNDLES_DIR)) ? readdirSync(path.join(pkgRoot, BUNDLES_DIR)) : [];
  for (const entry of dirs) if (!variants[entry]) problems.push(`${BUNDLES_DIR}/${entry} is not a variant in bundle-variants.json`);
  for (const minor of Object.keys(manifest.variants ?? {})) if (!variants[minor]) problems.push(`bundle-manifest.json lists React Native ${minor}, which bundle-variants.json does not`);
  if (problems.length) fail(`bundles are not publishable:\n  - ${problems.join('\n  - ')}\n  Run: yarn build:bundles`);
  console.log(`bundles for React Native ${Object.keys(variants).join(', ')} match client-core ${core.commit.slice(0, 10)}`);
}

if (process.argv.includes('--check')) check();
else build();
