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
/* Unique for every mounted form in this engine, across reloads of a screen. */
const newFormId = () => `vault-form-${Date.now().toString(36)}-${(formCount += 1)}`;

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

  /* The settings the form was opened with, so the first run of the update effect sends nothing. */
  const sent = React.useRef(settings);

  React.useEffect(() => {
    let mounted = false;
    const subscription = forms.onFormEvent((event) => {
      if (event.formId !== id) return;
      const payload = read(event.payload);
      switch (event.name) {
        case FormEvent.Mounted:
          mounted = true;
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
          giveUp.current(mounted ? STOPPED : DID_NOT_START);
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
  }, [forms, id]);

  React.useEffect(() => {
    if (settings === sent.current) return;
    sent.current = settings;
    forms.updateForm(id, settings);
  }, [forms, id, settings]);

  /* Set while this component commits, so a parent's first effect already finds it. */
  React.useImperativeHandle(
    ref,
    () => ({
      tokenize: () => forms.sendCommand(id, 'tokenize', '').then(tokenizeResultOf),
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
    giveUp.current(FIELD_STOPPED);
  }, []);
  const context = React.useMemo(() => ({ forms, formId: id, fieldFailed }), [forms, id, fieldFailed]);
  return React.createElement(NativeFormContext.Provider, { value: context }, children);
});
