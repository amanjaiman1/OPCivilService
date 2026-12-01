/*
 * The web's progress bar (src/components/ui/progress.tsx, `Progress`): a
 * 6px groove (`bg-paper/10` with a soft inset shadow) and a gradient fill
 * in the tone's two colours, with a glow. The fill eases to its value in
 * 0.9s once the bar is on screen, then light passes along it once. A sliver
 * too small to see still shows as a 6px dot. Reduced motion shows the value
 * at once, with no pass of light.
 */
import { useEffect, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { MOTION } from "@/lib/design/motion";
import { paper, rgb, rule, type Tokens } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export type ProgressTone = "accent" | "positive" | "warning" | "danger" | "neutral";

/** The two ends of each tone's gradient, and its glow (progress.tsx, TONE). */
export function toneColours(t: Tokens, tone: ProgressTone): { from: string; to: string; glow: string } {
  if (tone === "accent") {
    const glowAlpha = parseFloat(t.vars["--accent-glow"] ?? "0.5");
    return { from: rgb(t, "--accent-2"), to: rgb(t, "--accent"), glow: rgb(t, "--accent", Number.isFinite(glowAlpha) ? glowAlpha : 0.5) };
  }
  if (tone === "neutral") return { from: rgb(t, "--paper", 0.25), to: rgb(t, "--paper", 0.5), glow: "transparent" };
  return { from: rgb(t, `--${tone}`, 0.55), to: rgb(t, `--${tone}`), glow: rgb(t, `--${tone}`, 0.35) };
}

const bezier = (e: readonly [number, number, number, number]) => Easing.bezier(e[0], e[1], e[2], e[3]);
const FILL = MOTION.controls.progressFill;
const SHEEN = MOTION.controls.progressSheen;
const MIN_FILL = 6;

export interface ProgressProps {
  /** 0 to 100. */
  value: number;
  tone?: ProgressTone;
  /** What it measures, for screen readers. */
  label?: string;
  /** The value in words, for screen readers: "3 of 8 done". */
  valueText?: string;
  /** Hidden from screen readers: the number is written beside it. */
  decorative?: boolean;
  /** A thin line at a point on the bar, such as where an even pace would be. */
  marker?: { at: number; label: string };
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function Progress({ value, tone = "accent", label, valueText, decorative = false, marker, height = 6, style }: ProgressProps) {
  const t = useTheme();
  const target = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const [width, setWidth] = useState(0);
  const fill = useSharedValue(0);
  const sheen = useSharedValue(-1.1);
  const colours = toneColours(t, tone);

  useEffect(() => {
    if (width <= 0) return;
    const px = target > 0 ? Math.max(MIN_FILL, (target / 100) * width) : 0;
    if (t.reducedMotion) {
      fill.set(px);
      return;
    }
    fill.set(withTiming(px, { duration: FILL.duration, easing: bezier(FILL.ease as readonly [number, number, number, number]) }));
    if (target > 0) {
      sheen.set(-1.1);
      sheen.set(withDelay(SHEEN.delay ?? 0, withTiming(1.1, { duration: SHEEN.duration, easing: bezier(SHEEN.ease as readonly [number, number, number, number]) })));
    }
  }, [target, width, t.reducedMotion, fill, sheen]);

  const fillStyle = useAnimatedStyle(() => ({ width: fill.get() }));
  const sheenStyle = useAnimatedStyle(() => ({ transform: [{ translateX: sheen.get() * fill.get() }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: paper(t, 0.1), boxShadow: rule(t.recipes.progress, ".progress-track", "box-shadow") } as ViewStyle, style]}
      {...(decorative
        ? { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const }
        : {
            // One element to VoiceOver and TalkBack, read with its value.
            accessible: true,
            accessibilityRole: "progressbar" as const,
            accessibilityLabel: label || "Progress",
            accessibilityValue: { min: 0, max: 100, now: Math.round(target), text: valueText },
          })}
    >
      <Animated.View
        style={[
          styles.fill,
          { borderRadius: height / 2, backgroundImage: `linear-gradient(90deg, ${colours.from}, ${colours.to})`, boxShadow: `0 0 10px -2px ${colours.glow}` } as ViewStyle,
          fillStyle,
        ]}
      >
        {!t.reducedMotion && target > 0 ? (
          <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: height / 2 }]}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { backgroundImage: rule(t.recipes.progress, ".progress-sheen::after", "background") } as ViewStyle,
                sheenStyle,
              ]}
            />
          </View>
        ) : null}
      </Animated.View>
      {marker && marker.at > 0 && marker.at < 100 ? (
        <View accessibilityLabel={marker.label} style={[styles.marker, { left: `${marker.at}%`, backgroundColor: paper(t, 0.45) }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: "100%", overflow: "hidden", position: "relative" },
  fill: { height: "100%" },
  clip: { overflow: "hidden" },
  marker: { position: "absolute", top: 0, bottom: 0, width: 1 },
});
