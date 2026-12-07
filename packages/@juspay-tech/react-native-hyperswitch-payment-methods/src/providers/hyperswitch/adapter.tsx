import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { useColorScheme } from 'react-native';

import { fieldChange } from '../../core/fieldChange';
import { FormContext } from '../../core/FormContext';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import { errorResult, messageOf } from '../../core/results';
import type {
  CardDetails,
  ElementType,
  TokenizeErrorCode,
  TokenizeResult,
} from '../../core/types';
import { environmentOf } from '../../session/config';
import { SessionContext } from '../../session/SessionContext';
import { toVaultAppearance } from './appearance';
import type { HyperswitchVaultData } from './types';

declare const require: (moduleId: string) => unknown;

type VaultSdk = any;

let vaultSdk: VaultSdk = null;
try {
  vaultSdk = require('@juspay-tech/react-native-hyperswitch-vault') as VaultSdk;
} catch {
  vaultSdk = null;
}

export const hyperswitchVaultSdkAvailable = vaultSdk != null;

const {
  CardForm: VaultCardForm,
  CardNumberField: VaultCardNumberField,
  CardExpiryField: VaultCardExpiryField,
  CardCVCField: VaultCardCVCField,
  CardholderNameField: VaultCardholderNameField,
} = vaultSdk ?? ({} as VaultSdk);

const VAULT_TYPE = 'hyperswitch' as const;

