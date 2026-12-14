#!/usr/bin/env node
// Copies the client-core sources this package ships into ./client-core. Flags: --check, --force.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const coreDir = path.join(pkgRoot, '..', 'hyperswitch-client-core');
const copyDir = path.join(pkgRoot, 'client-core');
const check = process.argv.includes('--check');
const force = process.argv.includes('--force');

// The copy holds what package.json ships from client-core.
const shipped = JSON.parse(readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'))
  .files.filter((entry) => entry.startsWith('client-core/'))
  .map((entry) => entry.slice('client-core/'.length));

const missing = shipped.find((entry) => !existsSync(path.join(coreDir, entry)));
if (missing) {
  console.error(`client-core sources not found at ${path.join(coreDir, missing)}. Run: git submodule update --init --recursive`);
  process.exit(1);
}

// Dotfiles are not shipped.
const filesUnder = (dir, rel) => {
  const full = path.join(dir, rel);
  if (!existsSync(full)) return [];
  if (!statSync(full).isDirectory()) return [rel];
  return readdirSync(full)
    .filter((name) => !name.startsWith('.'))
    .flatMap((name) => filesUnder(dir, path.join(rel, name)));
};
const same = (a, b) => statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));

const wanted = new Set(shipped.flatMap((entry) => filesUnder(coreDir, entry)));
const stale = filesUnder(copyDir, '').filter((rel) => !wanted.has(rel));
const changed = [...wanted].filter((rel) => {
  const to = path.join(copyDir, rel);
  return !existsSync(to) || !same(path.join(coreDir, rel), to);
});

if (check) {
  const problems = [...changed.map((rel) => `out of date ${rel}`), ...stale.map((rel) => `stale ${rel}`)];
  if (problems.length) {
    console.error(`client-core/ does not match the submodule:\n  ${problems.join('\n  ')}\nRun: yarn sync:core`);
    process.exit(1);
  }
  console.log(`client-core/ matches the submodule (${wanted.size} files)`);
  process.exit(0);
}

// A copy takes its source's time, so a newer one was edited in place.
const edited = changed.filter((rel) => {
  const to = path.join(copyDir, rel);
  return existsSync(to) && statSync(to).mtimeMs > statSync(path.join(coreDir, rel)).mtimeMs;
});
if (edited.length && !force) {
  console.error(
    `Edited in the generated copy:\n  ${edited.map((rel) => path.join('client-core', rel)).join('\n  ')}\n` +
      `Make the change under ${coreDir}, or discard it with: yarn sync:core --force`
  );
  process.exit(1);
}

for (const rel of stale) {
  rmSync(path.join(copyDir, rel));
  // Folders a removal left empty go too.
  for (let dir = path.dirname(path.join(copyDir, rel)); dir !== copyDir && !readdirSync(dir).length; dir = path.dirname(dir)) rmdirSync(dir);
}
for (const rel of changed) {
  const from = path.join(coreDir, rel);
  const to = path.join(copyDir, rel);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
  const { atime, mtime } = statSync(from);
  utimesSync(to, atime, mtime);
}
console.log(`client-core/: ${wanted.size} files, ${changed.length} copied, ${stale.length} removed`);
