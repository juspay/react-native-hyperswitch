/*
 * Runtime entry for the package root. The ONLY source of runtime values for `.`.
 *
 * `src/public.ts` is the parallel type-only surface (tsc runs with emitDeclarationOnly, so nothing
 * there executes). The two must agree; `scripts/verify-public-surface.mjs` fails the build if they
 * drift.
 *
 * The form and the fields are small choosers over the ReScript components (see below): one render
 * frame that decides where the field runs. Everything else is a direct binding.
 *
 * The names are the web SDK's: `cardNumber`, `cardExpiry`, `cardCvc` become `CardNumberField`,
 * `CardExpiryField`, `CardCVCField`. The legacy `*Widget` spellings, the `HyperswitchVault`
 * namespace and the standalone saved-card form were removed with that alignment; a saved card is
 * now `<CardCVCField savedCard={...} />` inside `<CardForm>`, as it is on the web.
 */

import {
  CardForm as CardFormChooser,
  CardNumberField as CardNumberFieldChooser,
  CardExpiryField as CardExpiryFieldChooser,
  CardCVCField as CardCVCFieldChooser,
  CardholderNameField as CardholderNameFieldChooser,
  createDetachedCardForm as createDetachedCardFormChooser,
} from './native/choosers.mjs';
import { createCardForm as createCardFormImpl } from './createCardForm.mjs';

/*
 * The form and its fields run on the native path only (each field a native view whose content runs
 * in the vault's own engine). Where that cannot run, the form reports unsupported_configuration
 * through onError and tokenize(), and draws no field; inside an SDK's own engine the plain fields
 * render. The rule is in ./native/choosers.mjs and ./native/availability.mjs.
 */
export const CardForm = CardFormChooser;
export const CardNumberField = CardNumberFieldChooser;
export const CardExpiryField = CardExpiryFieldChooser;
export const CardCVCField = CardCVCFieldChooser;
export const CardholderNameField = CardholderNameFieldChooser;

/*
 * Deliberately NOT exported: the ready-made HyperswitchVaultForm (src/HyperswitchVaultForm.res). It
 * draws the plain fields, so in an app's own engine the card would be typed in the app's JavaScript.
 * The code stays in the package; only the root does not expose it.
 */

/*
 * The imperative spelling of <CardForm>, for callers who want to hold the form in a variable and
 * drive it with method calls the way the web's `cardForm()` object is driven.
 */
export const createCardForm = createCardFormImpl;

/*
 * A card form whose fields each sit in a React root of their own (one native view per field), for an
 * SDK's own engine. In an app's own JavaScript it refuses (native fields only: its fields would be
 * plain inputs there); see ./native/choosers.mjs. Exported from the root only: no subpath, so every
 * React Native version's Metro resolves it.
 */
export const createDetachedCardForm = createDetachedCardFormChooser;
