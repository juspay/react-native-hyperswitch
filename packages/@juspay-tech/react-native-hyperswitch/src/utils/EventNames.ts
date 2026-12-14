import type { PaymentEventResult } from '../types/NativeEventTypes';

/** Maps the SDK bundle's widget event names to the names merchants subscribe with. */
const CORE_EVENT_NAMES: Record<string, string> = {
  PAYMENT_METHOD_INFO_CARD: 'cardDetailsChange',
  PAYMENT_METHOD_STATUS: 'paymentMethodChange',
  FORM_STATUS: 'formStatusChange',
  PAYMENT_METHOD_INFO_BILLING_ADDRESS: 'billingDetailsChange',
  PAYMENT_METHOD_INFO_ADDRESS: 'billingDetailsChange',
  CVC_STATUS: 'cvcStatusChange',
};

/** The bundle's names for the events a merchant subscribed to (unknown names are dropped). */
export function toCoreSubscribedEvents(
  subscribedEvents: readonly string[] | undefined
): string[] | undefined {
  if (!subscribedEvents) return undefined;
  const names = subscribedEvents
    .map((event) => CORE_EVENT_NAMES[event])
    .filter((name): name is string => name !== undefined);
  return [...new Set(names)];
}

/** The public name for a bundle event: the one the merchant subscribed with, if any. */
export function toMerchantEventName(
  coreName: string,
  subscribedEvents: readonly string[] | undefined
): string {
  const matches = (event: string) => CORE_EVENT_NAMES[event] === coreName;
  return (
    subscribedEvents?.find(matches) ??
    Object.keys(CORE_EVENT_NAMES).find(matches) ??
    coreName
  );
}

/** A widget event as merchants receive it: the public name, and the payload as an object. */
export function toMerchantEvent(
  nativeEvent: { eventName: string; payload: unknown },
  subscribedEvents: readonly string[] | undefined
): PaymentEventResult {
  let payload = nativeEvent.payload;
  if (typeof payload === 'string' && payload !== '') {
    try {
      payload = JSON.parse(payload);
    } catch {
      // Not JSON: hand it over as it came.
    }
  }
  return {
    eventName: toMerchantEventName(nativeEvent.eventName, subscribedEvents),
    payload: payload as PaymentEventResult['payload'],
  };
}
