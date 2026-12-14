import { forwardRef, useMemo, useRef } from 'react';
import type { ViewStyle } from 'react-native';
import { useHyperElementsContext } from '../context/HyperElements';
import type { CvcWidgetOptions } from '../types/definitions';
import type {
  PaymentEventNative,
  PaymentEventResult,
} from '../types/NativeEventTypes';
import type { SavedMethodCustomization } from '../types/PaymentSheetConfiguration';
import NativePaymentWidgetImpl from './PaymentWidgetBridge';
import { useNativeViewTag } from './useNativeViewTag';
import { useWidgetSurface } from './useWidgetSurface';
import { PaymentResult } from '../types/paymentresult';
import { mapNativeResponseToPaymentResult } from '../native/NativeResponseMapper';
import { toCoreSubscribedEvents, toMerchantEvent } from '../utils/EventNames';

type CVCElementProps = {
  id?: string;
  options?: CvcWidgetOptions;
  onChange?: (event: PaymentEventResult) => void;
  onFocus?: () => void;
  onReady?: () => void;
  onBlur?: () => void;
  onPaymentResult?: (result: PaymentResult) => void;
  style?: ViewStyle;
};

type CVCWidgetRef = {
  confirmPayment: () => Promise<PaymentResult>;
};

export const CVCElement = forwardRef<CVCWidgetRef, CVCElementProps>(
  (props, _ref) => {
    const {
      id,
      options,
      onChange,
      onFocus,
      onBlur,
      onPaymentResult,
      style,
      onReady,
    } = props;
    const { paymentSessionConfig, hyperswitchConfig } =
      useHyperElementsContext();
    const viewRef = useRef(null);
    useNativeViewTag(viewRef, onReady);
    const { onSurface } = useWidgetSurface(id);

    const nativeOptions = useMemo(() => {
      const opts = options as
        | (CvcWidgetOptions & {
            paymentMethodLayout?: {
              savedMethodCustomization?: SavedMethodCustomization;
            };
          })
        | undefined;
      const layout = opts?.paymentMethodLayout;
      return {
        ...opts,
        // The SDK bundle uses its own event names; merchants keep the public ones.
        subscribedEvents: toCoreSubscribedEvents(
          opts?.subscribedEvents as string[] | undefined
        ),
        paymentMethodLayout: {
          ...layout,
          savedMethodCustomization: {
            ...layout?.savedMethodCustomization,
            cvcIcon: opts?.cvcIcon ?? 'shown',
          },
        },
      };
    }, [options]);

    const onPaymentEventInternal = (event: PaymentEventNative) => {
      const merchantEvent = toMerchantEvent(
        event.nativeEvent,
        options?.subscribedEvents as string[] | undefined
      );
      onChange?.(merchantEvent);

      if (event.nativeEvent.eventName === 'cvcStatusChange') {
        try {
          const outerDict = merchantEvent.payload as unknown as
            Record<string, unknown> | undefined;
          if (!outerDict) {
            return;
          }
          const cvcStatus = outerDict.cvcStatus as
            Record<string, unknown> | undefined;
          if (!cvcStatus) {
            return;
          }
          const isCvcFocused = Boolean(cvcStatus.isCvcFocused);
          const isCvcBlur = Boolean(cvcStatus.isCvcBlur);
          if (isCvcFocused) {
            onFocus?.();
          }
          if (isCvcBlur) {
            onBlur?.();
          }
        } catch {
          // Ignore malformed native events
        }
      }
    };

    const onPaymentResultInternal = (event: {
      nativeEvent: { payload?: string; result?: string };
    }) => {
      onPaymentResult?.(
        mapNativeResponseToPaymentResult(
          event.nativeEvent.payload ?? event.nativeEvent.result ?? ''
        )
      );
    };

    return (
      <NativePaymentWidgetImpl
        ref={viewRef}
        widgetType="cvcWidget"
        onPaymentEvent={onPaymentEventInternal}
        onPaymentResult={onPaymentResultInternal}
        onSurface={onSurface}
        options={{
          hyperswitchConfig: hyperswitchConfig || undefined,
          paymentSessionConfig: paymentSessionConfig || undefined,
          configuration: nativeOptions as Record<string, unknown>,
        }}
        style={style}
      />
    );
  }
);
