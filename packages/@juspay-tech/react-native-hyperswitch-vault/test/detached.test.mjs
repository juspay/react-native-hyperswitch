// The detached card form's shared pieces that hold no card: its settings, its logger, and the
// gate that makes tokenize() wait for the Host to draw new settings. Runs on the ReScript output
// (`rescript` first). The form itself needs a React renderer and React Native, so it is exercised
// where those exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { make as makeCommitGate } from '../src/DetachedCommitGate.bs.js';
import { make as makeSettings } from '../src/DetachedSettings.bs.js';
import * as DetachedCardLink from '../src/DetachedCardLink.bs.js';

const LOG_URL = 'https://app.hyperswitch.io/api/logs/sdk';

test('settings: the defaults are a <CardForm>\'s, and the environment is read as the web spells it', () => {
  assert.equal(makeSettings().get().environment, 'PROD');
  assert.equal(makeSettings({ environment: 'sandbox' }).get().environment, 'SANDBOX');
  const settings = makeSettings({ locale: 'fr', disabled: true, enabledCardSchemes: ['visa'] }).get();
  assert.equal(settings.locale, 'fr');
  assert.equal(settings.disabled, true);
  assert.deepEqual(settings.enabledCardSchemes, ['visa']);
  assert.equal(settings.appearance, undefined);
});

test('settings: the callbacks are not settings, so replacing one tells no root', () => {
  const first = () => {};
  const second = () => {};
  const settings = makeSettings({ onChange: first });
  let told = 0;
  settings.subscribe(() => told++);
  assert.equal('onChange' in settings.get(), false);
  settings.update({ onChange: second });
  assert.equal(told, 0);
  assert.equal(settings.callbacks().onChange, second);
});

test('settings: get() is the same object until a setting really changes', () => {
  const settings = makeSettings({ appearance: { variables: { colorText: '#000' } } });
  const before = settings.get();
  assert.equal(settings.get(), before);

  let told = 0;
  settings.subscribe(() => told++);
  settings.update({ appearance: { variables: { colorText: '#000' } } });
  assert.equal(told, 0, 'an equal appearance, rebuilt by the caller, is not a change');
  assert.equal(settings.get(), before);

  settings.update({ appearance: { variables: { colorText: '#fff' } } });
  assert.equal(told, 1);
  assert.notEqual(settings.get(), before);
  assert.equal(settings.get().appearance.variables.colorText, '#fff');
});

test('settings: update merges, keeps what it was not given, and undefined returns a key to its default', () => {
  const vaultDetails = { vaultType: 'hyperswitch', vaultData: { sdkAuthorization: 'abc' } };
  const settings = makeSettings({ vaultDetails, locale: 'fr', environment: 'sandbox' });
  settings.update({ locale: 'de' });
  assert.equal(settings.get().locale, 'de');
  assert.equal(settings.get().vaultDetails, vaultDetails, 'an untouched setting keeps its object');
  assert.equal(settings.get().environment, 'SANDBOX');

  settings.update({ locale: undefined, environment: undefined });
  assert.equal(settings.get().locale, undefined);
  assert.equal(settings.get().environment, 'PROD');
});

test('settings: every subscribed root is told once per change, and not after it unsubscribes', () => {
  const settings = makeSettings();
  const told = { host: 0, number: 0 };
  settings.subscribe(() => told.host++);
  const leave = settings.subscribe(() => told.number++);
  settings.update({ disabled: true });
  leave();
  settings.update({ disabled: false });
  assert.deepEqual(told, { host: 2, number: 1 });
});

test('logger: every root of one form gets the same logger, so its logs carry one session_id', () => {
  const link = DetachedCardLink.make();
  const fromHost = DetachedCardLink.loggerFor(link, LOG_URL, 'android');
  const fromField = DetachedCardLink.loggerFor(link, LOG_URL, 'android');
  assert.equal(fromField, fromHost);
  assert.equal(fromField.sessionId, fromHost.sessionId);
});

test('logger: a new logging URL gets a new logger, and two forms never share one', () => {
  const link = DetachedCardLink.make();
  const first = DetachedCardLink.loggerFor(link, LOG_URL, 'android');
  const moved = DetachedCardLink.loggerFor(link, 'https://eu.hyperswitch.io/api/logs/sdk', 'android');
  assert.notEqual(moved, first);
  assert.equal(DetachedCardLink.loggerFor(link, 'https://eu.hyperswitch.io/api/logs/sdk', 'android'), moved);

  const silent = DetachedCardLink.loggerFor(link, undefined, 'android');
  assert.equal(silent.url, undefined);
  assert.equal(DetachedCardLink.loggerFor(link, undefined, 'android'), silent);

  const other = DetachedCardLink.loggerFor(DetachedCardLink.make(), LOG_URL, 'android');
  assert.notEqual(other, first);
});

