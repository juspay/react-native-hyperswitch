/*
 * A Jest mock of @juspay-tech/react-native-hyperswitch-vault, for an app's own unit tests.
 *
 * The real card fields are native only: they run in the vault's own engine, which needs the app's
 * native code, and Jest has none. Without this mock a <CardForm> under Jest draws no field and
 * reports unsupported_configuration. Opt in from your Jest setup file:
 *
 *     jest.mock('@juspay-tech/react-native-hyperswitch-vault', () =>
 *       require('@juspay-tech/react-native-hyperswitch-vault/jest'));
 *
 * Every export of the package is here, with the same names and handles, drawing simple placeholder
 * views (testID "vault-mock-<field>"). tokenize() resolves with a fixed test result; change it with
 * mockTokenizeResult(result) and put the default back with mockTokenizeResult().
 *
 * NEVER LOADED BY THE PACKAGE ITSELF. A run-time "is this a test?" switch inside the package would
 * be a switch other code in an app could flip to get fields outside the vault's engine. Only a
 * test's own jest.mock() can choose this file.
 *
 * Plain CommonJS and no JSX: Jest does not transform this package's files by default.
 */
'use strict';

const React = require('react');
const { Text, View } = require('react-native');

const DEFAULT_RESULT = Object.freeze({
  status: 'success',
  token: 'tok_vault_jest_mock',
  card: Object.freeze({ bin: '42424242', last4: '4242', brand: 'Visa', expiryMonth: '12', expiryYear: '2030' }),
});

let nextResult = DEFAULT_RESULT;

/* What every tokenize() in the mock resolves with from now on; no argument puts the default back. */
function mockTokenizeResult(result) {
  nextResult = result === undefined ? DEFAULT_RESULT : result;
}

const tokenize = () => Promise.resolve(nextResult);
const notInMock = () =>
  Promise.resolve({
    status: 'failed',
    error: { code: 'unsupported_configuration', message: 'Not available in the Jest mock.', type: 'api_error' },
  });
const formHandle = () => ({ tokenize, confirmPayment: notInMock, reset() {}, focus() {} });
const fieldHandle = () => ({ focus() {}, blur() {}, clear() {} });

const CardForm = React.forwardRef(function CardForm(props, ref) {
  React.useImperativeHandle(ref, formHandle, []);
  const onReady = React.useRef(props.onReady);
  onReady.current = props.onReady;
  React.useEffect(() => {
    if (typeof onReady.current === 'function') onReady.current({ elementType: 'cardForm' });
  }, []);
  return React.createElement(View, { testID: 'vault-mock-card-form' }, props.children);
});
CardForm.displayName = 'CardForm';

function field(elementType, label, displayName) {
  const Field = React.forwardRef(function Field(props, ref) {
    React.useImperativeHandle(ref, fieldHandle, []);
    return React.createElement(
      View,
      { testID: props.testID || `vault-mock-${elementType}`, accessibilityLabel: props.accessibilityLabel },
      React.createElement(Text, null, props.placeholder || label)
    );
  });
  Field.displayName = displayName;
  return Field;
}

const CardNumberField = field('cardNumber', 'Card number', 'CardNumberField');
const CardExpiryField = field('cardExpiry', 'MM / YY', 'CardExpiryField');
const CardCVCField = field('cardCvc', 'CVC', 'CardCVCField');
const CardholderNameField = field('cardholderName', 'Name on card', 'CardholderNameField');

const HyperswitchVaultForm = React.forwardRef(function HyperswitchVaultForm(props, ref) {
  return React.createElement(
    CardForm,
    { ...props, ref },
    React.createElement(CardNumberField),
    React.createElement(CardExpiryField),
    React.createElement(CardCVCField)
  );
});
HyperswitchVaultForm.displayName = 'HyperswitchVaultForm';

const quietEvents = () => () => {};

function createCardForm(config) {
  const Form = (props) => React.createElement(CardForm, { ...config, ...props });
  return { Form, tokenize, reset() {}, focus() {}, getState: () => null, on: quietEvents };
}

function createDetachedCardForm() {
  const Host = () => null;
  const Field = (props) => props.children;
  return { Host, Field, tokenize, reset() {}, focus() {}, update() {}, getState: () => null, on: quietEvents };
}

module.exports = {
  CardForm,
  CardNumberField,
  CardExpiryField,
  CardCVCField,
  CardholderNameField,
  HyperswitchVaultForm,
  createCardForm,
  createDetachedCardForm,
  mockTokenizeResult,
};
