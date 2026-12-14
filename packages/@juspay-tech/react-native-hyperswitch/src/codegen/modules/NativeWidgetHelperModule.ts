import type { TurboModule } from 'react-native';
import { NativeModules, TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** `surfaceTag` is the tag the widget reported through its `onSurface` event. */
  confirmPayment(surfaceTag: number, callback: (result: string) => void): void;
}

const NativeWidgetHelperModule =
  TurboModuleRegistry.get<Spec>('NativeWidgetHelperModule') ??
  NativeModules.NativeWidgetHelperModule;

export default NativeWidgetHelperModule as Spec;
