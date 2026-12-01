/*
 * The web's Donut (src/components/charts/donut.tsx): a ring of segments in
 * the bloom palette over a faint track, a figure in the middle, and a
 * legend beside it that wraps under it when the panel is narrow (it is on
 * a phone).
 */
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Text } from "~/components/Text";
import { gridline, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export interface DonutSegment {
  label: string;
  value: number;
}

const BLOOM = ["--bloom-1", "--bloom-2", "--bloom-3", "--bloom-4", "--bloom-5", "--bloom-6"];

/** Each segment's dash, offset and share of the whole, as the web lays them out. */
export function donutArcs(segments: DonutSegment[], size: number, thickness: number) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  let offset = 0;
  return segments.map((s, i) => {
    const frac = s.value / total;
    const len = frac * c;
    const arc = { ...s, dasharray: `${len} ${c - len}`, dashoffset: -offset, bloom: BLOOM[i % BLOOM.length], pct: Math.round(frac * 100) };
    offset += len;
    return arc;
  });
}

export function Donut({
  segments,
  size = 160,
  thickness = 18,
  centerLabel,
  centerSub,
}: {
  segments: DonutSegment[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerSub?: string;
}) {
  const t = useTheme();
  const r = (size - thickness) / 2;
  const arcs = useMemo(() => donutArcs(segments, size, thickness), [segments, size, thickness]);
  // `stroke-paper/[0.06]`, which the web draws at the theme's gridline strength.
  const track = gridline(t);

  return (
    <View style={styles.root}>
      <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={thickness} />
          {arcs.map((a, i) => (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={rgb(t, a.bloom)}
              strokeWidth={thickness}
              strokeDasharray={a.dasharray}
              strokeDashoffset={a.dashoffset}
              strokeLinecap="butt"
            />
          ))}
        </Svg>
        {centerLabel || centerSub ? (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            {centerLabel ? (
              <Text size={20} leading={1.4} weight={600} trackingEm={-0.03} tabular style={styles.centred}>
                {centerLabel}
              </Text>
            ) : null}
            {centerSub ? (
              <Text size={11.2} leading={1.25} alpha={0.6} style={styles.centred}>
                {centerSub}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.legend} accessibilityRole="list">
        {arcs.slice(0, 6).map((a, i) => (
          <View key={i} style={styles.item} accessible accessibilityLabel={`${a.label}, ${a.pct}%`}>
            <View style={[styles.dot, { backgroundColor: rgb(t, a.bloom) }]} />
            <Text size={12} leading={1.333} alpha={0.75} numberOfLines={1} style={styles.itemLabel}>
              {a.label}
            </Text>
            <Text size={12} leading={1.333} weight={500} alpha={0.6} tabular>
              {a.pct}%
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 24, rowGap: 16, minWidth: 0 },
  center: { alignItems: "center", justifyContent: "center" },
  centred: { textAlign: "center" },
  legend: { minWidth: 168, flexGrow: 1, flexBasis: 0, gap: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  itemLabel: { flex: 1, minWidth: 0 },
});
