/*
 * The web's segmented control (src/components/ui/misc.tsx, `Segmented`):
 * options in a shallow glass groove (`.lg-track`), with the chosen one under
 * a pill of tinted glass that glides to it in 300ms. Until the options are
 * measured, the chosen one carries the colour itself, as on the web. Each
 * option is a toggle button, so a screen reader hears which one is on.
 */
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { MOTION } from "@/lib/design/motion";
import { segmentedTrack, tintedGlass } from "~/design/materials";
import { paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Text } from "./Text";

const GLIDE = MOTION.controls.segmentedGlide;
const glideEasing = Easing.bezier(...(GLIDE.ease as [number, number, number, number]));

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export interface SegmentedProps<T extends string> {
  /** The group's name, for screen readers. */
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  /** Tighter options, as the web's `compact` below 640px. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

interface Box { x: number; width: number }

export function Segmented<T extends string>({ label, value, options, onChange, compact = false, style }: SegmentedProps<T>) {
  const t = useTheme();
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const left = useSharedValue(0);
  const width = useSharedValue(0);
  const chosen = boxes[value];

  const track = segmentedTrack(t);
  // Layout x counts from the track's outer edge; the pill is placed from
  // inside its border, as CSS places absolute children.
  const edge = track.borderWidth ?? 0;

  useEffect(() => {
    if (!chosen) return;
    const x = chosen.x - edge;
    const first = width.get() === 0;
    if (first || t.reducedMotion) {
      left.set(x);
      width.set(chosen.width);
      return;
    }
    left.set(withTiming(x, { duration: GLIDE.duration, easing: glideEasing }));
    width.set(withTiming(chosen.width, { duration: GLIDE.duration, easing: glideEasing }));
  }, [chosen, edge, t.reducedMotion, left, width]);

  const pillStyle = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: left.get() }] }));
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width: w } = e.nativeEvent.layout;
    setBoxes((prev) => (prev[key]?.x === x && prev[key]?.width === w ? prev : { ...prev, [key]: { x, width: w } }));
  };
  const measured = Boolean(chosen);
  const pill = tintedGlass(t);

  return (
    <Material spec={track} radius={999} style={[styles.track, style]} accessibilityLabel={label}>
      {measured ? (
        <Animated.View pointerEvents="none" style={[styles.pill, pillStyle]}>
          <Material spec={pill} radius={999} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onLayout={measure(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="togglebutton"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            accessibilityHint={o.hint}
            style={({ pressed }) => [
              styles.option,
              { paddingHorizontal: compact ? 10 : 14 },
              !on && pressed ? { backgroundColor: t.vars["--nav-hover"] } : null,
            ]}
          >
            {on && !measured ? <Material spec={pill} radius={999} style={StyleSheet.absoluteFill} /> : null}
            <Text variant="chip" color={on ? rgb(t, "--accent-fg") : paper(t, 0.6)}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </Material>
  );
}

const styles = StyleSheet.create({
  // `rounded-full border p-1 gap-0.5`, as the web's track.
  track: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", padding: 4, gap: 2 },
  // `top-1 bottom-1`: the pill sits inside the track's padding.
  pill: { position: "absolute", top: 4, bottom: 4, left: 0 },
  // `py-1.5 rounded-full`.
  option: { paddingVertical: 6, borderRadius: 999, justifyContent: "center" },
});
