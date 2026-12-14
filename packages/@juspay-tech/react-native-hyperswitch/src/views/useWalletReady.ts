import { useEffect, useRef, useState } from 'react';
import {
  useHyperElementsLoading,
  useOptionalPaymentSession,
  useOptionalWalletSession,
} from '../context/HyperElements';
import type { PaymentSession } from '../types/definitions';
import type { PaymentResult } from '../types/paymentresult';
import type { WalletName, WalletSessionHandle } from '../types/walletSession';

export type WalletReadiness = 'loading' | 'ready' | 'unavailable';

export type WalletReadyOptions = {
  wallet: WalletName;
  label: string;
  session?: PaymentSession;
  onReady?: () => void;
  onLoadError?: (error: PaymentResult) => void;
};

/** Resolves a wallet button's eligibility; fires `onReady` or `onLoadError` once per intent. */
export function useWalletReady({
  wallet,
  label,
  session,
  onReady,
  onLoadError,
}: WalletReadyOptions): WalletReadiness {
  const [readiness, setReadiness] = useState<WalletReadiness>('loading');
  const contextSession = useOptionalPaymentSession();
  const elementsLoading = useHyperElementsLoading();
  const { walletSession, load } = useOptionalWalletSession();

  const onReadyRef = useRef(onReady);
  const onLoadErrorRef = useRef(onLoadError);
  const walletSessionRef = useRef(walletSession);
  const loadRef = useRef(load);

  useEffect(() => {
    onReadyRef.current = onReady;
    onLoadErrorRef.current = onLoadError;
    walletSessionRef.current = walletSession;
    loadRef.current = load;
  }, [onReady, onLoadError, walletSession, load]);

  useEffect(() => {
    let cancelled = false;
    setReadiness('loading');
    if (!session && !contextSession && elementsLoading) {
      // <HyperElements> has not created its session yet; this runs again once it has.
      return;
    }

    const fail = (type: string, message: string) => {
      setReadiness('unavailable');
      onLoadErrorRef.current?.({ status: 'failed', type, message });
    };

    const resolveWallets = async (): Promise<WalletSessionHandle | null> => {
      if (session) {
        return session.getWalletSession();
      }
      if (walletSessionRef.current) {
        return walletSessionRef.current;
      }
      if (contextSession) {
        return loadRef.current();
      }
      return null;
    };

    const resolveEligibility = async () => {
      try {
        const wallets = await resolveWallets();
        if (cancelled) {
          return;
        }

        if (!wallets) {
          fail(
            'no_session',
            `${label} has no payment session. Pass a "session" prop or render it inside <HyperElements>.`
          );
          return;
        }

        const eligible = await wallets.isWalletEligible(wallet);
        if (cancelled) {
          return;
        }

        if (eligible) {
          setReadiness('ready');
          onReadyRef.current?.();
        } else {
          fail('not_eligible', `${label} is not eligible for this payment.`);
        }
      } catch (e) {
        if (cancelled) {
          return;
        }
        fail('launch_failed', e instanceof Error ? e.message : String(e));
      }
    };

    void resolveEligibility();

    return () => {
      cancelled = true;
    };
  }, [session, contextSession, elementsLoading, wallet, label]);

  return readiness;
}
