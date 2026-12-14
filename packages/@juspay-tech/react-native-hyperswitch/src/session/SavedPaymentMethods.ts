import NativeHyperswitchModule from '../codegen/modules/NativeHyperswitchModule';
import {
  HyperswitchConfiguration,
  PaymentSessionConfiguration,
} from '../types/definitions';
import {
  CustomerSavedPaymentMethodsSession,
  CustomerLastUsedPaymentMethod,
  SavedPaymentMethodsConfiguration,
} from '../types/savedPaymentMethods';
import type { PaymentResult } from '../types/paymentresult';
import {
  mapNativeResponseToPaymentResult,
  parseNativeResponse,
} from '../native/NativeResponseMapper';
import { getWidget, isWidgetMounted } from '../widget/WidgetRegistry';

/** The tag native resolves CVC widget `widgetId` by; undefined until its view exists. */
function getSurfaceTag(widgetId?: string): number | undefined {
  if (!widgetId) {
    throw new Error('A widgetId is required to confirm a saved payment method');
  }
  if (!isWidgetMounted(widgetId)) {
    throw new Error(`Widget ${widgetId} not found or not mounted`);
  }
  return getWidget(widgetId);
}

/** What native answers when the tag it is given names no CVC widget. */
function cvcWidgetNotReady(widgetId?: string): PaymentResult {
  return mapNativeResponseToPaymentResult(
    JSON.stringify({
      status: 'failed',
      code: 'NO_WIDGET',
      message: `CvcWidget ${widgetId} is not ready`,
    })
  );
}

type RawCustomerPaymentMethod = Omit<
  CustomerLastUsedPaymentMethod,
  'billing'
> & {
  billing?: string | CustomerLastUsedPaymentMethod['billing'];
};

function parseBilling(
  raw: RawCustomerPaymentMethod['billing']
): CustomerLastUsedPaymentMethod['billing'] {
  if (raw == null || typeof raw !== 'string') {
    return (raw ?? null) as CustomerLastUsedPaymentMethod['billing'];
  }
  try {
    return JSON.parse(raw) as CustomerLastUsedPaymentMethod['billing'];
  } catch {
    return null;
  }
}

function parsePaymentMethod(raw: string): CustomerLastUsedPaymentMethod | null {
  try {
    const parsed = JSON.parse(raw) as RawCustomerPaymentMethod;
    const result: CustomerLastUsedPaymentMethod = {
      ...parsed,
      billing: parseBilling(parsed.billing),
    };
    return result;
  } catch {
    return null;
  }
}

export function createCustomerSavedPaymentMethodsSession(): CustomerSavedPaymentMethodsSession {
  return {
    async getCustomerLastUsedPaymentMethodData(): Promise<CustomerLastUsedPaymentMethod | null> {
      const raw =
        await NativeHyperswitchModule.getCustomerLastUsedPaymentMethodData();
      return parsePaymentMethod(raw);
    },

    async getCustomerDefaultSavedPaymentMethodData(): Promise<CustomerLastUsedPaymentMethod | null> {
      const raw =
        await NativeHyperswitchModule.getCustomerDefaultSavedPaymentMethodData();
      return parsePaymentMethod(raw);
    },

    async getCustomerSavedPaymentMethodData(): Promise<CustomerLastUsedPaymentMethod | null> {
      const raw =
        await NativeHyperswitchModule.getCustomerSavedPaymentMethodData();
      return parsePaymentMethod(raw);
    },

    async confirmWithCustomerLastUsedPaymentMethod(args?: {
      id?: string;
    }): Promise<PaymentResult> {
      const surfaceTag = getSurfaceTag(args?.id);
      if (surfaceTag === undefined) return cvcWidgetNotReady(args?.id);
      const raw =
        await NativeHyperswitchModule.confirmWithCustomerLastUsedPaymentMethod(
          surfaceTag
        );
      return mapNativeResponseToPaymentResult(raw);
    },

    async confirmWithCustomerDefaultPaymentMethod(args?: {
      id?: string;
    }): Promise<PaymentResult> {
      const surfaceTag = getSurfaceTag(args?.id);
      if (surfaceTag === undefined) return cvcWidgetNotReady(args?.id);
      const raw =
        await NativeHyperswitchModule.confirmWithCustomerDefaultPaymentMethod(
          surfaceTag
        );
      return mapNativeResponseToPaymentResult(raw);
    },
  };
}

export async function getCustomerSavedPaymentMethods(
  hyperswitchConfig: HyperswitchConfiguration,
  paymentSessionConfig: PaymentSessionConfiguration,
  configuration?: SavedPaymentMethodsConfiguration
): Promise<CustomerSavedPaymentMethodsSession> {
  const payload = {
    hyperswitchConfig,
    paymentSessionConfig,
    configuration: {
      ...configuration,
      paymentMethodLayout: {
        savedMethodCustomization: {
          hiddenPaymentMethods: configuration?.hiddenPaymentMethods ?? [],
        },
      },
    },
  };
  const raw =
    await NativeHyperswitchModule.getCustomerSavedPaymentMethods(payload);
  const { status, code, message } = parseNativeResponse(raw);
  // Android reports failures as status "failed", iOS as code "error".
  if (status === 'failed' || code === 'error') {
    throw new Error(message ?? 'Failed to load saved payment methods');
  }
  return createCustomerSavedPaymentMethodsSession();
}
