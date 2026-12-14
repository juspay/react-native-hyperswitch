// GENERATED from client-core/src/specs by scripts/sync-core-specs.mjs; do not edit.
import type {CodegenTypes, HostComponent, ViewProps} from 'react-native';
import {codegenNativeComponent} from 'react-native';

export interface NativeProps extends ViewProps {
  allowedPaymentMethods?: string;
  buttonType?: string;
  buttonStyle?: string;
  borderRadius?: CodegenTypes.Float;
}

export default codegenNativeComponent<NativeProps>('HyperswitchGooglePayButton', {
  excludedPlatforms: ['iOS'],
}) as HostComponent<NativeProps>;
