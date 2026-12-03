import { createDeferred } from './deferred';
import type { ProviderAdapter } from './ProviderAdapter';
import { errorResult, messageOf } from './results';
import type { FormStatus, TokenizeErrorCode, TokenizeResult } from './types';

export const DEFAULT_READY_TIMEOUT_MS = 10_000;

/*
 * A provider failure that says why the provider cannot run in this app keeps its code on every later
 * tokenize(): the Hyperswitch vault's card form, when its native fields cannot run here, fails with
 * unsupported_configuration (providers/hyperswitch/adapter.tsx). Any other failure, such as a
 * provider SDK that threw while starting, stays tokenization_failed.
 */
const KEPT_FAILURE_CODES: readonly TokenizeErrorCode[] = [
  'unsupported_configuration',
];

function failureCodeOf(error: unknown): TokenizeErrorCode {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return (
    KEPT_FAILURE_CODES.find((kept) => kept === code) ?? 'tokenization_failed'
  );
}

export interface CreateFormSessionOptions {
  readyTimeoutMs?: number;
}

export interface FormSession {
  readonly status: FormStatus;

  attachCollector(collector: unknown): void;

  fail(error: unknown): void;
  tokenize(providerData?: unknown): Promise<TokenizeResult>;
}

export function createFormSession(
  adapter: ProviderAdapter | null,
  options: CreateFormSessionOptions = {}
): FormSession {
  const readyTimeoutMs = options.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
  const ready = createDeferred<void>();
  const vaultType = adapter?.vaultType;

  let collector: unknown | undefined;
  let failure: { error: unknown } | undefined;
  let status: FormStatus = 'initializing';
  let inFlight: Promise<TokenizeResult> | undefined;

  async function waitForReady(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, readyTimeoutMs);
    });
    try {
      await Promise.race([ready.promise, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function run(providerData?: unknown): Promise<TokenizeResult> {
    if (!adapter) {
      return errorResult(
        undefined,
        'unsupported_configuration',
        'No vault configuration. Pass options.vaultDetails or options.sdkAuthorization on ' +
          '<HyperPaymentMethodSession>, or vaultDetails directly on <CardForm>.'
      );
    }

    if (collector === undefined && !failure) {
      await waitForReady();
    }

    if (failure) {
      return errorResult(
        vaultType,
        failureCodeOf(failure.error),
        messageOf(failure.error)
      );
    }

    if (collector === undefined) {
      return errorResult(
        vaultType,
        'sdk_not_ready',
        `The ${vaultType} card fields are not ready yet. Try again once the form has finished initializing.`
      );
    }

    status = 'tokenizing';
    /*
     * The save keeps its own result (a token, a refusal, unknown_outcome). The form goes back to
     * ready only if it did not fail while the save was in flight: a failure is final, and every
     * later save refuses with it.
     */
    try {
      const result = await adapter.tokenize(collector, providerData);
      status = failure ? 'error' : 'ready';
      return result;
    } catch (error) {
      status = failure ? 'error' : 'ready';
      return errorResult(vaultType, 'tokenization_failed', messageOf(error));
    }
  }

  return {
    get status() {
      return status;
    },

    attachCollector(next: unknown) {
      if (failure) return;
      collector = next;
      status = 'ready';
      ready.resolve();
    },

    fail(error: unknown) {
      failure = { error };
      status = 'error';
      ready.resolve();
    },

    tokenize(providerData?: unknown): Promise<TokenizeResult> {
      if (inFlight) return inFlight;
      const pending = run(providerData).finally(() => {
        if (inFlight === pending) inFlight = undefined;
      });
      inFlight = pending;
      return pending;
    },
  };
}
