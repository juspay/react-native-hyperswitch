// The merchant-side wrappers' parts that need no React: the rule for when the native path may run,
// what is sent to the vault's own engine, and how its answers are read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DID_NOT_START, NO_NATIVE_MODULE, STOPPED, supports, whyNot } from '../src/native/rule.mjs';
import { fieldOut, formSettings, read, settingsChangedMessage, tokenizeResultOf } from '../src/native/out.mjs';
import { forwardingHandle, idleFieldHandle, refusingHandle, unsupportedError } from '../src/native/handle.mjs';
import { PROTOCOL_VERSION, TESTED_REACT_NATIVE } from '../src/hosted/protocol.mjs';

const good = { newArchitecture: true, bundled: true, protocolVersion: PROTOCOL_VERSION, reactNativeMinor: 86 };
/* StyleSheet.flatten, near enough: arrays merged left to right, falsy entries skipped. */
const flatten = (style) => (Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style ?? undefined);

test('rule: the native path runs only when every condition holds', () => {
  assert.equal(supports(good), true);
  assert.equal(supports({ ...good, newArchitecture: false }), false, 'old architecture');
  assert.equal(supports({ ...good, bundled: false }), false, 'a build without the bundle');
  assert.equal(supports({ ...good, protocolVersion: PROTOCOL_VERSION + 1 }), false, 'JavaScript newer than the app');
  assert.equal(supports({ ...good, protocolVersion: PROTOCOL_VERSION - 1 }), false, 'JavaScript older than the app');
  assert.equal(supports(null), false);
  assert.equal(supports(undefined), false);
  assert.equal(supports({}), false);
  assert.equal(supports({ ...good, reactNativeMinor: '86' }), false, 'a version that is not a number');
});

test('rule: only the tested React Native versions, at both ends', () => {
  assert.equal(supports({ ...good, reactNativeMinor: TESTED_REACT_NATIVE.from }), true);
  assert.equal(supports({ ...good, reactNativeMinor: TESTED_REACT_NATIVE.to }), true);
  assert.equal(supports({ ...good, reactNativeMinor: TESTED_REACT_NATIVE.from - 1 }), false, 'older than tested');
  assert.equal(supports({ ...good, reactNativeMinor: TESTED_REACT_NATIVE.to + 1 }), false, 'newer than tested');
});

test('out: a form sends its data props and nothing else', () => {
  const sent = JSON.parse(
    formSettings({
      vaultDetails: { vaultType: 'hyperswitch', vaultData: { sdkAuthorization: 'abc' } },
      environment: 'SANDBOX',
      locale: 'fr',
      disabled: false,
      onChange: () => {},
      onReady: () => {},
      children: 'x',
      ref: {},
      somethingElse: 1,
    })
  );
  assert.deepEqual(sent, {
    vaultDetails: { vaultType: 'hyperswitch', vaultData: { sdkAuthorization: 'abc' } },
    environment: 'SANDBOX',
    locale: 'fr',
    disabled: false,
  });
});

test('out: equal props give equal text, so a re-render sends no update', () => {
  const props = () => ({ environment: 'SANDBOX', appearance: { variables: { colorText: '#000' } }, onChange: () => {} });
  assert.equal(formSettings(props()), formSettings(props()));
  assert.notEqual(formSettings(props()), formSettings({ ...props(), locale: 'de' }));
});

test('out: a field sends its data props; callbacks and unknown props stay behind', () => {
  const { settings, placement } = fieldOut(
    { placeholder: 'Card', labelBehavior: 'floating', options: { savedCard: { paymentMethodToken: 'pm_1' } }, onChange: () => {}, style: { color: 'red' } },
    flatten
  );
  assert.deepEqual(JSON.parse(settings), {
    placeholder: 'Card',
    labelBehavior: 'floating',
    options: { savedCard: { paymentMethodToken: 'pm_1' } },
  });
  assert.deepEqual(placement, {});
});

test('out: where the field sits goes on the native view; how it looks goes inside', () => {
  const { settings, placement } = fieldOut(
    {
      styles: {
        root: [{ flex: 1, marginTop: 8 }, { padding: 4, backgroundColor: '#fff', width: 200 }],
        input: { color: '#111', fontSize: 16 },
        error: null,
      },
    },
    flatten
  );
  assert.deepEqual(placement, { flex: 1, marginTop: 8, width: 200 });
  assert.deepEqual(JSON.parse(settings).styles, {
    root: { padding: 4, backgroundColor: '#fff' },
    input: { color: '#111', fontSize: 16 },
  });
});

test('out: unreadable text from the other side is an empty object, never an exception', () => {
  assert.deepEqual(read('{"height":48}'), { height: 48 });
  assert.deepEqual(read('{not json'), {});
  assert.deepEqual(read('[1,2]').length, 2);
  assert.deepEqual(read('"text"'), {});
  assert.deepEqual(read(undefined), {});
  assert.deepEqual(read('null'), {});
});

