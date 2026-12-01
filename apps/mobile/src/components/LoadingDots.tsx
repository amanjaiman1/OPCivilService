/*
 * The wait between pages (the web's PageLoading, components/ui/loading.tsx,
 * drawn by `.loading-dots` in globals.css): three dots in `paper/55`, each
 * swelling from 25% and three quarters size to full and back once a
 * second, 150ms after the one before. Size, gap and colour are the web's
 * recipe for the theme (DESIGN_TOKENS.recipes.loadingDots).
 *
 * The web shows it from 1024px only: on a phone the bar along the top says
 * a page is coming. It is here for the wide layout. Under reduced motion
 * the dots rest dimmed, where the web's global rule leaves them.
 */
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import { px, rule } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

const EASE = Easing.bezier(0.42, 0, 0.58, 1); // CSS `ease-in-out`
const DELAYS = [0, 150, 300];

function Dot({ size, colour, delay }: { size: number; colour: string; delay: number }) {
  const t = useTheme();
  // 0 is the keyframes' rest (0%, 80%, 100%), 1 their peak (40%).
  const lift: SharedValue<number> = useSharedValue(0);
  useEffect(() => {
    if (t.reducedMotion) {
      lift.set(0);
      return;
    }
    lift.set(
      withDelay(
        delay,
        withRepeat(withSequence(withTiming(1, { duration: 400, easing: EASE }), withTiming(0, { duration: 400, easing: EASE }), withTiming(0, { duration: 200 })), -1),
      ),
    );
    return () => cancelAnimation(lift);
  }, [t.reducedMotion, delay, lift]);
  const style = useAnimatedStyle(() => ({ opacity: 0.25 + 0.75 * lift.get(), transform: [{ scale: 0.75 + 0.25 * lift.get() }] }));
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colour }, style]} />;
}

export function LoadingDots({ label = "Loading page" }: { label?: string }) {
  const t = useTheme();
  const r = t.recipes.loadingDots;
  const size = px(rule(r, ".loading-dots > span", "width"));
  const colour = rule(r, ".loading-dots > span", "background");
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={[styles.row, { gap: px(rule(r, ".loading-dots", "gap")) }]}>
      {DELAYS.map((delay) => (
        <Dot key={delay} size={size} colour={colour} delay={delay} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
});
