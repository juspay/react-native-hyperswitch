import { useCallback, useEffect, useState } from 'react';
import NativeHyperswitchModule from '../codegen/modules/NativeHyperswitchModule';
import { parseNativeResponse } from '../native/NativeResponseMapper';

/** The native session tag for `sdkAuthorization`; undefined until native answers. */
export function useSessionTag(sdkAuthorization: string | null | undefined): {
  tag: number | undefined;
  refresh: () => void;
} {
  const [tag, setTag] = useState<number | undefined>(undefined);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (!sdkAuthorization) {
      setTag(undefined);
      return undefined;
    }
    let current = true;
    NativeHyperswitchModule.getSessionTag(sdkAuthorization).then(
      (raw) => {
        if (!current) return;
        const answered = (parseNativeResponse(raw) as { sessionTag?: unknown })
          .sessionTag;
        setTag(
          typeof answered === 'number' && answered > 0 ? answered : undefined
        );
      },
      () => {
        if (current) setTag(undefined);
      }
    );
    return () => {
      current = false;
    };
  }, [sdkAuthorization, request]);

  const refresh = useCallback(() => setRequest((count) => count + 1), []);

  return { tag, refresh };
}
