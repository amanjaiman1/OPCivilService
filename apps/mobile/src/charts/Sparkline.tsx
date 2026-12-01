/*
 * The web's Sparkline (src/components/charts/sparkline.tsx): a gentle
 * Catmull–Rom curve through the values with a fading fill under it, in the
 * theme's chart blue or a trend colour. The same path, point for point.
 */
import { useId } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export type SparkTone = "accent" | "up" | "down";

const STROKE: Record<SparkTone, string> = {
  accent: "--bloom-1",
  up: "--vivid-up",
  down: "--vivid-down",
};

/** The line and the area under it, as the web draws them. */
export function sparkPaths(values: number[], width: number, height: number): { line: string; area: string } {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pad = 2;
  const x = (i: number) => pad + (i / (values.length - 1 || 1)) * (width - pad * 2);
  const y = (v: number) => pad + (height - pad * 2) - ((v - min) / (max - min || 1)) * (height - pad * 2);
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  let line = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    line += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const area = `${line} L${x(values.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z`;
  return { line, area };
}

export function Sparkline({
  values,
  width = 120,
  height = 32,
  fill = true,
  tone = "accent",
  label,
}: {
  values: number[];
  width?: number;
  height?: number;
  fill?: boolean;
  tone?: SparkTone;
  /** What the line shows, for screen readers. Without one it's decorative. */
  label?: string;
}) {
  const t = useTheme();
  const gid = `sl${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!values.length) return null;
  const { line, area } = sparkPaths(values, width, height);
  const colour = rgb(t, STROKE[tone]);
  return (
    <View
      style={{ width, height }}
      {...(label
        ? { accessible: true, accessibilityRole: "image" as const, accessibilityLabel: label }
        : { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const })}
    >
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: "visible" }}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={colour} stopOpacity={0.22} />
          <Stop offset="100%" stopColor={colour} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {fill ? <Path d={area} fill={`url(#${gid})`} /> : null}
      <Path d={line} fill="none" stroke={colour} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
    </View>
  );
}
