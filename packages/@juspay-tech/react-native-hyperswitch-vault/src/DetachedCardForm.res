/*
 * `createDetachedCardForm(config)` — a card form whose fields are NOT its children. Each field may
 * sit in a React root of its own (one native view per field, the way a hosted checkout lays them
 * out), and the form still collects and tokenizes one card.
 *
 *     const form = createDetachedCardForm({vaultDetails, environment: 'sandbox', onChange});
 *
 *     <form.Host />                                    // once, in the screen that owns the form
 *     <form.Field><CardNumberField /></form.Field>     // in its own root
 *     <form.Field><CardExpiryField /></form.Field>     // in its own root
 *     <form.Field><CardCVCField /></form.Field>        // in its own root
 *
 *     const result = await form.tokenize();
 *     form.update({appearance});                       // every root re-renders; the card is kept
 *
 * FOR HYPERSWITCH'S OWN SDKS. The Payment Methods SDK (hyperswitch-client-core) calls it; it is
 * exported from the package root for that, and left out of the merchant-facing types (public.ts).
 *
 * ONE HOST PER FORM. Render `form.Host` exactly once for each form. Every Host points the form at
 * its own tokenizer, with its own guard against a second submit, and the first Host to unmount
 * clears the card under any other, so two Hosts of one form would give one card two tokenizers.
 * Create one form for each Host.
 *
 * UNMOUNTING THE HOST ENDS THE FORM. The card is cleared, tokenize() refuses (no Host mounted), no
 * final `change` is sent, and getState() returns null until a Host is mounted again and the form
 * emits.
 *
 * WHERE THE CARD LIVES. In one VaultCardStore, created here and shared by the Host and every Field.
 * The handle below never exposes it: no store, no card values, only the card-free snapshot the
 * `change` event already carries. Unmounting the Host clears the store and makes tokenize() refuse.
 *
 * SAME FIELDS. The fields are the root entry's CardNumberField / CardExpiryField / CardCVCField /
 * CardholderNameField, unchanged; `Field` only gives them the widget context a <CardForm> would.
 *
 * SAME SETTINGS. `config` takes what <CardForm> takes as props, with the same defaults, and
 * `update()` is what a prop change is to a <CardForm>. The settings live in DetachedSettings, apart
 * from the card.
 *
 * UPDATE, THEN TOKENIZE. update() changes the settings at once, but the Host reads them when React
 * next draws it. So tokenize() waits until the Host has drawn the settings that are current when
 * it is called (DetachedCommitGate): update({sdkAuthorization: fresh}) followed by tokenize() uses
 * the fresh session, never the previous one.
 */

/* The Host takes no props; React still hands it an empty props object. */
type hostProps
type fieldProps = {children: React.element}

/*
 * A listener given to on(). What it receives depends on the event's name, a string, which ReScript
 * cannot type; each event's set below holds it as a listener of that event's payload.
 */
type listener
external asReadyListener: listener => VaultPublicState.cardFormEvent => unit = "%identity"
external asChangeListener: listener => VaultPublicState.cardFormChange => unit = "%identity"

type handle = {
  @as("Host") host: React.component<hostProps>,
  @as("Field") field: React.component<fieldProps>,
  /*
   * The only route to a token. Refuses, never throws, when no Host is mounted. Runs with the
   * settings that are current when it is called, and only with those: after an update() it waits
   * for the Host to draw them (never with the previous session); if newer settings replace them
   * before that, or it does not happen in time, it refuses without sending anything.
   */
  tokenize: unit => promise<VaultResult.vaultTokenizeResult>,
  reset: unit => unit,
  focus: VaultPublicState.elementType => unit,
  /* A <CardForm> prop change, for a form that has no props. Never touches the card. */
  update: DetachedSettings.config => unit,
  /* The last card-free snapshot, or null before the form has emitted. */
  getState: unit => Nullable.t<VaultPublicState.cardFormChange>,
  /* `ready` or `change`; returns the function that removes the listener. */
  on: (string, listener) => unit => unit,
}

