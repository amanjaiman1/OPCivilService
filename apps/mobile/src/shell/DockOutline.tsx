/*
 * The dock's outline: a 2px ring lit by a conic gradient that turns once
 * every 5 seconds (`.dock::after` in bottom-nav.module.css). CSS draws it with a
 * conic-gradient masked to a ring; React Native has neither, so Skia
 * strokes the pill's rounded rectangle with a sweep gradient instead.
 *
 * CSS's conic gradient starts at 12 o'clock and Skia's sweep at 3 o'clock,
 * hence the quarter turn. Under reduced motion the light stays still, as on
 * the web. The browser preview has no Skia, so it draws the web's own
 * fallback: a plain 1px border in the track colour.
 */
import { useEffect, useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Canvas, RoundedRect, SweepGradient, vec } from "@shopify/react-native-skia";
import { Easing, cancelAnimation, useDerivedValue, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { MOTION } from "@/lib/design/motion";

// The CSS stops: track 0°–72°, glow 120°, track 151°–226°, glow 271°, peak 300°, track 337°–360°.
const STOPS = [0, 72, 120, 151, 226, 271, 300, 337, 360].map((deg) => deg / 360);

export function DockOutline({
  width,
  height,
  track,
  glow,
  peak,
  still,
}: {
  width: number;
  height: number;
  track: string;
  glow: string;
  peak: string;
  /** Reduced motion: the light doesn't travel. */
  still: boolean;
}) {
  const angle = useSharedValue(0);
  useEffect(() => {
    if (still) {
      cancelAnimation(angle);
      angle.set(0);
      return;
    }
    angle.set(withRepeat(withTiming(360, { duration: MOTION.dock.outlineSweep.duration, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(angle);
  }, [still, angle]);

  const transform = useDerivedValue(() => [{ rotate: ((angle.get() - 90) * Math.PI) / 180 }]);
  const colors = useMemo(() => [track, track, glow, track, track, glow, peak, track, track], [track, glow, peak]);

  if (Platform.OS === "web") {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: height / 2, borderWidth: 1, borderColor: track }]} />;
  }

  const inset = 1; // the stroke's centre line, so the 2px ring sits inside the pill
  return (
    <Canvas pointerEvents="none" style={[StyleSheet.absoluteFill, { width, height }]}>
      <RoundedRect x={inset} y={inset} width={width - inset * 2} height={height - inset * 2} r={(height - inset * 2) / 2} style="stroke" strokeWidth={2}>
        <SweepGradient c={vec(width / 2, height / 2)} colors={colors} positions={STOPS} transform={transform} origin={vec(width / 2, height / 2)} />
      </RoundedRect>
    </Canvas>
  );
}
