/*
 * <CardForm> on the native path, in the MERCHANT's engine. It holds no card and renders no input:
 * it opens a form in the vault's own engine, tells its fields which form they belong to, and turns
 * the form's events and results back into the props and the handle a <CardForm> has always had.
 *
 * Same props, same events, same handle as the plain <CardForm> (src/CardForm.res). What differs is
 * where the work happens.
 */
import * as React from 'react';
import { FormEvent } from '../hosted/protocol.mjs';
import { formSettings, read, tokenizeResultOf } from './out.mjs';
import { DID_NOT_START, FIELD_STOPPED, STOPPED } from './rule.mjs';

/*
 * Tells the fields below which form they are part of: the native form's context, REFUSED under a
 * form that cannot run here (choosers.mjs), or null under the plain form of an SDK's own engine.
 */
export const NativeFormContext = React.createContext(null);
export const REFUSED = Object.freeze({ refused: true });

let formCount = 0;
/*
 * Unique for every mounted form. Native code keeps one list of open forms for the whole app process
 * (VaultForms), and an app can run more than one React engine, each with its own counter: the random
 * part keeps two engines from making the same id in the same millisecond, which would close the
 * first form. Not a secret, so Math.random is enough.
 */
export const newFormId = () =>
  `vault-form-${Date.now().toString(36)}-${(formCount += 1)}-${Math.random().toString(36).slice(2, 10)}`;

export const NativeCardForm = React.forwardRef(function NativeCardForm(
  { forms, onGiveUp, children, ...props },
  ref
) {
  const formId = React.useRef(null);
  if (formId.current === null) formId.current = newFormId();
  const id = formId.current;

  const settings = formSettings(props);

  /* The newest callbacks, read when an event arrives: a new function prop re-opens nothing. */
  const callbacks = React.useRef(props);
  callbacks.current = props;
  const giveUp = React.useRef(onGiveUp);
  giveUp.current = onGiveUp;
  /*
   * Why this form stopped, the first reason only (as the chooser keeps it, choosers.mjs). A save
   * that never reached the vault's engine is answered with it, so onError, that save and every later
   * save give one reason. Before the form stops, an unsent save gets the reason it is about to
   * report: native answers queued saves before it sends the error (VaultForm.fail).
   */
  const stoppedWith = React.useRef(null);
  const stop = React.useCallback((reason) => {
    if (stoppedWith.current !== null) return;
    stoppedWith.current = reason;
    giveUp.current(reason);
  }, []);

  /* The settings the form was opened with, so the first run of the update effect sends nothing. */
  const sent = React.useRef(settings);
  /* Whether the vault's form has mounted: it decides which of our reasons a failure gets. */
  const mounted = React.useRef(false);

  React.useEffect(() => {
    mounted.current = false;
    const subscription = forms.onFormEvent((event) => {
      if (event.formId !== id) return;
      const payload = read(event.payload);
      switch (event.name) {
        case FormEvent.Mounted:
          mounted.current = true;
          break;
        case FormEvent.Ready:
          callbacks.current.onReady?.(payload);
          break;
        case FormEvent.Change:
          callbacks.current.onChange?.(payload);
          break;
        case FormEvent.Error:
          /*
           * Before mount the form never came up (the engine did not start, or the form did not open
           * within the native side's time limit). After mount every form error means the vault's
           * form is gone (its root crashed, the engine stopped, or new settings could not be read),
           * and with it whatever was typed: its fields would stay blank and tokenize() would blame
           * the payer. Either way this form stops and reports why (choosers.mjs); there is no plain
           * fallback. The reason is ours, never text from the vault's engine.
           */
          stop(mounted.current ? STOPPED : DID_NOT_START);
          break;
        default:
          break;
      }
    });
    /* Listening first, so no event of this form can be missed. */
    forms.openForm(id, sent.current);
    return () => {
      subscription.remove();
      forms.closeForm(id);
    };
  }, [forms, id, stop]);

  /*
   * New settings go to native as the render that made them commits (a layout effect), not a moment
   * later: a tokenize() called right after the commit then finds them on the native side, which
   * attaches them to the command (VaultForm.command). Only a committed render sends: a render React
   * starts and then drops (a suspended transition) never reaches the screen, so the form never
   * takes its settings either, and a save always runs with the checkout the payer can see.
   */
  React.useLayoutEffect(() => {
    if (settings === sent.current) return;
    sent.current = settings;
    forms.updateForm(id, settings);
  }, [forms, id, settings]);

  /* Set while this component commits, so a parent's first effect already finds it. */
  React.useImperativeHandle(
    ref,
    () => ({
      tokenize: () =>
        forms
          .sendCommand(id, 'tokenize', '')
          /* A save that never reached the vault's engine gets the reason this form reports too. */
          .then((answer) =>
            tokenizeResultOf(answer, stoppedWith.current ?? (mounted.current ? STOPPED : DID_NOT_START))
          ),
      reset: () => {
        forms.sendCommand(id, 'reset', '');
      },
      focus: (field) => {
        forms.sendCommand(id, 'focus', String(field));
      },
    }),
    [forms, id]
  );

  /* A field whose root fails stops the whole form: the form cannot pay without it. */
  const fieldFailed = React.useCallback(() => {
    stop(FIELD_STOPPED);
  }, [stop]);
  const context = React.useMemo(() => ({ forms, formId: id, fieldFailed }), [forms, id, fieldFailed]);
  return React.createElement(NativeFormContext.Provider, { value: context }, children);
});
