/*
 * The settings of one detached card form, held outside React so that roots which share no parent
 * can all read them and all hear when they change.
 *
 * NOT THE CARD. The card is in the form's VaultCardStore. Nothing here reads or writes it, which is
 * why a setting can change (a new appearance, a new locale) without the customer losing what they
 * typed.
 *
 * `get()` returns the SAME object until a setting really changes. React's useSyncExternalStore
 * needs that: a new object on every call would re-render every root forever.
 */

/*
 * What a caller gives: the <CardForm> settings, all optional, plus the two callbacks. The
 * callbacks are kept apart from the settings (see `callbacks`).
 */
type config = {
  session?: VaultFormOptions.vaultSession,
  sdkAuthorization?: string,
  vaultDetails?: VaultDetails.vaultDetails,
  // Any case: the web's 'sandbox' as well as the vault's 'SANDBOX'.
  environment?: string,
  customEndpoints?: VaultEndpoint.customEndpoints,
  locale?: string,
  localisation?: VaultFormOptions.localisation,
  appearance?: VaultFormOptions.appearance,
  disabled?: bool,
  accessible?: bool,
  enabledCardSchemes?: array<string>,
  cardholderName?: CardFieldOptions.cardholderNameMode,
  unstyled?: bool,
  onReady?: VaultPublicState.cardFormEvent => unit,
  onChange?: VaultPublicState.cardFormChange => unit,
}

/* What every root renders with: each setting a <CardForm> takes, the environment already read. */
type t = {
  session: option<VaultFormOptions.vaultSession>,
  sdkAuthorization: option<string>,
  vaultDetails: option<VaultDetails.vaultDetails>,
  environment: VaultFormOptions.vaultEnvironment,
  customEndpoints: option<VaultEndpoint.customEndpoints>,
  locale: option<string>,
  localisation: option<VaultFormOptions.localisation>,
  appearance: option<VaultFormOptions.appearance>,
  disabled: option<bool>,
  accessible: option<bool>,
  enabledCardSchemes: option<array<string>>,
  cardholderName: option<CardFieldOptions.cardholderNameMode>,
  unstyled: option<bool>,
}

type callbacks = {
  onReady: option<VaultPublicState.cardFormEvent => unit>,
  onChange: option<VaultPublicState.cardFormChange => unit>,
}

type store = {
  /* What every root renders with. Stable until update() changes a setting. */
  get: unit => t,
  /* onReady / onChange as last given. Read when an event fires, so replacing one re-renders nothing. */
  callbacks: unit => callbacks,
  /*
   * Merges `changes` over the settings so far. A key set to `undefined` goes back to its default;
   * a key left out keeps its value. Roots are told only when a setting really changed.
   */
  update: config => unit,
  subscribe: (unit => unit) => unit => unit,
}

/*
 * A fresh object with `given`'s keys, then `changes`' keys over them. JavaScript's own merge,
 * because it tells "a key set to undefined" (back to the default) from "a key left out" (kept),
 * which is what update() promises. Either side may be missing.
 */
@val external merge: (@as(json`{}`) _, option<config>, option<config>) => config = "Object.assign"

/*
 * Callers pass the web's lowercase names ('sandbox') as well as the vault's ('SANDBOX'). Read as
 * VaultConfirm.normalizeEnvironment reads a <CardForm>'s: anything it does not know is PROD.
 */
let environmentOf = (value: option<string>): VaultFormOptions.vaultEnvironment =>
  switch value {
  | Some(name) if Type.typeof(name) == #string =>
    switch name->String.toUpperCase {
    | "PROD_EU" => #PROD_EU
    | "SANDBOX" => #SANDBOX
    | "INTEG" => #INTEG
    | _ => #PROD
    }
  | _ => #PROD
  }

@val external sameObject: ('a, 'a) => bool = "Object.is"
external toNullable: 'a => Nullable.t<'a> = "%identity"

let isObject = value =>
  Type.typeof(value) == #object && value->toNullable->Nullable.toOption->Option.isSome

/*
 * Settings are plain data, so two values that print the same ARE the same setting. A caller that
 * rebuilds an equal object on every render (or parses one from JSON) therefore changes nothing.
 */
let sameValue = (a: 'a, b: 'a) =>
  sameObject(a, b) ||
  (isObject(a) &&
  isObject(b) && try JSON.stringifyAny(a) == JSON.stringifyAny(b) catch {
  | _ => false
  })

let read = (given: config): t => {
  session: given.session,
  sdkAuthorization: given.sdkAuthorization,
  vaultDetails: given.vaultDetails,
  environment: environmentOf(given.environment),
  customEndpoints: given.customEndpoints,
  locale: given.locale,
  localisation: given.localisation,
  appearance: given.appearance,
  disabled: given.disabled,
  accessible: given.accessible,
  enabledCardSchemes: given.enabledCardSchemes,
  cardholderName: given.cardholderName,
  unstyled: given.unstyled,
}

/* The settings read from `given`, or `previous` itself when no setting really changed. */
let readOver = (given: config, previous: t): t => {
  let changed = ref(false)
  /* Keep the old object for an equal value, so nothing downstream sees a change. */
  let keep = (old, next) =>
    if sameValue(old, next) {
      old
    } else {
      changed := true
      next
    }
  let next = read(given)
  let kept = {
    session: keep(previous.session, next.session),
    sdkAuthorization: keep(previous.sdkAuthorization, next.sdkAuthorization),
    vaultDetails: keep(previous.vaultDetails, next.vaultDetails),
    environment: keep(previous.environment, next.environment),
    customEndpoints: keep(previous.customEndpoints, next.customEndpoints),
    locale: keep(previous.locale, next.locale),
    localisation: keep(previous.localisation, next.localisation),
    appearance: keep(previous.appearance, next.appearance),
    disabled: keep(previous.disabled, next.disabled),
    accessible: keep(previous.accessible, next.accessible),
    enabledCardSchemes: keep(previous.enabledCardSchemes, next.enabledCardSchemes),
    cardholderName: keep(previous.cardholderName, next.cardholderName),
    unstyled: keep(previous.unstyled, next.unstyled),
  }
  changed.contents ? kept : previous
}

let make = (initial: option<config>): store => {
  let given = ref(merge(initial, None))
  let listeners: Set.t<unit => unit> = Set.make()
  let current = ref(read(given.contents))

  {
    get: () => current.contents,
    callbacks: () => {onReady: given.contents.onReady, onChange: given.contents.onChange},
    update: changes => {
      given := merge(Some(given.contents), Some(changes))
      let next = readOver(given.contents, current.contents)
      if next !== current.contents {
        current := next
        /* A copy, so a listener that unsubscribes while being told does not skip another. */
        listeners->Set.values->Array.fromIterator->Array.forEach(listener => listener())
      }
    },
    subscribe: listener => {
      listeners->Set.add(listener)
      () => listeners->Set.delete(listener)->ignore
    },
  }
}
