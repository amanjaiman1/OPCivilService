/*
 * The web's BarChart (src/components/charts/bar-chart.tsx): bars on a
 * flex row, 6px apart, in the accent (the last at full strength, the rest
 * at 62%), a dashed goal line with its label, and the day letters under
 * them. A day with nothing recorded is a dashed stub, never a zero bar.
 * Tapping a bar shows its value, as tapping does on the web on a phone.
 */
import { useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Line } from "react-native-svg";
import { Text } from "~/components/Text";
import { paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { ChartTip } from "./ChartTip";

const BLOOM = ["--bloom-1", "--bloom-2", "--bloom-3", "--bloom-4", "--bloom-5", "--bloom-6"];

export interface BarDatum {
  label: string;
  /** `null` means nothing was recorded: drawn as a gap, never as a zero bar. */
  value: number | null;
  sublabel?: string;
}

function Dashed({ width, colour }: { width: number; colour: string }) {
  return (
    <Svg width={width} height={1} style={styles.dash}>
      <Line x1={0} y1={0.5} x2={width} y2={0.5} stroke={colour} strokeWidth={1} strokeDasharray="3 3" />
    </Svg>
  );
}

export function BarChart({
  data,
  height = 180,
  formatValue = (v) => String(v),
  target,
  multicolor = false,
  missingLabel = "Not recorded",
}: {
  data: BarDatum[];
  height?: number;
  formatValue?: (v: number) => string;
  target?: number;
  multicolor?: boolean;
  missingLabel?: string;
}) {
  const t = useTheme();
  const [active, setActive] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const max = Math.max(...data.map((d) => d.value ?? 0), target ?? 0, 1);
  const line = paper(t, 0.25);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View style={styles.root}>
      <View style={[styles.plot, { height }]} onLayout={onLayout}>
        {target !== undefined ? (
          <View pointerEvents="none" style={[styles.goal, { bottom: `${(target / max) * 100}%` }]}>
            <Dashed width={width} colour={line} />
            <Text size={9.6} leading={1.5} alpha={0.4} style={styles.goalLabel}>
              goal {formatValue(target)}
            </Text>
          </View>
        ) : null}
        {data.map((d, i) => {
          const missing = d.value == null;
          const pct = ((d.value ?? 0) / max) * 100;
          const isLast = i === data.length - 1;
          const colour = rgb(t, multicolor ? BLOOM[i % BLOOM.length] : "--accent");
          const shown = active === i;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${d.sublabel ?? d.label}: ${missing ? missingLabel : formatValue(d.value as number)}`}
              onPress={() => setActive(shown ? null : i)}
              style={styles.slot}
            >
              {missing ? (
                <View style={styles.missing}>
                  <Dashed width={(width - 6 * (data.length - 1)) / data.length} colour={line} />
                </View>
              ) : (
                <View
                  style={[
                    styles.bar,
                    { height: `${Math.max(pct, 1.5)}%`, backgroundColor: colour, opacity: shown || isLast ? 1 : multicolor ? 0.78 : 0.62 },
                  ]}
                />
              )}
              {shown ? (
                // Centred over the bar's column, just above the chart (`-top-1 -translate-y-full`).
                <View pointerEvents="none" style={styles.tipRow}>
                  <ChartTip primary={missing ? missingLabel : formatValue(d.value as number)} secondary={d.sublabel} muted={missing} style={styles.tip} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.labels}>
        {data.map((d, i) => (
          <Text key={i} size={9.6} leading={1.5} alpha={0.35} numberOfLines={1} style={styles.label}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", minWidth: 0 },
  plot: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 6 },
  goal: { position: "absolute", left: 0, right: 0 },
  dash: { position: "absolute", left: 0, top: 0 },
  goalLabel: { position: "absolute", right: 0, top: -16 },
  slot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { width: "100%", borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  missing: { height: 3 },
  tipRow: { position: "absolute", left: -120, right: -120, bottom: "100%", marginBottom: 4, alignItems: "center", zIndex: 10 },
  tip: { position: "relative", paddingHorizontal: 8, paddingVertical: 4 },
  labels: { marginTop: 8, flexDirection: "row", justifyContent: "space-between", gap: 6 },
  label: { flex: 1, textAlign: "center" },
});
