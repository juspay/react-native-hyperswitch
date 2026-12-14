import NativeWidgetHelperModule from '../codegen/modules/NativeWidgetHelperModule';

/** Mounted widgets by the id the merchant gave them, with the tag native resolves each one by. */
const surfaceTags = new Map<string, number | undefined>();

export function registerWidget(
  widgetId: string,
  surfaceTag: number | undefined
): void {
  surfaceTags.set(widgetId, surfaceTag);
}

export function isWidgetMounted(widgetId: string): boolean {
  return surfaceTags.has(widgetId);
}

export function getWidget(widgetId: string): number | undefined {
  return surfaceTags.get(widgetId);
}

export function unregisterWidget(widgetId: string): void {
  surfaceTags.delete(widgetId);
}

/**
 * @deprecated Pass a `ref` to `<PaymentElement>` instead and call
 *             `elements.confirmPayment(ref)`. The widget-id (string) path
 *             exists only for backward compatibility and will be removed
 *             in the next major release.
 */
export function confirmPayment(widgetId: string): Promise<string> {
  if (!surfaceTags.has(widgetId)) {
    return Promise.resolve(
      JSON.stringify({
        status: 'failed',
        message: `Widget ${widgetId} not found or not mounted`,
        type: undefined,
      })
    );
  }
  const surfaceTag = surfaceTags.get(widgetId);
  if (surfaceTag === undefined) {
    // Mounted, but its native view has not created the widget yet.
    return Promise.resolve(
      JSON.stringify({
        status: 'failed',
        code: 'WIDGET_NOT_READY',
        message: 'Widget not ready',
      })
    );
  }
  return new Promise((resolve) => {
    NativeWidgetHelperModule.confirmPayment(surfaceTag, resolve);
  });
}
