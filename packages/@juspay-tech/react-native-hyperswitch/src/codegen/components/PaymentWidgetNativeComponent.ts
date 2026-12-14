import { codegenNativeComponent } from 'react-native';
import type { CodegenTypes, ViewProps } from 'react-native';

export interface NativeProps extends ViewProps {
  widgetType?: string;
  // The session a payment widget pays for (NativeHyperswitchModule.getSessionTag); 0 until known.
  sessionTag?: CodegenTypes.Int32;
  // Pass-through configuration object.
  options?: CodegenTypes.UnsafeMixed;
  // Both events carry { eventName, payload: <JSON string> }.
  onPaymentResult?: CodegenTypes.DirectEventHandler<{
    eventName: string;
    payload: string;
  }>;
  onPaymentEvent?: CodegenTypes.DirectEventHandler<{
    eventName: string;
    payload: string;
  }>;
  // A tapped payment method message action; separate from payment events.
  onMessageAction?: CodegenTypes.DirectEventHandler<{
    paymentMethod: string;
    paymentMethodType: string;
    index: CodegenTypes.Int32;
    text: string;
  }>;
  // The tag native resolves this widget by; module calls that name a widget pass it back.
  onSurface?: CodegenTypes.DirectEventHandler<{
    surfaceTag: CodegenTypes.Int32;
  }>;
  // `sessionTag` names no live session (it was closed, or its Activity is gone).
  onSessionLost?: CodegenTypes.DirectEventHandler<{
    sessionTag: CodegenTypes.Int32;
  }>;
}

export default codegenNativeComponent<NativeProps>('HyperswitchPaymentWidget');
