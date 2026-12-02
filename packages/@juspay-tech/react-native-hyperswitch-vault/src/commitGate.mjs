/*
 * Which settings has the detached form's Host actually drawn with? tokenize() asks this before it
 * runs.
 *
 * WHY. `update()` changes the settings at once, but the Host only reads them when React next draws
 * it, a moment later. The Host's session (from `sdkAuthorization` / `vaultDetails`) is worked out
 * while it draws, so a tokenize() called right after update({sdkAuthorization: fresh}) would still
 * run with the previous session: an old-session request, or a wrong `session_consumed` refusal.
 * So tokenize() waits until the Host has committed the settings that are current when it is called.
 *
 * It never waits forever: if the Host goes away the wait ends as `closed`, and if no commit comes
 * within `timeoutMs` it ends as `timeout`. Plain data and timers only, so it is tested without React.
 */
export function makeCommitGate({ timeoutMs = 5000, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let mounted = false;
  let drawn;
  const waiters = new Set();

  const settle = (waiter, outcome) => {
    if (!waiters.delete(waiter)) return;
    clearTimer(waiter.timer);
    waiter.resolve(outcome);
  };

  return {
    /* The Host committed a render made with `settings` (the settings object it read). */
    committed(settings) {
      mounted = true;
      drawn = settings;
      for (const waiter of [...waiters]) {
        if (waiter.current() === drawn) settle(waiter, 'current');
      }
    },

    /* The Host unmounted: nothing can be drawn any more. */
    closed() {
      mounted = false;
      drawn = undefined;
      for (const waiter of [...waiters]) settle(waiter, 'closed');
    },

    /* Whether the Host has drawn with exactly `settings`. */
    isDrawn(settings) {
      return mounted && drawn === settings;
    },

    /*
     * Resolves 'current' once the Host has drawn with what `current()` returns at that moment,
     * 'closed' if it unmounts first (or none is mounted), 'timeout' after `timeoutMs`.
     */
    whenDrawn(current) {
      if (!mounted) return Promise.resolve('closed');
      if (drawn === current()) return Promise.resolve('current');
      return new Promise((resolve) => {
        const waiter = { current, resolve, timer: undefined };
        waiter.timer = setTimer(() => settle(waiter, 'timeout'), timeoutMs);
        waiters.add(waiter);
      });
    },
  };
}
