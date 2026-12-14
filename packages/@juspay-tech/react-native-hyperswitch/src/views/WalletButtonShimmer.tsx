import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';

export type WalletButtonShimmerProps = {
  label: string;
  borderRadius: number;
  dark: boolean;
  style?: ViewStyle;
};

/** What a wallet button shows while its eligibility loads. */
export function WalletButtonShimmer({
  label,
  borderRadius,
  dark,
  style,
}: WalletButtonShimmerProps) {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <Animated.View
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={[
        style,
        dark ? styles.dark : styles.light,
        { borderRadius, opacity },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  light: { backgroundColor: '#E5E5EA' },
  dark: { backgroundColor: '#3A3A3C' },
});
