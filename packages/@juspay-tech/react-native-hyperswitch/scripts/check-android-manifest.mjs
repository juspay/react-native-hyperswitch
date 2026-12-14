#!/usr/bin/env node
// Fails when the wrapper's manifest and client-core's differ in activities or permissions.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE_PACKAGE = 'io.hyperswitch';

function parse(file) {
  const xml = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const attrs = (tag) =>
    Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
  const permissions = [...xml.matchAll(/<uses-permission\b([^>]*)\/?>/g)].map((m) => attrs(m[1])['android:name']).sort();
  const activities = {};
  for (const m of xml.matchAll(/<activity\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1]);
    const name = a['android:name'].startsWith('.') ? CORE_PACKAGE + a['android:name'] : a['android:name'];
    delete a['android:name'];
    delete a['tools:targetApi'];
    activities[name] = a;
  }
  return { permissions, activities };
}

const core = parse(path.join(pkgRoot, '../hyperswitch-client-core/android/hyperswitch-sdk-android/src/main/AndroidManifest.xml'));
const wrapper = parse(path.join(pkgRoot, 'android/src/main/AndroidManifest.xml'));

const problems = [];
if (JSON.stringify(core.permissions) !== JSON.stringify(wrapper.permissions)) {
  problems.push(`permissions differ: client-core ${core.permissions.join(', ')} / wrapper ${wrapper.permissions.join(', ')}`);
}
for (const name of new Set([...Object.keys(core.activities), ...Object.keys(wrapper.activities)])) {
  const a = core.activities[name];
  const b = wrapper.activities[name];
  if (!a) problems.push(`${name} is declared only in the wrapper`);
  else if (!b) problems.push(`${name} is missing from the wrapper`);
  else if (JSON.stringify(Object.entries(a).sort()) !== JSON.stringify(Object.entries(b).sort())) {
    problems.push(`${name} attributes differ:\n      client-core ${JSON.stringify(a)}\n      wrapper     ${JSON.stringify(b)}`);
  }
}
if (problems.length) {
  console.error(`android/src/main/AndroidManifest.xml is out of step with client-core:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Android manifest matches client-core (${Object.keys(core.activities).length} activities)`);
