/*
 * Daily Capture's Habits tab (src/components/capture/habit-tab.tsx): every
 * habit due on the day, as the Habit Engine sees it. Connected habits fill
 * in from the journal, the Life Dashboard and revision, including unsaved
 * edits in the other tabs, as a preview; habits you check off by hand get
 * a check-in, saved with everything else.
 */
import { memo, useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { Check, Flame, ListChecks, Lock, Plus, Sparkles } from "lucide-react-native";
import type { Habit, ISODate, TimeFormat } from "@/lib/types";
import { useEditedSection } from "@/lib/entry-edit-outline";
import { SOURCE_LABEL, habitSchedule, habitSource, isAutomatic, progressText, type HabitToday, type TodaySummary } from "@/lib/habit-engine";
import { habitIconName } from "@/lib/habit-icons";
import { timeFormatOf } from "@/lib/sleep";
import { useChronicle } from "@/lib/store";
import { formatDate } from "@/lib/utils";
import { Button } from "~/components/Button";
import { EditOutline } from "~/components/EditOutline";
import { EmptyState } from "~/components/EmptyState";
import { Material } from "~/components/Material";
import { Progress } from "~/components/Progress";
import { RadialProgress } from "~/components/RadialProgress";
import { Text } from "~/components/Text";
import { clearGlass } from "~/design/materials";
import { accentText, line, paper, rgb, v } from "~/design/tokens";
import { HABIT_ICON_COMPONENTS } from "~/habits/icons";
import { useShell } from "~/shell/ShellContext";
import { useTheme } from "~/theme/ThemeProvider";
import { AccentLink, Rule } from "./parts";

export function HabitsPanel({
  date,
  list,
  summary,
  saved,
  drafts,
  onToggle,
  hasHabits,
  previewing,
  outlineEnabled,
}: {
  date: ISODate;
  /** The day's habits, evaluated with unsaved edits applied. */
  list: HabitToday[];
  summary: TodaySummary;
  /** The habits as saved, to tell unsaved check-ins apart. */
  saved: Habit[];
  drafts: Record<string, boolean>;
  onToggle: (habitId: string, want: boolean) => void;
  hasHabits: boolean;
  /** Unsaved Day Update or Life edits are part of what's shown. */
  previewing: boolean;
  outlineEnabled: boolean;
}) {
  const t = useTheme();
  const { navigate } = useShell();
  const timeFormat = useChronicle((s) => timeFormatOf({ timeFormat: s.profile.timeFormat }));
  const manual = list.filter((x) => !isAutomatic(x.habit));
  const connected = list.filter((x) => isAutomatic(x.habit));
  const savedById = new Map(saved.map((h) => [h.id, h] as const));
  const edited = useEditedSection(Object.fromEntries(list.map(({ habit }) => [habit.id, [drafts[habit.id]]])), date, outlineEnabled);

  if (!hasHabits) {
    return (
      <EmptyState
        icon={ListChecks}
        title="No habits yet"
        description="Create a habit to check off each day, or connect one to your journal, sleep or revision so it fills in by itself."
        action={<Button size="sm" variant="ghost" label="Create a habit" icon={Plus} onPress={() => navigate("/habits?new=1")} />}
      />
    );
  }

  const rows = (items: HabitToday[]) =>
    items.map((x, i) => {
      const before = savedById.get(x.habit.id);
      const unsaved = x.habit.id in drafts && (before?.log?.[date] === true) !== drafts[x.habit.id];
      return <CaptureHabitRow key={x.habit.id} item={x} date={date} unsaved={unsaved} onToggle={onToggle} timeFormat={timeFormat} first={i === 0} edited={edited === x.habit.id} />;
    });

  return (
    // `divide-y overflow-hidden rounded-3xl border border-line bg-paper/[0.015] shadow-soft`.
    <View style={[styles.shadow, { boxShadow: v(t, "--glass-drop") }]}>
      <View style={[styles.box, { borderColor: line(t), backgroundColor: rgb(t, "--paper", 0.015) }]}>
        <View style={styles.summary}>
          <RadialProgress
            value={summary.percent ?? 0}
            tone={summary.percent === 100 ? "positive" : "accent"}
            accessibilityLabel="Habits done"
            size={64}
            stroke={6}
            label={
              <Text size={13.12} weight={600} leading={1.5} tabular>
                {summary.percent ?? 0}%
              </Text>
            }
          />
          <View style={styles.flex}>
            <Text size={16.32} weight={600} leading={1.5} trackingEm={-0.02}>
              {summary.due ? `${summary.done} of ${summary.due} done` : "Nothing due"}
              <Text size={16.32} weight={400} leading={1.5} trackingEm={-0.02} alpha={0.55}>
                {" "}· {formatDate(date)}
              </Text>
            </Text>
            <Text size={12.48} leading={1.5} alpha={0.6} style={styles.mt2}>
              {summary.due
                ? summary.pending
                  ? `${summary.pending} still open. Connected habits fill in from what you record.`
                  : "Everything due is done."
                : "None of your habits is due on this day. Rest days never break a streak."}
            </Text>
            {previewing ? (
              <View style={[styles.inline, styles.mt4]}>
                <Sparkles size={12} color={accentText(t)} strokeWidth={2} />
                <Text size={11.52} leading={1.5} color={accentText(t)}>
                  Includes unsaved Day Update and Life changes
                </Text>
              </View>
            ) : null}
          </View>
          <AccentLink label="My Habits" onPress={() => navigate("/habits")} style={styles.centreSelf} />
        </View>

        {manual.length > 0 ? (
          <>
            <Rule />
            <View style={styles.section} accessibilityLabel="Check these off">
              <Text size={11.2} weight={600} leading={1.5} trackingEm={0.08} alpha={0.5} style={styles.upper} accessibilityRole="header">
                Check these off
              </Text>
              <View>{rows(manual)}</View>
            </View>
          </>
        ) : null}
        {connected.length > 0 ? (
          <>
            <Rule />
            <View style={styles.section} accessibilityLabel="Filled in from your records">
              <Text size={11.2} weight={600} leading={1.5} trackingEm={0.08} alpha={0.5} style={styles.upper} accessibilityRole="header">
                Filled in from your records
              </Text>
              <View>{rows(connected)}</View>
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

/** `h-11 w-11 rounded-full border-2`: clear glass at rest, the positive wash once ticked. */
function CheckToggle({ checked, name, onPress }: { checked: boolean; name: string; onPress: () => void }) {
  const t = useTheme();
  const positive = rgb(t, "--positive");
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={checked ? `Untick ${name}` : `Mark ${name} done`} onPress={onPress}>
      {({ pressed }) => (
        <Material
          spec={
            checked
              ? { backgroundColor: rgb(t, "--positive", 0.15), borderColor: positive, borderWidth: 2 }
              : { ...clearGlass(t), borderColor: pressed ? rgb(t, "--positive", 0.6) : rgb(t, "--paper", 0.25), borderWidth: 2 }
          }
          radius={22}
          style={styles.toggle}
        >
          <Check size={20} color={checked ? positive : pressed ? rgb(t, "--positive", 0.6) : "transparent"} strokeWidth={2.6} />
        </Material>
      )}
    </Pressable>
  );
}

const CaptureHabitRow = memo(function CaptureHabitRow({
  item,
  date,
  unsaved,
  onToggle,
  timeFormat,
  first,
  edited,
}: {
  item: HabitToday;
  date: ISODate;
  unsaved: boolean;
  onToggle: (habitId: string, want: boolean) => void;
  timeFormat: TimeFormat;
  first: boolean;
  edited: boolean;
}) {
  const t = useTheme();
  const h = item.habit;
  const Icon = HABIT_ICON_COMPONENTS[habitIconName(h)];
  const auto = isAutomatic(h);
  const source = habitSource(h);
  // The same rules as My Habits: a weekly total adds amounts, so there's nothing to tick
  // for one day, and a day settled by a correction is changed from the habit's calendar.
  const checkable = (!auto || h.allowManual) && habitSchedule(h).kind !== "weeklyTotal";
  const checked = h.log?.[date] === true;
  const settled = item.day.via === "override";
  const fromSource = auto && item.day.via === "source" && item.day.done;
  const canToggle = checkable && !settled && (!item.done || checked);
  const positive = rgb(t, "--positive");

  // The tile gives a small bounce when the habit becomes done (`scale: [1, 1.12, 1]`, 0.3s).
  const scale = useSharedValue(1);
  const wasDone = useRef(item.done);
  useEffect(() => {
    if (item.done && !wasDone.current && !t.reducedMotion) scale.set(withSequence(withTiming(1.12, { duration: 150 }), withTiming(1, { duration: 150 })));
    wasDone.current = item.done;
  }, [item.done, scale, t.reducedMotion]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: line(t) }]}>
      <Animated.View style={[styles.tile, { backgroundColor: item.done ? rgb(t, "--positive", 0.15) : rgb(t, "--accent", 0.1) }, bounce]}>
        <Icon size={17.6} color={item.done ? positive : accentText(t)} strokeWidth={2} />
      </Animated.View>
      <View style={styles.flex}>
        <View style={styles.top}>
          <Text size={14.08} weight={600} leading={1.5} numberOfLines={1} style={styles.shrink}>
            {h.name}
          </Text>
          <Text size={11.84} leading={1.5} weight={item.done ? 600 : 400} tabular numberOfLines={1} color={item.done ? positive : paper(t, 0.65)} style={styles.fixed}>
            {progressText(item, timeFormat)}
          </Text>
        </View>
        <Progress value={Math.max(0, Math.min(1, item.progress)) * 100} tone={item.done ? "positive" : "accent"} decorative style={styles.mt6} />
        <View style={styles.meta}>
          <Text size={11.04} leading={1.5} alpha={0.55} numberOfLines={1} style={styles.shrink}>
            {settled
              ? "Corrected on My Habits"
              : fromSource
                ? `Done from ${SOURCE_LABEL[source]}`
                : auto
                  ? `From ${SOURCE_LABEL[source]}${h.allowManual ? " or your check-in" : ""}`
                  : "You check this off"}
          </Text>
          {item.streak > 1 ? (
            <View style={styles.streak}>
              <Flame size={12} color={rgb(t, "--warning")} strokeWidth={2} />
              <Text size={11.04} leading={1.5} color={rgb(t, "--warning")}>
                {item.streak} {item.streakUnit === "week" ? "weeks" : "days"}
              </Text>
            </View>
          ) : null}
          {unsaved ? (
            <Text size={11.04} weight={600} leading={1.5} color={accentText(t)}>
              Unsaved
            </Text>
          ) : null}
        </View>
      </View>
      {canToggle ? (
        <CheckToggle checked={checked} name={h.name} onPress={() => onToggle(h.id, !checked)} />
      ) : (
        <View style={styles.mark} accessibilityLabel={item.done ? "Done" : "Filled in automatically"}>
          {item.done ? <Check size={20} color={positive} strokeWidth={2.6} /> : <Lock size={16} color={rgb(t, "--paper", 0.3)} strokeWidth={2} />}
        </View>
      )}
      {edited ? <EditOutline /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  fixed: { flexShrink: 0 },
  upper: { textTransform: "uppercase" },
  centreSelf: { alignSelf: "center" },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  shadow: { borderRadius: 28 },
  box: { borderWidth: 1, borderRadius: 28, overflow: "hidden" },
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 16, padding: 16 },
  inline: { flexDirection: "row", alignItems: "center", gap: 4 },
  section: { paddingHorizontal: 16, paddingTop: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, minWidth: 0 },
  tile: { width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  top: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, minWidth: 0 },
  meta: { marginTop: 4, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 2, minWidth: 0 },
  streak: { flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 },
  toggle: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  mark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
