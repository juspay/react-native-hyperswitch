import { useCallback, useEffect, useRef, useState } from 'react';
import { registerWidget, unregisterWidget } from '../widget/WidgetRegistry';

/** The tag native resolves a widget by, as its native view reports it (`onSurface`). */
export function useWidgetSurface(widgetId: string | undefined) {
  const surfaceTag = useRef<number | undefined>(undefined);
  const [reported, setReported] = useState<number | undefined>(undefined);

  const onSurface = useCallback(
    (event: { nativeEvent: { surfaceTag: number } }) => {
      const tag = event.nativeEvent.surfaceTag;
      surfaceTag.current = tag > 0 ? tag : undefined;
      setReported(surfaceTag.current);
    },
    []
  );

  useEffect(() => {
    if (widgetId === undefined) return undefined;
    registerWidget(widgetId, reported);
    return () => unregisterWidget(widgetId);
  }, [widgetId, reported]);

  return { surfaceTag, onSurface };
}
