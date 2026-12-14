import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import type { ViewStyle } from 'react-native';
import NativePaymentWidgetImpl from './PaymentWidgetBridge';
import type { PaymentSheetConfiguration } from '../types/PaymentSheetConfiguration';
import { useHyperElementsContext } from '../context/HyperElements';
import {
  makeUnknownEventWarningPayload,
  validateSubscribedEventStrings,
} from '../utils/EventValidator';
import type {
  PaymentEventNative,
  NativeEventEnvelope,
  PaymentEventResult,
} from '../types/NativeEventTypes';
import type { PaymentElementHandle } from '../types/definitions';
import type { PaymentResult } from '../types/paymentresult';
import { mapNativeResponseToPaymentResult } from '../native/NativeResponseMapper';
import NativeWidgetHelperModule from '../codegen/modules/NativeWidgetHelperModule';
import { useNativeViewTag } from './useNativeViewTag';
import { usePaymentMessages } from './usePaymentMessages';
import { useSessionTag } from './useSessionTag';
import { useWidgetSurface } from './useWidgetSurface';
import { toCoreSubscribedEvents, toMerchantEvent } from '../utils/EventNames';

type PaymentElementProps = {
  widgetId: string;
  options?: PaymentSheetConfiguration;
  onPaymentResult: (result: PaymentResult) => void;
  onChange?: (event: PaymentEventResult) => void;
  onReady?: () => void;
  style?: ViewStyle;
};

export const PaymentElement = forwardRef<
  PaymentElementHandle,
  PaymentElementProps
>((props, ref) => {
  const { widgetId, options, onPaymentResult, onChange, onReady, style } =
    props;
  const { paymentSessionConfig, hyperswitchConfig } = useHyperElementsContext();
  const viewRef = useRef(null);
  const messages = usePaymentMessages(options);
  useNativeViewTag(viewRef, onReady);
  const session = useSessionTag(paymentSessionConfig?.sdkAuthorization);
  const { surfaceTag, onSurface } = useWidgetSurface(widgetId);

  useImperativeHandle(
    ref,
    () => ({
      confirmPayment: (_options?: {
        confirmParams?: Record<string, any>;
      }): Promise<PaymentResult> => {
        if (viewRef.current == null) {
          return Promise.resolve({
            status: 'failed',
            type: 'widget_not_ready',
            message: 'Widget not ready',
          });
        }
        // Known once the native view has created the widget for the session.
        const tag = surfaceTag.current;
        if (tag === undefined) {
          return Promise.resolve({
            status: 'failed',
            type: 'WIDGET_NOT_READY',
            message: 'Widget not ready',
          });
        }
        return new Promise<PaymentResult>((resolve) => {
          NativeWidgetHelperModule.confirmPayment(tag, (raw) => {
            resolve(mapNativeResponseToPaymentResult(raw));
          });
        });
      },
    }),
    [surfaceTag]
  );

  const warningEmitted = useRef(false);

  useEffect(() => {
    if (!options || !onChange || warningEmitted.current) {
      return;
    }
    const subscribedEvents = options.subscribedEvents as string[] | undefined;

    const invalidEvents = validateSubscribedEventStrings(subscribedEvents);
    if (invalidEvents.length > 0) {
      warningEmitted.current = true;
      const warningPayload = makeUnknownEventWarningPayload(invalidEvents);
      onChange({
        eventName: 'UNKNOWN_EVENT_SUBSCRIBED',
        payload: JSON.stringify({
          message: warningPayload.message,
          invalidEvents: warningPayload.invalidEvents,
          validEvents: warningPayload.validEvents,
        }),
      });
    }
  }, [options, onChange]);

  const subscribedEvents = options?.subscribedEvents as string[] | undefined;

  // The SDK bundle uses its own event names; merchants keep the public ones.
  const nativeConfiguration = useMemo(
    () =>
      messages.configuration === undefined
        ? undefined
        : ({
            ...messages.configuration,
            subscribedEvents: toCoreSubscribedEvents(subscribedEvents),
          } as Record<string, unknown>),
    [messages.configuration, subscribedEvents]
  );

  const onPaymentResultInternal = (
    event: NativeEventEnvelope & {
      nativeEvent: {
        eventName: string;
        payload: string;
        target: number;
      };
    }
  ) => {
    onPaymentResult(
      mapNativeResponseToPaymentResult(
        event.nativeEvent.payload ?? event.nativeEvent.result ?? ''
      )
    );
  };

  const onPaymentEventInternal = (event: PaymentEventNative) => {
    onChange?.(toMerchantEvent(event.nativeEvent, subscribedEvents));
  };

  return (
    <NativePaymentWidgetImpl
      ref={viewRef}
      sessionTag={session.tag ?? 0}
      widgetType="widgetPaymentSheet"
      onPaymentEvent={onPaymentEventInternal}
      onMessageAction={(event) => messages.dispatch(event.nativeEvent)}
      onPaymentResult={onPaymentResultInternal}
      onSurface={onSurface}
      onSessionLost={session.refresh}
      options={{
        hyperswitchConfig: hyperswitchConfig || undefined,
        paymentSessionConfig: paymentSessionConfig || undefined,
        configuration: nativeConfiguration,
      }}
      style={{ ...style, flex: 1 }}
    />
  );
});
