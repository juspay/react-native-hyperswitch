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
 * A SAVE BELONGS TO THE SETTINGS IT WAS CALLED WITH. If newer settings replace them before the Host
 * draws them (another update(), or, in the vault's own engine, the next props from native), the wait
 * ends as `superseded` and the save is refused, unsent: it never runs with a session it was not
 * called for. The merchant can save again.
 *
 * It never waits forever: if the Host goes away the wait ends as `closed`, and if no commit comes
 * within `timeoutMs` it ends as `timeout`. Plain data and timers only, so it is tested without React.
 */

/* What a save refused as `superseded` says (here and for native's equivalent, native/out.mjs). */
export const settingsChangedMessage =
  "The card form's settings changed before the save could run. Nothing was sent; try again.";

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
        if (drawn === waiter.wanted) settle(waiter, 'current');
        else if (waiter.current() !== waiter.wanted) settle(waiter, 'superseded');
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
     * Resolves 'current' once the Host has drawn with exactly `wanted`; 'superseded' if, at a commit,
     * `current()` (the newest settings) is no longer `wanted`; 'closed' if the Host unmounts first
     * (or none is mounted); 'timeout' after `timeoutMs`.
     */
    whenDrawn(wanted, current = () => wanted) {
      if (!mounted) return Promise.resolve('closed');
      if (drawn === wanted) return Promise.resolve('current');
      if (current() !== wanted) return Promise.resolve('superseded');
      return new Promise((resolve) => {
        const waiter = { wanted, current, resolve, timer: undefined };
        waiter.timer = setTimer(() => settle(waiter, 'timeout'), timeoutMs);
        waiters.add(waiter);
      });
    },
  };
}
