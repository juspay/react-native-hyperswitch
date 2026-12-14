import { codegenNativeComponent } from 'react-native';
import type { CodegenTypes, ViewProps } from 'react-native';

export interface NativeProps extends ViewProps {
  type?: CodegenTypes.WithDefault<CodegenTypes.Int32, -1>;
  appearance: CodegenTypes.Int32;
  borderRadius?: CodegenTypes.Int32;
}

export default codegenNativeComponent<NativeProps>('HyperGooglePayButton', {
  excludedPlatforms: ['iOS'],
});