const FIELD_COMPONENT: Record<ElementType, unknown> = {
  cardNumber: VaultCardNumberField,
  cardExpiry: VaultCardExpiryField,
  cardCvc: VaultCardCVCField,
  cardholderName: VaultCardholderNameField,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateVaultData(raw: unknown): HyperswitchVaultData {
  if (
    !isRecord(raw) ||
    typeof raw.sdkAuthorization !== 'string' ||
    !raw.sdkAuthorization
  ) {
    throw new Error(
      'Hyperswitch vaultData requires a non-empty string "sdkAuthorization". Received: ' +
        JSON.stringify(raw)
    );
  }
  return raw as unknown as HyperswitchVaultData;
}

const Host: ProviderAdapter['Host'] = ({
  vaultData,
  onReady,
  onError,
  onCardDetails,
  children,
}) => {
  const data = vaultData as HyperswitchVaultData;
  const formRef = useRef<any>(null);

  /*
   * The vault's card fields are native only: where they cannot run (an app built without them, an
   * over-the-air update onto an older build), the vault's CardForm draws no field and calls onError
   * with unsupported_configuration, and that error goes on to the merchant.
   *   - Refused up front: the form is never reported ready. The vault's form is a child, so its
   *     error arrives before this component's first effect decides "ready".
   *   - Stops after it was up, or does not open within the vault's 15 seconds: it was already
   *     reported ready (its ref exists at once), so the merchant gets onReady and later onError.
   *     The session fails then, and every later save refuses with unsupported_configuration.
   */
  const refused = useRef(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onVaultError = useCallback((error: any) => {
    refused.current = true;
    const failure = new Error(
      typeof error?.message === 'string' && error.message !== ''
        ? error.message
        : 'The Hyperswitch vault card form cannot run in this app.'
    ) as Error & { code?: string };
    failure.code =
      typeof error?.code === 'string'
        ? error.code
        : 'unsupported_configuration';
    onErrorRef.current(failure);
  }, []);

  const session = useContext(SessionContext);
  const form = useContext(FormContext);
  const locale = session?.locale ?? undefined;
  const layers = form?.appearances;
  /* Follows the device between renders, so a scheme switch re-themes the fields. */
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const appearance = useMemo(
    () => (layers ? toVaultAppearance(layers, scheme) : undefined),
    [layers, scheme]
  );

  /* customEndpoints, passed on below, win over this. Otherwise the vault confirms in vaultData's
     environment, else the session's (the one its lookup used), else PROD. */
  const environment = environmentOf(
    data.environment ?? session?.hyper?.environment
  );

  /* The merchant's endpoints (an EU or self-hosted backend) reach the vault as well, so its
     confirm / update calls go to the backend the session lives on, not the default host. */
  const customEndpoints = session?.hyper?.customEndpoints;

  // const expiresAt = session?.expiresAt ?? undefined;
  // const vaultSession = useMemo(
  //   () =>
  //     expiresAt
  //       ? {
  //           vault_details: {
  //             vault_type: 'hyperswitch',
  //             vault_data: { sdk_authorization: data.sdkAuthorization },
  //           },
  //           expires_at: expiresAt,
  //         }
  //       : undefined,
  //   [expiresAt, data.sdkAuthorization]
  // );

  /*
   * Once per form session. onReady changes only when CardForm makes a new session, which needs the
   * collector again; onError is read through its ref, so a re-render of the merchant's screen does
   * not run this again (that would fire the merchant's onReady a second time, even during a save).
   */
  useEffect(() => {
    /* The vault said it cannot run here: its error already went out, so no "ready". */
    if (refused.current) return;
    if (formRef.current) onReady(formRef.current);
    else
      onErrorRef.current(
        new Error('The Hyperswitch vault form did not mount.')
      );
  }, [onReady]);

  return (
    <VaultCardForm
      ref={formRef}
      onError={onVaultError}
      // session={vaultSession}
      vaultDetails={{
        vaultType: 'hyperswitch',
        vaultData: { sdkAuthorization: data.sdkAuthorization },
      }}
      environment={environment}
      customEndpoints={customEndpoints}
      locale={locale}
      appearance={appearance}
      onChange={(event: any) => {
        const payload = event?.payload ?? {};
        const details: Partial<CardDetails> = {
          bin: payload.bin ?? null,
          extendedBin: payload.extendedBin ?? null,
          last4: payload.last4 ?? null,
          brand: payload.brand ?? null,
          expiryMonth: payload.expiryMonth ?? null,
          expiryYear: payload.expiryYear ?? null,
        };
        onCardDetails?.(details);
      }}
    >
      {children}
    </VaultCardForm>
  );
};

const Field: ProviderAdapter['Field'] = ({
  elementType,
  styles,
  placeholder,
  label,
  labelBehavior,
  errorDisplay,
  unstyled,
  savedCard,
  cvcIcon,
  cardBrandIcon,
  onChange,
  onFocus,
  onBlur,
}) => {
  const Component = FIELD_COMPONENT[elementType] as any;
  if (!Component) return null;

  return (
    <Component
      styles={styles}
      placeholder={placeholder}
      label={label}
      labelBehavior={labelBehavior}
      errorDisplay={errorDisplay}
      unstyled={unstyled}
      options={savedCard ? { savedCard } : undefined}
      cvcIcon={elementType === 'cardCvc' ? cvcIcon : undefined}
      cardBrandIcon={elementType === 'cardNumber' ? cardBrandIcon : undefined}
      onChange={(event: any) =>
        onChange?.(
          fieldChange(elementType, {
            empty: Boolean(event?.empty),
            valid: Boolean(event?.valid),
            touched: Boolean(event?.touched),
            brand: event?.brand,
            error: event?.error,
          })
        )
      }
      onFocus={() => onFocus?.({ elementType })}
      onBlur={() => onBlur?.({ elementType })}
    />
  );
};

const SHARED_CODES = new Set<string>([
  'validation_error',
  'incomplete_field_set',
  'unsupported_configuration',
  'session_expired',
  'session_consumed',
  'invalid_session',
  'unknown_outcome',
  'tokenization_failed',
]);

const tokenize: ProviderAdapter['tokenize'] = async (
  collector
): Promise<TokenizeResult> => {
  try {
    const result = await (collector as any).tokenize();

    if (result?.status === 'success') {
      const success: TokenizeResult = {
        status: 'success',
        vaultType: VAULT_TYPE,
        data: {
          tokens: { payment_method_token: result.token },
          raw: result,
        },
      };
      return result.card ? { ...success, card: result.card } : success;
    }

    const code: TokenizeErrorCode = SHARED_CODES.has(result?.error?.code)
      ? result.error.code
      : 'tokenization_failed';
    return errorResult(
      VAULT_TYPE,
      code,
      result?.error?.message ?? 'The card could not be tokenized.'
    );
  } catch (error) {
    return errorResult(VAULT_TYPE, 'tokenization_failed', messageOf(error));
  }
};

export const hyperswitchVaultAdapter: ProviderAdapter = {
  vaultType: VAULT_TYPE,
  validateVaultData,
  Host,
  Field,
  tokenize,
};
