import type {
  HyperswitchConfiguration,
  PaymentSession,
  PaymentSessionConfiguration,
} from '../types/definitions';
import {
  bindGetCustomerSavedPaymentMethods,
  bindGetWalletSession,
  bindPresentPaymentSheet,
  bindUpdateIntent,
} from './binders';

export function createPaymentSession(
  hyperswitchConfig: HyperswitchConfiguration,
  paymentSessionConfig: PaymentSessionConfiguration
): PaymentSession {
  const bindings = { hyperswitchConfig, paymentSessionConfig };
  return {
    presentPaymentSheet: bindPresentPaymentSheet(bindings),
    getCustomerSavedPaymentMethods:
      bindGetCustomerSavedPaymentMethods(bindings),
    getWalletSession: bindGetWalletSession(bindings),
    updateIntent: bindUpdateIntent(bindings),
  };
}
