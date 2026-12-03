/*
 * What the package root exports as CardForm and the four fields.
 *
 * NATIVE FIELDS ONLY (decided 2026-12-02). In the merchant's engine the card fields run only on the
 * native path, so the card never sits in the merchant's engine. There is no plain fallback here:
 *
 *   CardForm        native when availability.mjs says the native path can run here. Otherwise, and
 *                   when a native form stops, a REFUSING form: it draws no field, calls the new
 *                   onError prop once with unsupported_configuration and the reason, refuses every
 *                   tokenize() with the same code, and in a development build says why on the
 *                   console. The merchant's own content inside the form (labels, layout) still draws.
 *   the fields      native inside a native form; nothing (with an idle handle) inside a refusing one,
 *                   and nothing outside any <CardForm> (a development build says why). A field never
 *                   decides for itself: its form already has.
 *   createDetachedCardForm (the root export)
 *                   the real detached form only inside an SDK's own engine; in an app's own engine a
 *                   refusing one (no field, tokenize() refused with unsupported_configuration), since
 *                   its fields would otherwise be plain inputs in the app's engine.
 *
 * The one place the plain fields still render is an SDK's own engine (availability.mjs: the vault's
 * hosted bundle, or a checkout SDK's bundle that includes the vault). That engine is already
 * separate from the merchant's.
 *
 * The form's handle is ONE object for the life of the form, even when a native form stops and the
 * refusing form takes its place (handle.mjs).
 *
 * NO ROOT EXPORT REACHES AN IMPLEMENTATION EXCEPT THROUGH HERE.
 */
import * as React from 'react';
import { make as PlainCardForm } from '../CardForm.bs.js';
import { make as PlainCardNumberField } from '../CardNumberField.bs.js';
import { make as PlainCardExpiryField } from '../CardExpiryField.bs.js';
import { make as PlainCardCVCField } from '../CardCVCField.bs.js';
import { make as PlainCardholderNameField } from '../CardholderNameField.bs.js';
import { createDetachedCardForm as createDetachedCardFormImpl } from '../createDetachedCardForm.mjs';
import { cardFieldsPath } from './availability.mjs';
import { DETACHED_OUTSIDE_SDK_ENGINE, FIELD_OUTSIDE_FORM } from './rule.mjs';
import { forwardingHandle, idleFieldHandle, refusingHandle, unsupportedError } from './handle.mjs';
import { NativeCardForm, NativeFormContext, REFUSED } from './NativeCardForm.mjs';
import { NativeField } from './NativeField.mjs';

const PREFIX = '[@juspay-tech/react-native-hyperswitch-vault]';

/* A form that cannot run here. Reports once per reason; draws the merchant's content, no field. */
const RefusedCardForm = React.forwardRef(function RefusedCardForm({ reason, onError, children }, ref) {
  React.useImperativeHandle(ref, () => refusingHandle(reason), [reason]);
  const report = React.useRef(onError);
  report.current = onError;
  React.useEffect(() => {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.error(`${PREFIX} The card fields cannot run in this app, so the card form draws no field. ${reason}`);
    }
    report.current?.(unsupportedError(reason));
  }, [reason]);
  return React.createElement(NativeFormContext.Provider, { value: REFUSED }, children ?? null);
});

export const CardForm = React.forwardRef(function CardForm(props, ref) {
  const path = cardFieldsPath();
  const [stopped, setStopped] = React.useState(null);
  const onGiveUp = React.useCallback((reason) => setStopped((already) => already ?? reason), []);

  /* The form mounted now, and the one handle the caller gets for it (handle.mjs). */
  const inner = React.useRef(null);
  React.useImperativeHandle(ref, () => forwardingHandle(() => inner.current), []);

  if (path.kind === 'sdk-engine') {
    /* Provider with null: fields under this plain form are plain even inside some outer native form. */
    const { onError, ...plain } = props;
    return React.createElement(
      NativeFormContext.Provider,
      { value: null },
      React.createElement(PlainCardForm, { ...plain, ref: inner })
    );
  }
  if (path.kind === 'native' && stopped === null) {
    const { onError, ...native } = props;
    return React.createElement(NativeCardForm, { ...native, ref: inner, forms: path.forms, onGiveUp });
  }
  return React.createElement(RefusedCardForm, {
    ref: inner,
    reason: stopped ?? path.reason,
    onError: props.onError,
    children: props.children,
  });
});
CardForm.displayName = 'CardForm';

/* Under a refusing form: no field, and a handle whose methods do nothing. */
const IdleField = React.forwardRef(function IdleField(_props, ref) {
  React.useImperativeHandle(ref, () => idleFieldHandle, []);
  return null;
});

/* Outside any <CardForm>, in an app's own engine: no field, and a development build says why. */
const FieldOutsideForm = React.forwardRef(function FieldOutsideForm(_props, ref) {
  React.useImperativeHandle(ref, () => idleFieldHandle, []);
  React.useEffect(() => {
    if (typeof __DEV__ !== 'undefined' && __DEV__) console.error(`${PREFIX} ${FIELD_OUTSIDE_FORM}`);
  }, []);
  return null;
});

const field = (elementType, Plain, displayName) => {
  const Field = React.forwardRef(function Field(props, ref) {
    const context = React.useContext(NativeFormContext);
    if (context === REFUSED) return React.createElement(IdleField, { ref });
    if (context === null) {
      /* No native form above: the plain field only in an SDK's own engine, never in an app's. */
      return cardFieldsPath().kind === 'sdk-engine'
        ? React.createElement(Plain, { ...props, ref })
        : React.createElement(FieldOutsideForm, { ref });
    }
    return React.createElement(NativeField, { ...props, ref, context, elementType });
  });
  Field.displayName = displayName;
  return Field;
};

export const CardNumberField = field('cardNumber', PlainCardNumberField, 'CardNumberField');
export const CardExpiryField = field('cardExpiry', PlainCardExpiryField, 'CardExpiryField');
export const CardCVCField = field('cardCvc', PlainCardCVCField, 'CardCVCField');
export const CardholderNameField = field('cardholderName', PlainCardholderNameField, 'CardholderNameField');

const DETACHED_EVENTS = ['ready', 'change'];

/* The detached form in an app's own engine: the same shape, no field, every tokenize refused. */
function refusingDetachedForm(reason) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.error(`${PREFIX} ${reason}`);
  const handle = refusingHandle(reason);
  const Host = () => null;
  Host.displayName = 'DetachedCardFormHost';
  const Field = ({ children }) =>
    React.createElement(NativeFormContext.Provider, { value: REFUSED }, children ?? null);
  Field.displayName = 'DetachedCardFormField';
  return {
    Host,
    Field,
    tokenize: handle.tokenize,
    reset: () => {},
    focus: () => {},
    update: () => {},
    getState: () => null,
    on: (event) => {
      if (!DETACHED_EVENTS.includes(event)) {
        throw new Error(
          `createDetachedCardForm: unknown event "${event}"; expected one of ${DETACHED_EVENTS.join(', ')}.`
        );
      }
      return () => {};
    },
  };
}

/* What the package root exports as createDetachedCardForm. */
export function createDetachedCardForm(config) {
  return cardFieldsPath().kind === 'sdk-engine'
    ? createDetachedCardFormImpl(config)
    : refusingDetachedForm(DETACHED_OUTSIDE_SDK_ENGINE);
}
