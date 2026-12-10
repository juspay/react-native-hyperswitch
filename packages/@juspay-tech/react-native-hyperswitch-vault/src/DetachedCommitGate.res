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
 * draws them (another update()), the wait ends as `superseded` and the save is refused, unsent: it
 * never runs with a session it was not called for. The caller can save again.
 *
 * It never waits forever: if the Host goes away the wait ends as `closed`, and if no commit comes
 * within `timeoutMs` it ends as `timeout`. Plain data and timers only, so it is tested without React
 * (test/detached.test.mjs).
 *
 * Settings are compared by identity (`===`), never by value: DetachedSettings hands out the same
 * object until a setting really changes, so "the same settings" means "the same object".
 */

/* What a save refused as `superseded` says. */
let settingsChangedMessage = "The card form's settings changed before the save could run. Nothing was sent; try again."

type outcome = [#current | #superseded | #closed | #timeout]

type timerId

@val external setTimeout: (unit => unit, int) => timerId = "setTimeout"
@val external clearTimeout: timerId => unit = "clearTimeout"

/* The tests pass their own timers, fired by hand, so no test waits on the clock. */
type options = {
  timeoutMs?: int,
  setTimer?: (unit => unit, int) => timerId,
  clearTimer?: timerId => unit,
}

type waiter<'settings> = {
  wanted: 'settings,
  current: unit => 'settings,
  resolve: outcome => unit,
  mutable timer: option<timerId>,
}

type t<'settings> = {
  /* The Host committed a render made with `settings` (the settings object it read). */
  committed: 'settings => unit,
  /* The Host unmounted: nothing can be drawn any more. */
  closed: unit => unit,
  /* Whether the Host has drawn with exactly `settings`. */
  isDrawn: 'settings => bool,
  /*
   * Resolves `current` once the Host has drawn with exactly `wanted`; `superseded` if, at a commit,
   * `current()` (the newest settings) is no longer `wanted`; `closed` if the Host unmounts first (or
   * none is mounted); `timeout` after `timeoutMs`. Without `current`, `wanted` is taken as the newest.
   */
  whenDrawn: ('settings, option<unit => 'settings>) => promise<outcome>,
}

let make = (options: option<options>): t<'settings> => {
  let timeoutMs = options->Option.flatMap(o => o.timeoutMs)->Option.getOr(5000)
  let setTimer = options->Option.flatMap(o => o.setTimer)->Option.getOr(setTimeout)
  let clearTimer = options->Option.flatMap(o => o.clearTimer)->Option.getOr(clearTimeout)

  let mounted = ref(false)
  let drawn: ref<option<'settings>> = ref(None)
  let waiters: Set.t<waiter<'settings>> = Set.make()

  let isDrawnNow = settings =>
    switch drawn.contents {
    | Some(current) => current === settings
    | None => false
    }

  let settle = (waiter, outcome) =>
    if waiters->Set.delete(waiter) {
      waiter.timer->Option.forEach(clearTimer)
      waiter.resolve(outcome)
    }

  /* A copy, because settling a waiter removes it from the set. */
  let eachWaiter = f => waiters->Set.values->Array.fromIterator->Array.forEach(f)

  {
    committed: settings => {
      mounted := true
      drawn := Some(settings)
      eachWaiter(waiter =>
        if isDrawnNow(waiter.wanted) {
          settle(waiter, #current)
        } else if waiter.current() !== waiter.wanted {
          settle(waiter, #superseded)
        }
      )
    },
    closed: () => {
      mounted := false
      drawn := None
      eachWaiter(waiter => settle(waiter, #closed))
    },
    isDrawn: settings => mounted.contents && isDrawnNow(settings),
    whenDrawn: (wanted, current) => {
      let current = current->Option.getOr(() => wanted)
      if !mounted.contents {
        Promise.resolve(#closed)
      } else if isDrawnNow(wanted) {
        Promise.resolve(#current)
      } else if current() !== wanted {
        Promise.resolve(#superseded)
      } else {
        Promise.make((resolve, _) => {
          let waiter = {wanted, current, resolve, timer: None}
          waiter.timer = Some(setTimer(() => settle(waiter, #timeout), timeoutMs))
          waiters->Set.add(waiter)
        })
      }
    },
  }
}
