import { requireNativeComponent } from 'react-native';
import type { NativePaymentWidgetPropTypes } from '../types/NativeEventTypes';

declare global {
  var nativeFabricUIManager: unknown | null | undefined;
}

/** The native component's props: the exported shape plus what only this package passes. */
type NativePaymentWidgetProps = Omit<
  NativePaymentWidgetPropTypes,
  'sdkAuthorization'
> & {
  /** The session a payment widget pays for; 0 until known. */
  sessionTag?: number;
  onSurface?: (event: { nativeEvent: { surfaceTag: number } }) => void;
  onSessionLost?: () => void;
};

type NativePaymentWidgetComponent =
  React.ComponentType<NativePaymentWidgetProps>;

const NativePaymentWidgetImpl: NativePaymentWidgetComponent =
  global.nativeFabricUIManager != null
    ? (require('../codegen/components/PaymentWidgetNativeComponent')
        .default as NativePaymentWidgetComponent)
    : (requireNativeComponent(
        'HyperswitchPaymentWidget'
      ) as unknown as NativePaymentWidgetComponent);

export default NativePaymentWidgetImpl;