@set external setDisplayName: (React.component<'props>, string) => unit = "displayName"

let noHostMessage = "The card form has no Host mounted. Render <form.Host /> before calling tokenize()."
let notDrawnMessage = "The card form did not apply its new settings in time. Try again."

/* A callback the caller configured, called only when it is a function. */
let callIfFunction = (callback, payload) =>
  switch callback {
  | Some(callback) if Type.typeof(callback) == #function => callback(payload)
  | _ => ()
  }

let createDetachedCardForm = (config: option<DetachedSettings.config>): handle => {
  let store = VaultCardStore.make()
  let link = DetachedCardLink.make()
  let settings = DetachedSettings.make(config)
  let gate = DetachedCommitGate.make(None)
  let readyListeners: Set.t<VaultPublicState.cardFormEvent => unit> = Set.make()
  let changeListeners: Set.t<VaultPublicState.cardFormChange => unit> = Set.make()
  let latest = ref(Nullable.null)

  /* Made once: a new function on every render would be a new prop on every render. */
  let onReady = event => {
    callIfFunction(settings.callbacks().onReady, event)
    readyListeners->Set.forEach(listener => listener(event))
  }
  let onChange = event => {
    latest := Nullable.make(event)
    callIfFunction(settings.callbacks().onChange, event)
    changeListeners->Set.forEach(listener => listener(event))
  }

  /* Each root subscribes for itself: roots share no parent that could pass the settings down. */
  let useSettings = () =>
    React.useSyncExternalStoreWithServerSnapshot(
      ~subscribe=settings.subscribe,
      ~getSnapshot=settings.get,
      ~getServerSnapshot=settings.get,
    )

  let host: React.component<hostProps> = _ => {
    let current = useSettings()
    /*
     * After every commit, record what the Host drew with. A parent's effects run after its child's,
     * so by now the link already holds the machinery of this very render.
     */
    React.useEffectOnEveryRender(() => {
      gate.committed(current)
      None
    })
    React.useEffect0(() => Some(
      () => {
        gate.closed()
        /* The form has ended: no snapshot of a card that is gone. */
        latest := Nullable.null
      },
    ))
    <DetachedCardHost
      store
      link
      session=?current.session
      sdkAuthorization=?current.sdkAuthorization
      vaultDetails=?current.vaultDetails
      environment=current.environment
      appearance=?current.appearance
      locale=?current.locale
      localisation=?current.localisation
      customEndpoints=?current.customEndpoints
      disabled=?current.disabled
      accessible=?current.accessible
      enabledCardSchemes=?current.enabledCardSchemes
      cardholderName=?current.cardholderName
      unstyled=?current.unstyled
      onReady
      onChange
    />
  }
  host->setDisplayName("DetachedCardFormHost")

  let field: React.component<fieldProps> = ({children}) => {
    let current = useSettings()
    <DetachedCardField
      store
      link
      session=?current.session
      sdkAuthorization=?current.sdkAuthorization
      vaultDetails=?current.vaultDetails
      environment=current.environment
      appearance=?current.appearance
      locale=?current.locale
      localisation=?current.localisation
      customEndpoints=?current.customEndpoints
      disabled=?current.disabled
      accessible=?current.accessible
      enabledCardSchemes=?current.enabledCardSchemes
      cardholderName=?current.cardholderName
      unstyled=?current.unstyled>
      children
    </DetachedCardField>
  }
  field->setDisplayName("DetachedCardFormField")

  let refuseNoHost = () => Promise.resolve(VaultResult.tokenizeIncompleteFieldSet(noHostMessage))
  let refuseWith = message =>
    Promise.resolve(VaultResult.tokenizeFailedWith(#tokenization_failed, message))

  {
    host,
    field,
    tokenize: () =>
      switch link.machinery {
      | None => refuseNoHost()
      | Some(machinery) =>
        let wanted = settings.get()
        if gate.isDrawn(wanted) {
          machinery.tokenize()
        } else {
          gate.whenDrawn(wanted, Some(settings.get))->Promise.then(outcome =>
            switch (outcome, link.machinery) {
            | (#current, Some(machinery)) =>
              /* Checked again: a later commit may have replaced them before this ran. */
              gate.isDrawn(wanted)
                ? machinery.tokenize()
                : refuseWith(DetachedCommitGate.settingsChangedMessage)
            | (#superseded, _) => refuseWith(DetachedCommitGate.settingsChangedMessage)
            | (#timeout, _) => refuseWith(notDrawnMessage)
            | (#current, None) | (#closed, _) => refuseNoHost()
            }
          )
        }
      },
    reset: () => link.machinery->Option.forEach(machinery => machinery.reset()),
    focus: element => link.focusField->Option.forEach(focus => focus(element)),
    update: changes => settings.update(changes),
    getState: () => latest.contents,
    on: (event, listener) =>
      switch event {
      | "ready" =>
        let listener = asReadyListener(listener)
        readyListeners->Set.add(listener)
        () => readyListeners->Set.delete(listener)->ignore
      | "change" =>
        let listener = asChangeListener(listener)
        changeListeners->Set.add(listener)
        () => changeListeners->Set.delete(listener)->ignore
      | _ =>
        Error.make(
          `createDetachedCardForm: unknown event "${event}"; expected one of ready, change.`,
        )->Error.raise
      },
  }
}
