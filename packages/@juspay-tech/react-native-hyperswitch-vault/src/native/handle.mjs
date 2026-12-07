/*
 * The one handle a <CardForm> gives its ref, whichever implementation is mounted under it.
 *
 * WHY ONE. A native form that stops is replaced by a refusing form (choosers.mjs), and React then
 * gives an inner ref a new object. A caller that kept the first object would keep calling a form
 * that is gone. The payment-methods SDK does exactly that: it reads the vault's ref once, in its
 * first effect. So the caller gets this object instead. It never changes, and each call goes to the
 * form that is mounted at that moment.
 *
 * With no form mounted, the calls refuse (tokenize: incomplete_field_set) and never throw.
 * createCardForm's object uses these same calls, so the two cannot drift apart.
 */
import {
  incompleteFieldSetMessage,
  tokenizeFailedWith,
  tokenizeIncompleteFieldSet,
  unsupportedConfiguration,
} from '../VaultResult.bs.js';

/* `current` returns the handle of the form mounted now, or null. */
export function forwardingHandle(current) {
  return {
    tokenize: () => {
      const form = current();
      return form ? form.tokenize() : Promise.resolve(tokenizeIncompleteFieldSet(incompleteFieldSetMessage));
    },
    /* The plain form has it (the checkout SDK pays through ./host); the native form does not. */
    confirmPayment: (input) => {
      const form = current();
      return form && typeof form.confirmPayment === 'function'
        ? form.confirmPayment(input)
        : Promise.resolve(unsupportedConfiguration());
    },
    reset: () => {
      current()?.reset();
    },
    focus: (field) => {
      current()?.focus(field);
    },
  };
}

/*
 * The handle of a form that cannot run here (choosers.mjs: the native path is not available, or the
 * native form stopped). Every tokenize is refused with unsupported_configuration and the reason,
 * the code the payment-methods SDK already passes on to the merchant. Nothing throws.
 */
export function refusingHandle(reason) {
  return {
    tokenize: () => Promise.resolve(tokenizeFailedWith('unsupported_configuration', reason)),
    confirmPayment: () => Promise.resolve(unsupportedConfiguration()),
    reset: () => {},
    focus: () => {},
  };
}

/* What a field's ref gets under a form that cannot run here: the field's methods, doing nothing. */
export const idleFieldHandle = Object.freeze({ focus() {}, blur() {}, clear() {} });

/* What onError receives. The same shape as every vault error. */
export const unsupportedError = (reason) => ({
  code: 'unsupported_configuration',
  message: reason,
  type: 'api_error',
});
