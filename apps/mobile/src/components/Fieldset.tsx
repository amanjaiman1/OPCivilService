/*
 * A bordered group with its legend set into the top edge, as a browser
 * draws `<fieldset>` and `<legend>`: the edge stops either side of the
 * legend, which sits across it. The web's weekly targets use one per plan
 * (`rounded-xl border border-line px-3 pb-2`, the legend `px-1`).
 */
import { useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { line } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

/** A rounded rectangle's outline, open along the top between `from` and `to`. */
function openOutline(w: number, h: number, r: number, from: number, to: number): string {
  const e = 0.5; // a 1px stroke centred on the edge
  const R = Math.min(r, w / 2, h / 2) - e;
  return [
    `M ${to} ${e}`,
    `H ${w - e - R}`,
    `A ${R} ${R} 0 0 1 ${w - e} ${e + R}`,
    `V ${h - e - R}`,
    `A ${R} ${R} 0 0 1 ${w - e - R} ${h - e}`,
    `H ${e + R}`,
    `A ${R} ${R} 0 0 1 ${e} ${h - e - R}`,
    `V ${e + R}`,
    `A ${R} ${R} 0 0 1 ${e + R} ${e}`,
    `H ${from}`,
  ].join(" ");
}

export function Fieldset({
  legend,
  children,
  radius = 16,
  paddingX = 12,
  paddingBottom = 8,
  style,
}: {
  /** Drawn by the caller, so it can be any text. */
  legend: ReactNode;
  children: ReactNode;
  radius?: number;
  paddingX?: number;
  paddingBottom?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [legendBox, setLegendBox] = useState({ width: 0, height: 0 });
  const half = legendBox.height / 2;
  const start = 1 + paddingX; // the legend starts at the content edge: the border, then the padding

  return (
    <View style={style} onLayout={(e: LayoutChangeEvent) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {box.width > 0 && legendBox.width > 0 ? (
        <Svg pointerEvents="none" width={box.width} height={box.height - half} style={[styles.edge, { top: half }]}>
          <Path d={openOutline(box.width, box.height - half, radius, start, start + legendBox.width)} stroke={line(t)} strokeWidth={1} fill="none" />
        </Svg>
      ) : null}
      <View style={[styles.legendRow, { paddingLeft: start }]}>
        <View onLayout={(e: LayoutChangeEvent) => setLegendBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={styles.legend}>
          {legend}
        </View>
      </View>
      <View style={{ paddingHorizontal: start, paddingBottom: paddingBottom + 1 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { position: "absolute", left: 0 },
  legendRow: { flexDirection: "row", paddingRight: 13 },
  legend: { flexShrink: 1, paddingHorizontal: 4 },
});
