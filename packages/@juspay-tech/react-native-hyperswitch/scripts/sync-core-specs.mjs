#!/usr/bin/env node
// Copies client-core's codegen specs into src/codegen/core for codegen. Flag: --check.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(pkgRoot, '..', 'hyperswitch-client-core', 'src', 'specs');
const targetDir = path.join(pkgRoot, 'src', 'codegen', 'core');
const header =
  '// GENERATED from client-core/src/specs by scripts/sync-core-specs.mjs; do not edit.\n';

const check = process.argv.includes('--check');

if (!existsSync(sourceDir)) {
  console.error(`client-core specs not found at ${sourceDir}. Run: git submodule update --init --recursive`);
  process.exit(1);
}

const isSpec = (name) => /\.(ts|tsx|js)$/.test(name) && !name.endsWith('.d.ts');
const expected = new Map(
  readdirSync(sourceDir)
    .filter(isSpec)
    .map((name) => [name, header + readFileSync(path.join(sourceDir, name), 'utf8')])
);
const actual = existsSync(targetDir) ? readdirSync(targetDir).filter(isSpec) : [];

if (check) {
  const problems = [];
  for (const [name, content] of expected) {
    const file = path.join(targetDir, name);
    if (!existsSync(file)) problems.push(`missing ${name}`);
    else if (readFileSync(file, 'utf8') !== content) problems.push(`out of date ${name}`);
  }
  for (const name of actual) if (!expected.has(name)) problems.push(`stale ${name}`);
  if (problems.length) {
    console.error(`src/codegen/core does not match client-core/src/specs:\n  ${problems.join('\n  ')}\nRun: yarn sync:specs`);
    process.exit(1);
  }
  console.log(`codegen specs match client-core (${expected.size} files)`);
} else {
  mkdirSync(targetDir, { recursive: true });
  for (const name of actual) if (!expected.has(name)) rmSync(path.join(targetDir, name));
  for (const [name, content] of expected) writeFileSync(path.join(targetDir, name), content);
  console.log(`synced ${expected.size} codegen specs into src/codegen/core`);
}