test('out: a tokenize answer is the vault\'s result; one that never reached the engine is unsupported_configuration', () => {
  const result = { status: 'success', token: 'tok_123', card: { last4: '4242', expiryMonth: '12', expiryYear: '2030' } };
  assert.deepEqual(tokenizeResultOf(JSON.stringify({ commandId: 'c', name: 'tokenize', ok: true, result })), result);

  const refused = { status: 'validation_error', error: { code: 'validation_error', message: 'Enter a card number.', type: 'validation_error' } };
  assert.deepEqual(tokenizeResultOf(JSON.stringify({ ok: true, result: refused })), refused);

  /* Native's refusal (no commandId): queued while the form started, then the start failed. */
  assert.deepEqual(tokenizeResultOf(JSON.stringify({ ok: false, message: 'The card form did not start.' })), {
    status: 'error',
    error: { code: 'unsupported_configuration', message: 'The card form did not start.', type: 'api_error' },
  });
  /* The bundle's own refusal carries its commandId: an ordinary refusal, as before. */
  assert.equal(
    tokenizeResultOf(JSON.stringify({ commandId: 'c', name: 'tokenize', ok: false, message: 'x' })).error.code,
    'tokenization_failed'
  );
  for (const broken of ['{not json', '', undefined, '{"ok":true}', '{"ok":true,"result":null}']) {
    const out = tokenizeResultOf(broken);
    assert.equal(out.status, 'error');
    assert.equal(out.error.code, 'tokenization_failed');
    assert.equal(typeof out.error.message, 'string');
  }
});

test('out: a tokenize that reached the vault\'s engine and got no answer is an unknown outcome, never a failure', () => {
  for (const message of ['The card form did not answer.', 'The card form was closed.', "The card form's engine stopped."]) {
    const out = tokenizeResultOf(JSON.stringify({ ok: false, message, delivered: true }));
    assert.equal(out.status, 'error');
    assert.equal(out.error.code, 'unknown_outcome');
    assert.equal(out.error.type, 'api_error');
    assert.equal(typeof out.error.message, 'string');
  }
  /* Not delivered (never reached the engine, nothing sent): the configuration error onError reports too. */
  assert.equal(tokenizeResultOf(JSON.stringify({ ok: false, message: 'The card form is not open.' })).error.code, 'unsupported_configuration');
  assert.equal(tokenizeResultOf(JSON.stringify({ ok: false, message: 'x', delivered: 'yes' })).error.code, 'unsupported_configuration');
});

test('out: a save that never reached the engine says what onError and every later save say', async () => {
  /* Queued while the form started, then the start failed (native's own wording is never shown). */
  for (const reason of [DID_NOT_START, STOPPED]) {
    const first = tokenizeResultOf(JSON.stringify({ ok: false, message: 'The card form did not start.' }), reason);
    const later = await refusingHandle(reason).tokenize();
    assert.deepEqual(first, later, 'the queued save and a later save agree');
    assert.equal(first.error.code, unsupportedError(reason).code, 'and agree with onError');
    assert.equal(first.error.message, unsupportedError(reason).message);
  }
  /* A save already delivered stays an unknown outcome, whatever the form reports. */
  assert.equal(
    tokenizeResultOf(JSON.stringify({ ok: false, message: 'x', delivered: true }), DID_NOT_START).error.code,
    'unknown_outcome'
  );
});

test('out: a queued save refused because the settings changed meanwhile is an ordinary, retryable failure', () => {
  const out = tokenizeResultOf(
    JSON.stringify({ ok: false, message: "The card form's settings changed before the save could run.", settingsChanged: true }),
    DID_NOT_START
  );
  assert.deepEqual(out, {
    status: 'error',
    error: { code: 'tokenization_failed', message: settingsChangedMessage, type: 'api_error' },
  });
});

test('handle: one object that follows whichever form is mounted, and refuses when none is', async () => {
  let mounted = null;
  const handle = forwardingHandle(() => mounted);

  /* Nothing mounted: refusals, never a throw. */
  assert.equal((await handle.tokenize()).error.code, 'incomplete_field_set');
  assert.equal((await handle.confirmPayment({})).error.code, 'unsupported_configuration');
  handle.reset();
  handle.focus('cardNumber');

  /* The native form (no confirmPayment), then a switch to the plain one: the same handle reaches each. */
  const calls = [];
  mounted = {
    tokenize: async () => ({ status: 'success', token: 'from-native' }),
    reset: () => calls.push('native reset'),
    focus: (field) => calls.push(`native focus ${field}`),
  };
  assert.equal((await handle.tokenize()).token, 'from-native');
  assert.equal((await handle.confirmPayment({})).error.code, 'unsupported_configuration');
  handle.reset();
  handle.focus('cardCvc');

  mounted = {
    tokenize: async () => ({ status: 'success', token: 'from-plain' }),
    confirmPayment: async (input) => ({ status: 'succeeded', input }),
    reset: () => calls.push('plain reset'),
    focus: (field) => calls.push(`plain focus ${field}`),
  };
  assert.equal((await handle.tokenize()).token, 'from-plain');
  assert.deepEqual(await handle.confirmPayment({ a: 1 }), { status: 'succeeded', input: { a: 1 } });
  handle.reset();
  handle.focus('cardExpiry');

  assert.deepEqual(calls, ['native reset', 'native focus cardCvc', 'plain reset', 'plain focus cardExpiry']);
});

