/*
 * The web's progress ring (src/components/ui/progress.tsx, `RadialProgress`):
 * a gradient arc with a soft glow and a bead at its end, over a track of
 * fine ticks and a slightly raised centre, filling from empty in 1.1s when it
 * appears. "42%" reads as a large 42 and a small %, sized to the ring. One
 * progress bar to screen readers. With reduced motion it simply shows the
 * value.
 */
import { useEffect, useId, type ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, FeGaussianBlur, Filter, LinearGradient, Stop } from "react-native-svg";
import { splitShadows } from "./Material";
import { paper, rgb, rule } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Text } from "./Text";
import { toneColours, type ProgressTone } from "./Progress";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const FILL_MS = 1100;
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** "42%" as a large 42 and a small %; anything else as given. */
function RingLabel({ label, size }: { label: ReactNode; size: number }) {
  if (typeof label === "string" || typeof label === "number") {
    const m = /^(-?\d+(?:\.\d+)?)(%?)$/.exec(String(label).trim());
    if (m) {
      const fontSize = Math.max(11, Math.round(size * 0.27));
      return (
        <View style={styles.labelRow}>
          <Text size={fontSize} weight={600} leading={1} trackingEm={-0.04} tabular>
            {m[1]}
          </Text>
          {m[2] ? (
            <Text size={Math.max(8, Math.round(fontSize * 0.45))} weight={600} leading={1} trackingEm={0} alpha={0.55} style={{ marginLeft: fontSize * 0.06, marginTop: fontSize * 0.12 }}>
              %
            </Text>
          ) : null}
        </View>
      );
    }
  }
  return <>{label}</>;
}

export function RadialProgress({
  value,
  size = 64,
  stroke = 6,
  label,
  sublabel,
  tone = "accent",
  ticks,
  accessibilityLabel,
  style,
}: {
  /** 0 to 100. */
  value: number;
  size?: number;
  stroke?: number;
  label?: ReactNode;
  sublabel?: string;
  tone?: ProgressTone;
  /** The track's fine ticks. On by default for rings 56px and up. */
  ticks?: boolean;
  accessibilityLabel?: string;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const v = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const colours = toneColours(t, tone);
  const glowOpacity = tone === "accent" ? parseFloat(t.vars["--accent-glow"] ?? "0.5") : tone === "neutral" ? 0 : 0.35;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const center = size / 2;
  const showTicks = ticks ?? size >= 56;
  const tickCount = size >= 84 ? 60 : 40;
  const inset = Math.round(stroke * 1.45);
  const disc = t.recipes.progress;
  const { outer, inset: insetShadow } = splitShadows(rule(disc, ".progress-disc", "box-shadow"));

  const shown = useSharedValue(t.reducedMotion ? v : 0);
  useEffect(() => {
    shown.set(t.reducedMotion ? v : withTiming(v, { duration: FILL_MS, easing: EASE }));
  }, [v, t.reducedMotion, shown]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - shown.get() / 100), opacity: shown.get() > 0 ? 1 : 0 }));
  const glow = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - shown.get() / 100), opacity: shown.get() > 0 ? glowOpacity : 0 }));
  const bead = useAnimatedProps(() => {
    const a = (shown.get() / 100) * 2 * Math.PI;
    return { cx: center + r * Math.cos(a), cy: center + r * Math.sin(a), opacity: shown.get() > 0 && shown.get() < 100 ? 1 : 0 };
  });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel || sublabel || "Progress"}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}
      style={[{ width: size, height: size }, styles.center, style]}
    >
      {/* The raised centre the number sits on. */}
      <View
        style={[
          styles.disc,
          { top: inset, left: inset, right: inset, bottom: inset, backgroundImage: rule(disc, ".progress-disc", "background") } as ViewStyle,
          outer ? ({ boxShadow: [outer, insetShadow].filter(Boolean).join(", ") } as ViewStyle) : insetShadow ? ({ boxShadow: insetShadow } as ViewStyle) : null,
        ]}
      />
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={[StyleSheet.absoluteFill, { transform: [{ rotate: "-90deg" }], overflow: "visible" }]}>
        <Defs>
          <LinearGradient id={`pg${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={colours.from} />
            <Stop offset="100%" stopColor={colours.to} />
          </LinearGradient>
          <Filter id={`pf${uid}`} x="-60%" y="-60%" width="220%" height="220%">
            <FeGaussianBlur stdDeviation={Math.max(1.5, stroke * 0.75)} />
          </Filter>
        </Defs>
        <Circle cx={center} cy={center} r={r} fill="none" strokeWidth={stroke} stroke={paper(t, 0.1)} />
        {showTicks ? (
          <Circle cx={center} cy={center} r={r} fill="none" strokeWidth={Math.max(1, stroke * 0.24)} strokeLinecap="round" strokeDasharray={`0.01 ${c / tickCount - 0.01}`} stroke={paper(t, 0.25)} />
        ) : null}
        <AnimatedCircle cx={center} cy={center} r={r} fill="none" stroke={`url(#pg${uid})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} filter={`url(#pf${uid})`} animatedProps={glow} />
        <AnimatedCircle cx={center} cy={center} r={r} fill="none" stroke={`url(#pg${uid})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} animatedProps={arc} />
        <AnimatedCircle r={Math.max(1.2, stroke * 0.36)} fill={rgb(t, "--card")} animatedProps={bead} />
      </Svg>
      {label != null || sublabel ? (
        <View style={styles.center}>
          {label != null ? <RingLabel label={label} size={size} /> : null}
          {sublabel ? (
            <Text size={Math.max(9, Math.round(size * 0.12))} leading={1} alpha={0.5} style={styles.sublabel}>
              {sublabel}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  disc: { position: "absolute", borderRadius: 999 },
  labelRow: { flexDirection: "row", alignItems: "flex-start" },
  sublabel: { marginTop: 4 },
});
