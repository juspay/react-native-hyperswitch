import {
  toCoreSubscribedEvents,
  toMerchantEvent,
  toMerchantEventName,
} from '../EventNames';

describe('toCoreSubscribedEvents', () => {
  it('maps 1.x names to the bundle names', () => {
    expect(
      toCoreSubscribedEvents([
        'PAYMENT_METHOD_INFO_CARD',
        'PAYMENT_METHOD_STATUS',
        'FORM_STATUS',
        'PAYMENT_METHOD_INFO_BILLING_ADDRESS',
        'CVC_STATUS',
      ])
    ).toEqual([
      'cardDetailsChange',
      'paymentMethodChange',
      'formStatusChange',
      'billingDetailsChange',
      'cvcStatusChange',
    ]);
  });

  it('dedupes the two address aliases and drops unknown names', () => {
    expect(
      toCoreSubscribedEvents([
        'PAYMENT_METHOD_INFO_ADDRESS',
        'PAYMENT_METHOD_INFO_BILLING_ADDRESS',
        'NOT_AN_EVENT',
      ])
    ).toEqual(['billingDetailsChange']);
  });

  it('keeps "not configured" distinct from "none"', () => {
    expect(toCoreSubscribedEvents(undefined)).toBeUndefined();
    expect(toCoreSubscribedEvents([])).toEqual([]);
  });
});

describe('toMerchantEventName', () => {
  it('answers with the alias the merchant subscribed with', () => {
    expect(
      toMerchantEventName('billingDetailsChange', [
        'PAYMENT_METHOD_INFO_ADDRESS',
      ])
    ).toBe('PAYMENT_METHOD_INFO_ADDRESS');
    expect(
      toMerchantEventName('billingDetailsChange', [
        'PAYMENT_METHOD_INFO_BILLING_ADDRESS',
      ])
    ).toBe('PAYMENT_METHOD_INFO_BILLING_ADDRESS');
  });

  it('falls back to the primary 1.x name, then to the bundle name', () => {
    expect(toMerchantEventName('cvcStatusChange', undefined)).toBe(
      'CVC_STATUS'
    );
    expect(toMerchantEventName('surchargeInfo', undefined)).toBe(
      'surchargeInfo'
    );
  });
});

describe('toMerchantEvent', () => {
  it('renames and parses the JSON payload', () => {
    expect(
      toMerchantEvent(
        {
          eventName: 'cvcStatusChange',
          payload: '{"cvcStatus":{"isCvcFocused":true,"isCvcEmpty":true}}',
        },
        ['CVC_STATUS']
      )
    ).toEqual({
      eventName: 'CVC_STATUS',
      payload: { cvcStatus: { isCvcFocused: true, isCvcEmpty: true } },
    });
  });

  it('passes non-JSON and object payloads through', () => {
    expect(
      toMerchantEvent({ eventName: 'formStatusChange', payload: 'oops' }, [])
        .payload
    ).toBe('oops');
    const payload = { status: 'COMPLETE' };
    expect(
      toMerchantEvent({ eventName: 'formStatusChange', payload }, []).payload
    ).toBe(payload);
  });
});
