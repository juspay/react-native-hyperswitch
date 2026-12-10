import { createFormSession } from './formSession';
import type { FormSession } from './formSession';
import { mountedField, savedCardOf, withSavedCard } from './savedCard';
import type { MountedField, MountedFields } from './savedCard';
import { createFieldOwners, SOLE_OWNER } from './fieldOwners';
import { checkConfiguration } from './savedCard';
import { tokenizedCardOf } from './results';
import type { ProviderAdapter } from './ProviderAdapter';
import type { FormLog } from '../logging/formLog';
import type {
  Appearance,
  CardDetails,
  ElementType,
  FieldChange,
  FieldOptions,
  FormStatus,
  TokenizeResult,
  VaultType,
} from './types';

export interface FormCore {
  readonly vaultType: VaultType;
  readonly adapter: ProviderAdapter;
  readonly appearances: readonly Appearance[];
  readonly unstyled?: boolean;
  collector: unknown | undefined;
  status: FormStatus;
  readonly session: FormSession;
  readonly fields: Partial<Record<ElementType, FieldChange>>;
  readonly mounted: MountedFields;
  details: Partial<CardDetails>;
  /* The form's logs; absent outside a session. */
  readonly log?: FormLog;
  subscribe(listener: () => void): () => void;
  notify(): void;
  registerField(
    elementType: ElementType,
    options?: FieldOptions,
    owner?: object
  ): void;
  forgetField(elementType: ElementType, owner?: object): void;
  reportChange(change: FieldChange): void;
  tokenize(providerData?: unknown): Promise<TokenizeResult>;
}

export function createFormCore(
  adapter: ProviderAdapter,
  appearances: readonly Appearance[],
  readyTimeoutMs?: number,
  log?: FormLog
): FormCore {
  const listeners = new Set<() => void>();
  const session = createFormSession(
    adapter,
    readyTimeoutMs !== undefined ? { readyTimeoutMs } : {}
  );

  /* Which field of each type the form goes by (core/fieldOwners.ts). */
  const owners = createFieldOwners<MountedField>();

  const core: FormCore = {
    vaultType: adapter.vaultType,
    adapter,
    appearances,
    collector: undefined,
    status: 'initializing',
    session,
    fields: {},
    mounted: {},
    details: {},
    ...(log ? { log } : {}),

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify() {
      listeners.forEach((listener) => listener());
    },
    registerField(elementType, options, owner = SOLE_OWNER) {
      core.mounted[elementType] = owners.set(
        elementType,
        owner,
        mountedField(elementType, options)
      );
    },
    forgetField(elementType, owner = SOLE_OWNER) {
      /* A field of the type that stays reports its state again when it changes. */
      delete core.fields[elementType];
      const stays = owners.remove(elementType, owner);
      if (stays) core.mounted[elementType] = stays;
      else delete core.mounted[elementType];
    },
    reportChange(change) {
      core.fields[change.elementType] = change;
    },

    async tokenize(providerData?: unknown) {
      const run = async (): Promise<TokenizeResult> => {
        const problem = checkConfiguration(core.vaultType, core.mounted);
        if (problem) return problem;

        const result = await session.tokenize(providerData);
        core.status = session.status;
        core.notify();
        if (result.status !== 'success') return result;

        const card = tokenizedCardOf(core.details);
        return withSavedCard(
          card ? { ...result, card } : result,
          savedCardOf(core.mounted)
        );
      };
      return log ? log.tokenize(core.vaultType, adapter, run) : run();
    },
  };

  return core;
}
