/*
 * A block standing in for content on its way (the web's Skeleton,
 * components/ui/misc.tsx): `animate-pulse rounded-lg bg-paper/[0.06]`, its
 * opacity dipping to 50% and back every 2 seconds on Tailwind's pulse curve.
 * Still under reduced motion, where the web's global rule stops it at once.
 * Screen readers skip it, as they skip the web's empty block; what it stands
 * in for says it's loading.
 */
import { useEffect } from "react";
import { type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

const PULSE = { duration: 1000, easing: Easing.bezier(0.4, 0, 0.6, 1) };

export function Skeleton({
  height,
  width = "100%",
  radius = 12,
  tone = 0.06,
  style,
  testID,
}: {
  height: DimensionValue;
  width?: DimensionValue;
  /** `rounded-lg` (12) unless the web gives the block its own corners. */
  radius?: number;
  /** The wash: `bg-paper/[0.06]`, or the notification settings' `/[0.04]`. */
  tone?: 0.04 | 0.06;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const t = useTheme();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (t.reducedMotion) {
      opacity.set(1);
      return;
    }
    opacity.set(withRepeat(withSequence(withTiming(0.5, PULSE), withTiming(1, PULSE)), -1));
    return () => cancelAnimation(opacity);
  }, [t.reducedMotion, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ height, width, borderRadius: radius, backgroundColor: wash(t, tone) }, pulse, style]}
    />
  );
}
