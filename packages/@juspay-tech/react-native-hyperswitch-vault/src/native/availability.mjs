/*
 * Where do the card fields run here? Asked once per engine, by the first card form that renders.
 *
 * In the merchant's engine the card fields run ONLY on the native path: each field is a native view
 * whose content runs in the vault's own JavaScript engine (decided 2026-12-02: no plain fallback, so
 * the card never sits in the merchant's engine). The native path runs only when ALL of these hold:
 *
 *   1. The app was built with the vault's native code. An app that was not rebuilt, an
 *      over-the-air JavaScript update on an older build, Expo Go and unit tests have no module.
 *   2. The new architecture is on. There is no native path for the old one.
 *   3. The app's build carries the bundle.
 *   4. The native code speaks this JavaScript's protocol version. (An over-the-air update can make
 *      this JavaScript newer than the app it runs in.)
 *   5. The app's React Native version is one the bundle was tested on.
 *
 * When one does not hold, there is no card form here: the answer carries the reason, and the form
 * reports it (choosers.mjs). There is no plain fallback in this engine.
 *
 * THE ONE EXCEPTION: an SDK's own engine (the vault's hosted bundle, or a checkout SDK's bundle that
 * includes the vault) sets __HYPERSWITCH_SDK_ENGINE__ and renders the plain fields. That engine is
 * already separate from the merchant's, and an engine must never try to start another engine.
 *
 * Returns { kind: 'native', forms } | { kind: 'sdk-engine' } | { kind: 'unsupported', reason }.
 */
import { TurboModuleRegistry } from 'react-native';
import { FORMS_MODULE, SDK_ENGINE_FLAG } from '../hosted/protocol.mjs';
import { NO_NATIVE_MODULE, whyNot } from './rule.mjs';

let decided;

function decide() {
  if (globalThis[SDK_ENGINE_FLAG] === true) return { kind: 'sdk-engine' };
  let forms;
  try {
    forms = TurboModuleRegistry.get(FORMS_MODULE);
  } catch {
    forms = null;
  }
  if (!forms) return { kind: 'unsupported', reason: NO_NATIVE_MODULE };
  let reason;
  try {
    reason = whyNot(forms.getConstants());
  } catch {
    reason = "The vault's native module could not be read.";
  }
  return reason === null ? { kind: 'native', forms } : { kind: 'unsupported', reason };
}

export function cardFieldsPath() {
  if (decided === undefined) decided = decide();
  return decided;
}
