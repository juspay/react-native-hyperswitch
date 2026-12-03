/*
 * The part of "can the native path run here?" that is a judgement on plain data: what the vault's
 * native module reports about the app. Kept apart from availability.mjs so it can be tested
 * without React Native.
 *
 * There is no other path for the card fields in the merchant's engine (decided 2026-12-02: native
 * fields only), so when the answer is no, the merchant is told why. The reasons name the app's
 * setup only: nothing from the vault's engine is in them.
 */
import { PROTOCOL_VERSION, TESTED_REACT_NATIVE } from '../hosted/protocol.mjs';

const range = `0.${TESTED_REACT_NATIVE.from} to 0.${TESTED_REACT_NATIVE.to}`;

/* Why the native path cannot run with what the native module reports, or null when it can. */
export function whyNot(info) {
  if (typeof info !== 'object' || info === null) {
    return "The vault's native module gave no information about this app.";
  }
  if (info.newArchitecture !== true) {
    return "This app does not run React Native's new architecture, which the vault's card fields need.";
  }
  if (info.bundled !== true) {
    return `This app was built without the vault's engine. The card fields need React Native ${range}, the new architecture and Hermes when the app is built.`;
  }
  if (info.protocolVersion !== PROTOCOL_VERSION) {
    return "The vault's native code in this app does not match its JavaScript (for example after an over-the-air update). Rebuild the app with the installed package version.";
  }
  if (typeof info.reactNativeMinor !== 'number') {
    return "The vault's native module did not report this app's React Native version.";
  }
  if (info.reactNativeMinor < TESTED_REACT_NATIVE.from || info.reactNativeMinor > TESTED_REACT_NATIVE.to) {
    return `React Native 0.${info.reactNativeMinor} is not supported by the vault's card fields (${range}).`;
  }
  return null;
}

export function supports(info) {
  return whyNot(info) === null;
}

/* The reason when the app has no vault native module at all. */
export const NO_NATIVE_MODULE =
  "The vault's native card fields are not in this app. Either the app was not rebuilt after " +
  'installing the package, or its setup is not supported: the card fields need ' +
  'React Native 0.82 to 0.88, the new architecture and Hermes, and the Android build log or the ' +
  'pod install output says which is missing. Expo Go, unit tests and over-the-air updates onto an ' +
  'older build have no native code; unit tests can use the package\'s Jest mock ' +
  '("@juspay-tech/react-native-hyperswitch-vault/jest").';

/* A field that is not inside a <CardForm>, in an app's own engine. */
export const FIELD_OUTSIDE_FORM =
  "A card field draws only inside a <CardForm>. The vault's card fields are native only, so a field " +
  "outside one, or inside createDetachedCardForm's Field, draws nothing in an app's own JavaScript.";

/* createDetachedCardForm used in an app's own engine. */
export const DETACHED_OUTSIDE_SDK_ENGINE =
  "createDetachedCardForm runs only inside an SDK's own engine. In an app's own JavaScript the card " +
  'fields are native only: use <CardForm> and its fields.';

/* The reasons when a native form stops after it was chosen. */
export const DID_NOT_START = "The card form did not start in the vault's engine.";
export const STOPPED = "The card form stopped in the vault's engine. Whatever was typed is gone.";
export const FIELD_STOPPED = "A card field stopped in the vault's engine. Whatever was typed is gone.";
