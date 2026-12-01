/*
 * The web's busy mark: Lucide's Loader2 turning once a second (Tailwind's
 * `animate-spin`, 1s linear, endless). Under reduced motion it keeps
 * turning, as the web's does: it says something is happening.
 */
import { useEffect } from "react";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Loader2 } from "lucide-react-native";

export function Spinner({ size = 16, color }: { size?: number; color: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Loader2 size={size} color={color} strokeWidth={2} />
    </Animated.View>
  );
}
