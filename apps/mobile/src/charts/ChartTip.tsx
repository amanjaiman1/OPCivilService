/*
 * The small card a chart shows for one value (the hover cards in
 * charts/bar-chart.tsx and charts/heatmap.tsx): `rounded-lg border
 * border-line bg-card px-2.5 py-1.5 shadow-lift`, a figure and a date. On a
 * phone it appears where the value is tapped, as the web's does on touch.
 */
import { StyleSheet, View, type ViewStyle } from "react-native";
import { Text } from "~/components/Text";
import { line, paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export function ChartTip({ primary, secondary, muted = false, style }: { primary: string; secondary?: string; muted?: boolean; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.tip,
        { backgroundColor: rgb(t, "--card"), borderColor: line(t), boxShadow: t.shadows.lift ?? undefined } as ViewStyle,
        style,
      ]}
    >
      <Text size={12} weight={600} leading={1.333} tabular color={muted ? paper(t, 0.55) : paper(t)} style={styles.center}>
        {primary}
      </Text>
      {secondary ? (
        <Text size={9.6} leading={1.5} alpha={0.5} numberOfLines={1} style={styles.center}>
          {secondary}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tip: { position: "absolute", zIndex: 10, borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  center: { textAlign: "center" },
});
