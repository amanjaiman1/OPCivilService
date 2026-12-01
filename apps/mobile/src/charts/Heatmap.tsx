/*
 * The web's Heatmap (src/components/charts/heatmap.tsx): a square per day
 * in week columns, Sunday on top, in five steps of the accent, with month
 * names over the columns and a key below. Squares are sized so about three
 * months fit across (between 11 and 20px), the grid scrolls sideways for
 * the rest and opens on the latest weeks. Weekday names show from 640px.
 * Tapping a square shows its hours, as tapping does on the web on a phone;
 * scrolling hides it.
 */
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import type { HeatCell } from "@/lib/selectors";
import { formatDate, formatHours, fromISODate } from "@/lib/utils";
import { Text } from "~/components/Text";
import { rgb, wash, type Tokens } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { ChartTip } from "./ChartTip";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""];
/** Height reserved above the grid for the month labels. */
const MONTH_ROW_H = 16;
/** Below this a square stops reading as a square, so the grid scrolls instead. */
const MIN_CELL = 11;

/** `bg-paper/[0.05]`, then `bg-accent/25`, `/45`, `/65` and `/90`. */
function levelColour(t: Tokens, level: HeatCell["level"]): string {
  return level === 0 ? wash(t, 0.05) : rgb(t, "--accent", [0, 0.25, 0.45, 0.65, 0.9][level]);
}

/** Week columns from Sunday, and the month names over them (each name once, at its latest month). */
export function heatmapWeeks(cells: HeatCell[]): { weeks: (HeatCell | null)[][]; monthLabels: { col: number; label: string }[] } {
  if (!cells.length) return { weeks: [], monthLabels: [] };
  const padded: (HeatCell | null)[] = [];
  const firstDow = fromISODate(cells[0].date).getDay();
  for (let i = 0; i < firstDow; i++) padded.push(null);
  padded.push(...cells);
  const weeks: (HeatCell | null)[][] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));
  const marks: { col: number; label: string }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, col) => {
    const first = week.find((c) => c);
    if (!first) return;
    const m = fromISODate(first.date).getMonth();
    if (m !== lastMonth) {
      marks.push({ col, label: MONTHS[m] });
      lastMonth = m;
    }
  });
  return { weeks, monthLabels: marks.filter((mk, i) => !marks.some((other, j) => j > i && other.label === mk.label)) };
}

/** The square size for a scroller this wide. */
export function heatmapCell(viewport: number, cellSize = 20, gap = 3, visibleWeeks = 13): number {
  return viewport > 0 ? Math.max(MIN_CELL, Math.min(cellSize, Math.floor(viewport / visibleWeeks) - gap)) : cellSize;
}

