import type {
  HyperswitchConfiguration,
  PaymentSessionConfiguration,
} from '../types/definitions';
import type { PaymentResult } from '../types/paymentresult';
import type { PaymentSheetConfiguration } from '../types/PaymentSheetConfiguration';
import type {
  CustomerSavedPaymentMethodsSession,
  SavedPaymentMethodsConfiguration,
} from '../types/savedPaymentMethods';
import { buildPresentPaymentSheetPayload } from '../utils/LaunchOptions';
import { presentPaymentSheetWithPayload } from './presentPaymentSheet';
import { getCustomerSavedPaymentMethods } from './SavedPaymentMethods';
import { getWalletSession } from './WalletSession';
import NativeHyperswitchModule from '../codegen/modules/NativeHyperswitchModule';
import { parseNativeResponse } from '../native/NativeResponseMapper';
import type { WalletSessionHandle } from '../types/walletSession';

/** Options captured by every session-style factory (PaymentSession + Elements). */
type SessionBindings = {
  hyperswitchConfig: HyperswitchConfiguration;
  paymentSessionConfig: PaymentSessionConfiguration;
};

/** `presentPaymentSheet` shared by `PaymentSession` and `Elements`. */
export function bindPresentPaymentSheet(bindings: SessionBindings) {
  return async function presentPaymentSheet(
    configuration?: PaymentSheetConfiguration
  ): Promise<PaymentResult> {
    const payload = buildPresentPaymentSheetPayload(
      bindings.hyperswitchConfig,
      bindings.paymentSessionConfig,
      configuration
    );
    return presentPaymentSheetWithPayload(payload);
  };
}

/** `getCustomerSavedPaymentMethods` shared by `PaymentSession` and `Elements`. */
export function bindGetCustomerSavedPaymentMethods(bindings: SessionBindings) {
  return function getSaved(
    configuration?: SavedPaymentMethodsConfiguration
  ): Promise<CustomerSavedPaymentMethodsSession> {
    return getCustomerSavedPaymentMethods(
      bindings.hyperswitchConfig,
      bindings.paymentSessionConfig,
      configuration
    );
  };
}

export function bindGetWalletSession(bindings: SessionBindings) {
  return function getWallets(): Promise<WalletSessionHandle> {
    return getWalletSession(
      bindings.hyperswitchConfig,
      bindings.paymentSessionConfig
    );
  };
}

/** `updateIntent` for one session; failures are swallowed. */
export function bindUpdateIntent(bindings: SessionBindings) {
  return async function updateIntent(
    intentResolver: () => Promise<PaymentSessionConfiguration | null>
  ): Promise<void> {
    const sdkAuthorization = bindings.paymentSessionConfig.sdkAuthorization;
    const started = await NativeHyperswitchModule.updateIntentInit(
      sdkAuthorization
    ).then(
      (raw) => parseNativeResponse(raw).status === 'succeeded',
      () => false
    );
    // Completing an update that never started would hand its intent to another running update.
    if (!started) return;
    // No new authorization (the resolver failed or returned no intent) cancels.
    let newSdkAuthorization: string;
    try {
      newSdkAuthorization = (await intentResolver())?.sdkAuthorization ?? '';
    } catch {
      newSdkAuthorization = '';
    }
    await NativeHyperswitchModule.updateIntentComplete(
      sdkAuthorization,
      newSdkAuthorization
    ).catch(() => undefined);
  };
}