test('fieldOut: a box with a fixed width sizes the native view like the plain outer view', () => {
  /* S2SDemo's saved-card CVC: straight in a row, sized by styles.container. */
  const cvc = fieldOut({ styles: { container: { width: 68, height: 46, paddingHorizontal: 8, borderWidth: 1 } } }, flatten);
  assert.deepEqual(cvc.placement, { width: 68 });

  const framed = fieldOut(
    { styles: { root: { paddingHorizontal: 4, borderLeftWidth: 1, borderWidth: 2 }, container: { width: 60, marginLeft: 3, marginHorizontal: 5 } } },
    flatten
  );
  /* 60 + margins 3 (left wins) + 5, + padding 4 + 4, + border 1 (left wins) + 2 */
  assert.equal(framed.placement.width, 60 + 3 + 5 + 4 + 4 + 1 + 2);

  /* A width or flex the merchant put on the root decides instead; a box without a fixed width fills. */
  assert.equal(fieldOut({ styles: { root: { width: 120 }, container: { width: 68 } } }, flatten).placement.width, 120);
  assert.equal(fieldOut({ styles: { root: { flex: 1 }, container: { width: 68 } } }, flatten).placement.width, undefined);
  assert.equal(fieldOut({ styles: { container: { width: '50%' } } }, flatten).placement.width, undefined);
  assert.equal(fieldOut({ styles: { input: { fontSize: 13 } } }, flatten).placement.width, undefined);
});

test('rule: when the native path cannot run, the reason names the app\'s setup', () => {
  assert.equal(whyNot(good), null);
  assert.match(whyNot({ ...good, newArchitecture: false }), /new architecture/);
  assert.match(whyNot({ ...good, bundled: false }), /built without the vault's engine/);
  assert.match(whyNot({ ...good, protocolVersion: PROTOCOL_VERSION + 1 }), /Rebuild the app/);
  assert.match(whyNot({ ...good, reactNativeMinor: 81 }), /React Native 0\.81 is not supported .*0\.82 to 0\.88/);
  assert.match(whyNot({ ...good, reactNativeMinor: TESTED_REACT_NATIVE.to + 1 }), /not supported/);
  assert.match(whyNot(null), /no information/);
  assert.match(NO_NATIVE_MODULE, /not rebuilt/);
  assert.match(NO_NATIVE_MODULE, /\/jest/, 'points unit tests at the Jest mock');
});

test('form id: two engines in one app never make the same id, even in the same millisecond', async () => {
  const one = await import('../src/native/NativeCardForm.mjs');
  /* A second copy of the module is a second engine: its own counter, starting where the first did. */
  const two = await import('../src/native/NativeCardForm.mjs?engine=two');
  const now = Date.now;
  Date.now = () => 1_800_000_000_000;
  try {
    const first = one.newFormId();
    const second = two.newFormId();
    assert.notEqual(first, second);
    assert.match(first, /^vault-form-[0-9a-z]+-1-[0-9a-z]+$/);
    const many = new Set(Array.from({ length: 1000 }, one.newFormId));
    assert.equal(many.size, 1000, 'one engine, one millisecond, no repeats');
  } finally {
    Date.now = now;
  }
});

test('refusing form: every tokenize is refused with unsupported_configuration and the reason; nothing throws', async () => {
  const handle = refusingHandle(STOPPED);
  const first = await handle.tokenize();
  assert.equal(first.status, 'error');
  assert.equal(first.error.code, 'unsupported_configuration');
  assert.equal(first.error.message, STOPPED);
  assert.equal((await handle.tokenize()).error.code, 'unsupported_configuration', 'every time, not once');
  assert.equal((await handle.confirmPayment({})).error.code, 'unsupported_configuration');
  handle.reset();
  handle.focus('cardNumber');

  /* Through the one handle the merchant holds, after a native form stopped. */
  const held = forwardingHandle(() => handle);
  assert.equal((await held.tokenize()).error.message, STOPPED);

  /* What onError receives, and a field's idle handle. */
  assert.deepEqual(unsupportedError('why'), { code: 'unsupported_configuration', message: 'why', type: 'api_error' });
  idleFieldHandle.focus();
  idleFieldHandle.blur();
  idleFieldHandle.clear();
  assert.ok(Object.isFrozen(idleFieldHandle));
});

