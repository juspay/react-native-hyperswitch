import { codegenNativeComponent } from 'react-native';
import type { CodegenTypes, ViewProps } from 'react-native';

export interface NativeProps extends ViewProps {
  type?: CodegenTypes.WithDefault<CodegenTypes.Int32, 0>;
  buttonStyle?: CodegenTypes.WithDefault<CodegenTypes.Int32, 2>;
  buttonBorderRadius?: CodegenTypes.WithDefault<CodegenTypes.Int32, 4>;
  disabled?: CodegenTypes.WithDefault<boolean, false>;
}

export default codegenNativeComponent<NativeProps>('HyperApplePayButton', {
  excludedPlatforms: ['android'],
});