export function Heatmap({
  cells,
  cellSize = 20,
  gap = 3,
  visibleWeeks = 13,
  formatTooltip,
  legendLow = "Less",
  legendHigh = "More",
  legendLevels = [0, 1, 2, 3, 4],
  label = "Activity by day",
}: {
  cells: HeatCell[];
  cellSize?: number;
  gap?: number;
  visibleWeeks?: number;
  formatTooltip?: (cell: HeatCell) => { primary: string; secondary: string };
  legendLow?: string;
  legendHigh?: string;
  legendLevels?: HeatCell["level"][];
  label?: string;
}) {
  const t = useTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollX = useRef(0);
  const [viewport, setViewport] = useState(0);
  const [tip, setTip] = useState<{ cell: HeatCell; x: number; y: number } | null>(null);
  const showWeekdays = t.layout !== "phone";

  const cell = heatmapCell(viewport, cellSize, gap, visibleWeeks);
  const colWidth = cell + gap;
  const { weeks, monthLabels } = useMemo(() => heatmapWeeks(cells), [cells]);
  const contentWidth = weeks.length * colWidth - gap;
  const labelsWidth = useRef(0);

  const onScrollerLayout = (e: LayoutChangeEvent) => setViewport(e.nativeEvent.layout.width);
  const onPress = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const col = Math.floor(locationX / colWidth);
    const row = Math.floor(locationY / colWidth);
    const c = weeks[col]?.[row];
    if (!c || locationX - col * colWidth > cell || locationY - row * colWidth > cell) {
      setTip(null);
      return;
    }
    if (tip?.cell.date === c.date) {
      setTip(null);
      return;
    }
    setTip({ cell: c, x: labelsWidth.current + col * colWidth + cell / 2 - scrollX.current, y: MONTH_ROW_H + row * colWidth - 8 });
  };

  const text = tip
    ? formatTooltip
      ? formatTooltip(tip.cell)
      : { primary: tip.cell.hours > 0 ? formatHours(tip.cell.hours) : "Rest day", secondary: formatDate(tip.cell.date) }
    : null;

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {showWeekdays ? (
          <View
            onLayout={(e) => (labelsWidth.current = e.nativeEvent.layout.width + 6)}
            style={[styles.weekdays, { gap, marginTop: MONTH_ROW_H }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {WEEKDAY_LABELS.map((d, i) => (
              <View key={i} style={[styles.weekday, { height: cell }]}>
                <Text size={8.8} leading={1} alpha={0.3}>
                  {d}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          onLayout={onScrollerLayout}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
          onScroll={(e) => {
            scrollX.current = e.nativeEvent.contentOffset.x;
            if (tip) setTip(null);
          }}
          scrollEventThrottle={32}
          accessibilityLabel={`${label}, scrolls sideways`}
          style={styles.scroller}
        >
          <View style={{ width: contentWidth }}>
            <View style={{ height: MONTH_ROW_H }}>
              {monthLabels.map((m) => (
                <Text key={`${m.col}-${m.label}`} size={9.6} leading={1.5} alpha={0.35} numberOfLines={1} style={[styles.month, { left: m.col * colWidth }]}>
                  {m.label}
                </Text>
              ))}
            </View>
            <Pressable onPress={onPress} accessible={false} style={[styles.grid, { gap }]}>
              {weeks.map((week, ci) => (
                // Not touch targets, so a tap's position is measured on the grid itself.
                <View key={ci} pointerEvents="none" style={{ gap }}>
                  {week.map((c, ri) => (
                    <View
                      key={c ? c.date : `empty-${ci}-${ri}`}
                      style={[{ width: cell, height: cell, borderRadius: 2 }, c ? { backgroundColor: levelColour(t, c.level) } : null]}
                    />
                  ))}
                </View>
              ))}
            </Pressable>
          </View>
        </ScrollView>
      </View>

      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text size={9.6} leading={1.5} alpha={0.4}>
          {legendLow}
        </Text>
        {legendLevels.map((i) => (
          <View key={i} style={[styles.key, { backgroundColor: levelColour(t, i) }]} />
        ))}
        <Text size={9.6} leading={1.5} alpha={0.4}>
          {legendHigh}
        </Text>
        <Text size={9.6} leading={1.5} alpha={0.3} style={styles.scrollHint}>
          scroll back for earlier months
        </Text>
      </View>

      {tip && text ? (
        <View pointerEvents="none" style={[styles.tipColumn, { left: tip.x - 120, height: tip.y }]}>
          <ChartTip primary={text.primary} secondary={text.secondary} style={styles.tip} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%" },
  row: { flexDirection: "row" },
  weekdays: { marginRight: 6, flexShrink: 0 },
  weekday: { justifyContent: "center" },
  scroller: { flex: 1, minWidth: 0, borderRadius: 6 },
  month: { position: "absolute", top: 0 },
  grid: { flexDirection: "row" },
  legend: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 6 },
  key: { width: 10, height: 10, borderRadius: 3 },
  scrollHint: { marginLeft: "auto" },
  tipColumn: { position: "absolute", top: 0, width: 240, alignItems: "center", justifyContent: "flex-end", zIndex: 10 },
  tip: { position: "relative" },
});
