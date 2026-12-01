/*
 * The cold-start ring (src/components/ui/loading.tsx, `BootRing`, and
 * `.boot-ring` in globals.css): a conic gradient masked to a ring, turning
 * once every 1.4 seconds. Cyan into blue into magenta, or white with a
 * fading tail on Dark. It stands still with reduced motion, as the web's
 * does. `Loading` centres it in the page, as the web does while an
 * account's records are read.
 *
 * Skia draws it on phones. The browser preview has no Skia, so there the
 * gradient is laid out as 72 short arcs in SVG, each in the colour the
 * gradient has at its middle.
 */
import { useEffect } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Canvas, Circle, Group, SweepGradient, vec } from "@shopify/react-native-skia";
import { formatColor, parseColor, splitTopLevel } from "@/lib/design/css-values";
import { rule } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

/** `conic-gradient(from 210deg, a, b, …)`: the start angle and the colours. */
export function parseConic(value: string): { from: number; colours: string[] } {
  const inner = value.trim().replace(/^conic-gradient\(\s*/, "").replace(/\s*\)$/, "");
  const parts = splitTopLevel(inner).map((p) => p.trim());
  const m = parts[0]?.match(/^from\s+(-?[\d.]+)deg$/);
  return { from: m ? parseFloat(m[1]) : 0, colours: m ? parts.slice(1) : parts };
}

/** The mask's inner edge: `radial-gradient(farthest-side, transparent 52%, #000 53%)`. */
function innerEdge(mask: string): number {
  const m = mask.match(/transparent\s+([\d.]+)%\s*,\s*#000\s+([\d.]+)%/);
  return m ? (parseFloat(m[1]) + parseFloat(m[2])) / 200 : 0.525;
}

const SPIN_MS = 1400;
const SEGMENTS = 72;

/** The conic gradient's colour at `f` (0 to 1) of the way round, its stops evenly spread as CSS spreads them. */
function colourAt(colours: string[], f: number): string {
  const stops = colours.map((c) => parseColor(c) ?? { r: 0, g: 0, b: 0, a: 1 });
  if (stops.length === 1) return formatColor(stops[0]);
  const x = f * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const k = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  return formatColor({ r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k, a: a.a + (b.a - a.a) * k });
}

/** The ring in SVG, for the browser preview: arcs clockwise from `from` degrees past 12 o'clock. */
function SvgRing({ size, stroke, from, colours }: { size: number; stroke: number; from: number; colours: string[] }) {
  const c = size / 2;
  const r = c - stroke / 2;
  const point = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${c + r * Math.cos(a)} ${c + r * Math.sin(a)}`;
  };
  const step = 360 / SEGMENTS;
  return (
    <Svg width={size} height={size}>
      {Array.from({ length: SEGMENTS }, (_, i) => {
        const start = from + i * step;
        // A hair longer than its share, so no seam shows between arcs.
        return <Path key={i} d={`M ${point(start)} A ${r} ${r} 0 0 1 ${point(start + step + 0.6)}`} stroke={colourAt(colours, (i + 0.5) / SEGMENTS)} strokeWidth={stroke} fill="none" />;
      })}
    </Svg>
  );
}

export function BootRing({ size = 72, label = "Loading the Chronicle" }: { size?: number; label?: string }) {
  const t = useTheme();
  const r = t.recipes.bootRing;
  const { from, colours } = parseConic(rule(r, ".boot-ring", "background"));
  const inner = innerEdge(rule(r, ".boot-ring", "mask"));
  const radius = size / 2;
  const stroke = radius * (1 - inner);
  const turn = useSharedValue(0);

  useEffect(() => {
    if (t.reducedMotion) {
      cancelAnimation(turn);
      turn.set(0);
      return;
    }
    turn.set(withRepeat(withTiming(360, { duration: SPIN_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [t.reducedMotion, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={[{ width: size, height: size }, spin]}>
      {Platform.OS === "web" ? (
        <SvgRing size={size} stroke={stroke} from={from} colours={colours} />
      ) : (
        <Canvas style={StyleSheet.absoluteFill}>
          {/* CSS turns its conic gradient from 12 o'clock; Skia sweeps from 3 o'clock. */}
          <Group transform={[{ rotate: ((from - 90) * Math.PI) / 180 }]} origin={vec(radius, radius)}>
            <Circle cx={radius} cy={radius} r={radius - stroke / 2} style="stroke" strokeWidth={stroke}>
              <SweepGradient c={vec(radius, radius)} colors={colours} />
            </Circle>
          </Group>
        </Canvas>
      )}
    </Animated.View>
  );
}

/** A cold start or an account still loading, centred in the content area (`min-h-[60dvh]`). */
export function Loading() {
  const { height } = useWindowDimensions();
  return (
    <View style={[styles.loading, { minHeight: height * 0.6 }]}>
      <BootRing />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: "center", justifyContent: "center" },
});
