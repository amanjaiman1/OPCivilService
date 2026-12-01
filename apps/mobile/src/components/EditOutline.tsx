/*
 * The outline around the part of a form you just changed
 * (src/components/ui/entry-edit-outline.module.css): a 2px ring in the
 * accent, 16px round, lit by a conic gradient that turns once every 1.3s,
 * for as long as the shared rule (lib/entry-edit-outline.ts) says. It sits
 * 2px inside its section, or 6px outside it for the small ones (`compact`).
 *
 * CSS's conic gradient starts at 12 o'clock and Skia's sweep at 3 o'clock,
 * hence the quarter turn. Under reduced motion the light stays still, as
 * on the web. The browser preview has no Skia, so it draws the web's own
 * fallback: a 1.5px border in the accent at 70%.
 */
import { useEffect, useMemo, useState } from "react";
import { Platform, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Canvas, RoundedRect, SweepGradient, vec } from "@shopify/react-native-skia";
import { Easing, cancelAnimation, useDerivedValue, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

const ORBIT_MS = 1300;
const RADIUS = 16;
// The CSS stops: 0.28 to 19%, 0.58 at 31%, 0.98 at 43%, 0.42 at 57%, 0.28 from 68%.
const STOPS = [0, 0.19, 0.31, 0.43, 0.57, 0.68, 1];
const ALPHAS = [0.28, 0.28, 0.58, 0.98, 0.42, 0.28, 0.28];

export function EditOutline({ compact = false }: { compact?: boolean }) {
  const t = useTheme();
  const inset = compact ? -6 : 2;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const angle = useSharedValue(0);
  const still = t.reducedMotion;
  useEffect(() => {
    if (still) return;
    angle.set(withRepeat(withTiming(360, { duration: ORBIT_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(angle);
  }, [still, angle]);
  const transform = useDerivedValue(() => [{ rotate: ((angle.get() - 90) * Math.PI) / 180 }]);
  const colors = useMemo(() => ALPHAS.map((a) => rgb(t, "--accent", a)), [t]);
  const onLayout = (e: LayoutChangeEvent) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  const { width, height } = size;

  return (
    <View
      pointerEvents="none"
      onLayout={onLayout}
      style={[
        styles.ring,
        { top: inset, left: inset, right: inset, bottom: inset },
        Platform.OS === "web" ? { borderWidth: 1.5, borderColor: rgb(t, "--accent", 0.7) } : null,
      ]}
    >
      {Platform.OS !== "web" && width > 0 && height > 0 ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <RoundedRect x={1} y={1} width={width - 2} height={height - 2} r={RADIUS - 1} style="stroke" strokeWidth={2}>
            <SweepGradient c={vec(width / 2, height / 2)} colors={colors} positions={STOPS} transform={transform} origin={vec(width / 2, height / 2)} />
          </RoundedRect>
        </Canvas>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: "absolute", zIndex: 1, borderRadius: RADIUS },
});
