import type { TurboModule } from 'react-native';
import { NativeModules, TurboModuleRegistry } from 'react-native';
import type { EventEmitter } from 'react-native/Libraries/Types/CodegenTypes';

export type CustomEndpoints = Object;
/* A tap names its message, the segment's index in it, and the text shown. */
export type MessageActionEvent = {
  paymentMethod: string;
  paymentMethodType: string;
  index: number;
  text: string;
};

export interface Spec extends TurboModule {
  initialise(
    publishableKey: string,
    platformPublishableKey: string,
    profileId: string,
    environment: string,
    customEndpoints: CustomEndpoints
  ): Promise<string>;

  presentPaymentSheet(params: Object): Promise<string>;
  readonly onPaymentSheetMessageAction: EventEmitter<MessageActionEvent>;

  getCustomerSavedPaymentMethods(params?: Object): Promise<string>;

  getCustomerLastUsedPaymentMethodData(): Promise<string>;

  getCustomerDefaultSavedPaymentMethodData(): Promise<string>;

  getCustomerSavedPaymentMethodData(): Promise<string>;

  confirmWithCustomerLastUsedPaymentMethod(reactTag: number): Promise<string>;

  confirmWithCustomerDefaultPaymentMethod(reactTag: number): Promise<string>;

  confirmWithCustomerPaymentToken(
    reactTag: number,
    token: string
  ): Promise<string>;

  isGooglePaySupported(): Promise<boolean>;

  isApplePaySupported(): Promise<boolean>;

  getWalletSession(params?: Object): Promise<string>;

  /** The tag of the session for `sdkAuthorization`: `{status: "succeeded", sessionTag}`. */
  getSessionTag(sdkAuthorization: string): Promise<string>;

  isWalletEligible(wallet: string): Promise<boolean>;

  launchWallet(wallet: string): Promise<string>;

  /** Starts replacing the intent of the session for `sdkAuthorization`. */
  updateIntentInit(sdkAuthorization: string): Promise<string>;

  /** Finishes the update with `newSdkAuthorization`; an empty string cancels it. */
  updateIntentComplete(
    sdkAuthorization: string,
    newSdkAuthorization: string
  ): Promise<string>;
}

/** TurboModule first, `NativeModules` as the fallback. */
const NativeHyperswitchModule =
  TurboModuleRegistry.get<Spec>('NativeHyperswitchModule') ??
  NativeModules.NativeHyperswitchModule;

export default NativeHyperswitchModule as Spec;
export { NativeHyperswitchModule };
