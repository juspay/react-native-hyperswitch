// How the vault reads the `environment` a caller names (VaultConfirm.normalizeEnvironment), which
// picks the API host, the logs host and the card-icon host. Runs on the ReScript output
// (`rescript` first).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeEnvironment, vaultBaseUrl } from '../src/VaultConfirm.bs.js';
import { host as cardIconHost } from '../src/CardIconUrls.bs.js';

test('a named environment is read in any case', () => {
  const cases = [
    ['SANDBOX', 'SANDBOX'],
    ['sandbox', 'SANDBOX'],
    ['Sandbox', 'SANDBOX'],
    ['PROD_EU', 'PROD_EU'],
    ['prod_eu', 'PROD_EU'],
    ['INTEG', 'INTEG'],
    ['integ', 'INTEG'],
    ['PROD', 'PROD'],
    ['prod', 'PROD'],
  ];
  for (const [given, expected] of cases) {
    assert.equal(normalizeEnvironment(given), expected, `${given}`);
  }
});

test('anything it cannot name is PROD', () => {
  for (const given of ['staging', 'sandboxx', ' sandbox', '', undefined, null, 42, {}]) {
    assert.equal(normalizeEnvironment(given), 'PROD', `${JSON.stringify(given)}`);
  }
});

test("a lowercase 'sandbox' reaches the sandbox hosts, and an unknown name the live ones", () => {
  assert.equal(vaultBaseUrl('sandbox'), 'https://app.hyperswitch.io/api');
  assert.equal(cardIconHost('sandbox'), 'https://beta.hyperswitch.io');
  assert.equal(vaultBaseUrl('staging'), 'https://live.hyperswitch.io/api');
  assert.equal(cardIconHost('staging'), 'https://checkout.hyperswitch.io');
});