/* A timer the test fires by hand, so no test waits on the clock. */
const manualTimers = () => {
  const due = new Map();
  let next = 0;
  return {
    setTimer: (fn) => {
      next += 1;
      due.set(next, fn);
      return next;
    },
    clearTimer: (id) => due.delete(id),
    fireAll: () => {
      for (const [id, fn] of [...due]) {
        due.delete(id);
        fn();
      }
    },
    pending: () => due.size,
  };
};

test('gate: after update(), tokenize waits for the Host to draw the new settings, never the old ones', async () => {
  const settings = makeSettings({ sdkAuthorization: 'old', environment: 'sandbox' });
  const timers = manualTimers();
  const gate = makeCommitGate(timers);

  gate.committed(settings.get());
  assert.equal(gate.isDrawn(settings.get()), true, 'drawn with what is current: run now');

  settings.update({ sdkAuthorization: 'fresh' });
  assert.equal(gate.isDrawn(settings.get()), false, 'the Host has not drawn the fresh session yet');

  let outcome = null;
  const waiting = gate.whenDrawn(settings.get(), settings.get).then((value) => {
    outcome = value;
  });
  const before = settings.get();
  gate.committed({ ...before, sdkAuthorization: 'old' }); // a commit of some other render
  await Promise.resolve();
  assert.equal(outcome, null, 'still waiting: that commit was not of the current settings');

  gate.committed(settings.get());
  await waiting;
  assert.equal(outcome, 'current');
  assert.equal(timers.pending(), 0, 'its timer was cleared');
});

test('gate: a save waits for the settings it was called with, and is refused if newer ones replace them', async () => {
  const settings = makeSettings({ sdkAuthorization: 'old' });
  const timers = manualTimers();
  const gate = makeCommitGate(timers);
  gate.committed(settings.get());

  /* Called for A (update(A), or a native command carrying A). */
  settings.update({ sdkAuthorization: 'A' });
  const accepted = settings.get();
  let outcome = null;
  const waiting = gate.whenDrawn(accepted, settings.get).then((value) => {
    outcome = value;
  });

  /* B replaces A before the Host draws A. */
  settings.update({ sdkAuthorization: 'B' });
  await Promise.resolve();
  assert.equal(outcome, null, 'nothing decided until the Host commits');
  gate.committed(settings.get());
  await waiting;
  assert.equal(outcome, 'superseded', "a save called for A never runs with B's session");
  assert.equal(gate.isDrawn(accepted), false);
  assert.equal(timers.pending(), 0, 'its timer was cleared');

  /* Replaced before it was ever drawn, and only then asked for: refused at once. */
  settings.update({ sdkAuthorization: 'C' });
  const stale = settings.get();
  settings.update({ sdkAuthorization: 'D' });
  assert.equal(await gate.whenDrawn(stale, settings.get), 'superseded');

  /* A commit of something older while the wanted settings are still the newest: keep waiting. */
  const wanted = settings.get();
  let later = null;
  const pending = gate.whenDrawn(wanted, settings.get).then((value) => {
    later = value;
  });
  gate.committed(stale);
  await Promise.resolve();
  assert.equal(later, null);
  gate.committed(wanted);
  await pending;
  assert.equal(later, 'current');
});

test('gate: an unmounted Host ends the wait; with none mounted it ends at once', async () => {
  const gate = makeCommitGate(manualTimers());
  assert.equal(await gate.whenDrawn(() => ({})), 'closed', 'no Host was ever mounted');

  const settings = makeSettings({ sdkAuthorization: 'x' });
  gate.committed(settings.get());
  settings.update({ sdkAuthorization: 'y' });
  const waiting = gate.whenDrawn(settings.get(), settings.get);
  gate.closed();
  assert.equal(await waiting, 'closed');
  assert.equal(gate.isDrawn(settings.get()), false);
});

test('gate: a wait that sees no commit times out instead of hanging', async () => {
  const timers = manualTimers();
  const gate = makeCommitGate(timers);
  const settings = makeSettings({ sdkAuthorization: 'x' });
  gate.committed(settings.get());
  settings.update({ sdkAuthorization: 'y' });
  const waiting = gate.whenDrawn(settings.get(), settings.get);
  assert.equal(timers.pending(), 1);
  timers.fireAll();
  assert.equal(await waiting, 'timeout');
});

