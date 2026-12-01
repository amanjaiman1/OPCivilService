/*
 * One of today's habits (src/components/habits/habit-ui.tsx, `TodayRow`,
 * compact): its icon, its name and how far along it is, a slim bar, where
 * its records come from and its streak. A habit you check off has a round
 * check button; one that fills in by itself points to where its records
 * are kept ("Record"), or shows a quiet tick once it's done.
 */
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { Check, Flame } from "lucide-react-native";
import { MOTION, type Bezier } from "@/lib/design/motion";
import { SOURCE_HREF, SOURCE_LABEL, habitSchedule, habitSource, isAutomatic, progressText, type HabitToday } from "@/lib/habit-engine";
import { timeFormatOf } from "@/lib/sleep";
import { useChronicle } from "@/lib/store";
import { Progress } from "~/components/Progress";
import { Text } from "~/components/Text";
import { useToast } from "~/components/Toast";
import { Material } from "~/components/Material";
import { statusFill } from "~/design/materials";
import { accentText, paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { habitIconName } from "@/lib/habit-icons";
import { HABIT_ICON_COMPONENTS } from "./icons";

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** The tick's length on its 24-unit grid. */
const TICK_LENGTH = 20;
const CHECK = MOTION.feedback.habitCheck;
const control = MOTION.feedback.control;
const curve = (e: Bezier | "linear") => (e === "linear" ? Easing.linear : Easing.bezier(e[0], e[1], e[2], e[3]));

/** The check button: a ring at rest, the glossy positive fill once ticked, the tick drawing itself in. */
function CheckButton({ checked, name, auto, source, onPress }: { checked: boolean; name: string; auto: boolean; source: string; onPress: () => void }) {
  const t = useTheme();
  const drawn = useSharedValue(1);
  const scale = useSharedValue(1);
  useEffect(() => {
    // Ticking draws the tick in; unticking shows it whole, as the web's `pathLength` does.
    if (checked && !t.reducedMotion) {
      drawn.set(0);
      drawn.set(withTiming(1, { duration: CHECK.duration, easing: curve(CHECK.ease) }));
    } else drawn.set(1);
  }, [checked, drawn, t.reducedMotion]);
  const tick = useAnimatedProps(() => ({ strokeDashoffset: TICK_LENGTH * (1 - drawn.get()) }));
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const press = (to: number) => {
    if (!t.reducedMotion) scale.set(withTiming(to, { duration: control.duration, easing: curve(control.ease) }));
  };
  const spec = checked ? { ...statusFill(t, "positive"), borderColor: rgb(t, "--positive"), borderWidth: 1 } : { backgroundColor: "transparent", borderColor: paper(t, 0.25), borderWidth: 1 };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ checked }}
      accessibilityLabel={checked ? `Untick ${name} for today` : `Mark ${name} as done today`}
      accessibilityHint={checked ? "Untick for today" : auto ? `Mark done by hand, for a day ${source} doesn't cover` : "Mark as done today"}
      onPress={onPress}
      onPressIn={() => press(0.9)}
      onPressOut={() => press(1)}
    >
      <Animated.View style={pressStyle}>
        <Material spec={spec} radius={18} style={styles.check}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <AnimatedPath
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke={checked ? rgb(t, "--card") : paper(t, 0.4)}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={TICK_LENGTH}
              animatedProps={tick}
            />
          </Svg>
        </Material>
      </Animated.View>
    </Pressable>
  );
}

export function HabitRow({ item, onOpen, onRecord, first }: { item: HabitToday; onOpen?: () => void; onRecord?: (href: string) => void; first?: boolean }) {
  const t = useTheme();
  const toggle = useChronicle((s) => s.toggleHabit);
  const timeFormat = useChronicle((s) => timeFormatOf({ timeFormat: s.profile.timeFormat }));
  const toast = useToast();
  const h = item.habit;
  const Icon = HABIT_ICON_COMPONENTS[habitIconName(h)];
  const auto = isAutomatic(h);
  const source = habitSource(h);
  // A weekly total adds up amounts, so there's nothing to tick for one day.
  const checkable = (!auto || h.allowManual) && habitSchedule(h).kind !== "weeklyTotal";
  const checked = h.log?.[item.day.date] === true;
  // A day settled by a correction is changed from the habit's calendar.
  const settled = item.day.via === "override";
  const text = progressText(item, timeFormat);
  const positive = rgb(t, "--positive");

  const check = () => {
    toggle(h.id, item.day.date);
    if (!checked) {
      toast({
        title: `${h.name}: done for today`,
        description: item.week ? "Counted towards this week." : item.streak > 0 ? "Your streak carries on." : undefined,
        action: { label: "Undo", onPress: () => toggle(h.id, item.day.date) },
      });
    }
  };

  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: rgb(t, "--line") }]}>
      <View style={[styles.icon, { backgroundColor: item.done ? rgb(t, "--positive", 0.15) : rgb(t, "--accent", 0.1) }]}>
        <Icon size={16} color={item.done ? positive : accentText(t)} strokeWidth={2} />
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <Pressable accessibilityRole="link" onPress={onOpen} style={styles.nameWrap}>
            <Text size={13.76} weight={600} leading={1.5} numberOfLines={1}>
              {h.name}
            </Text>
          </Pressable>
          {/* `shrink-0`: the status stays whole and the name gives way. */}
          <Text size={11.84} leading={1.5} weight={item.done ? 600 : 400} tabular numberOfLines={1} color={item.done ? positive : paper(t, 0.65)} style={styles.status}>
            {text}
          </Text>
        </View>
        <Progress value={Math.max(0, Math.min(1, item.progress)) * 100} tone={item.done ? "positive" : "accent"} decorative style={styles.bar} />
        <View style={styles.meta}>
          <Text size={10.88} leading={1.5} alpha={0.55} numberOfLines={1} style={styles.shrink}>
            {auto ? `From ${SOURCE_LABEL[source]}${h.allowManual ? " or your check-in" : ""}` : "You check this off"}
          </Text>
          {item.streak > 1 ? (
            <View style={styles.streak}>
              <Flame size={12} color={rgb(t, "--warning")} strokeWidth={2} />
              <Text size={10.88} leading={1.5} color={rgb(t, "--warning")}>
                {item.streak} {item.streakUnit === "week" ? "weeks" : "days"}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {checkable && !settled && (!item.done || checked) ? (
        <CheckButton checked={checked} name={h.name} auto={auto} source={SOURCE_LABEL[source]} onPress={check} />
      ) : !item.done && auto && !settled ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Record it in ${SOURCE_LABEL[source]}`}
          accessibilityHint={`It fills in from ${SOURCE_LABEL[source]}. Record it there and this updates by itself.`}
          onPress={() => onRecord?.(SOURCE_HREF[source])}
          style={styles.record}
        >
          {({ pressed }) => (
            <View style={[styles.recordInner, pressed && { backgroundColor: rgb(t, "--accent", 0.1) }]}>
              <Text size={11.52} weight={600} leading={1.5} color={accentText(t)}>
                Record
              </Text>
            </View>
          )}
        </Pressable>
      ) : item.done ? (
        <View style={[styles.doneMark, { backgroundColor: rgb(t, "--positive", 0.15) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Check size={16} color={positive} strokeWidth={2} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, minWidth: 0 },
  // `h-8 w-8 rounded-xl`: the web's rounded-xl is 1rem.
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  body: { flex: 1, minWidth: 0 },
  top: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, minWidth: 0 },
  nameWrap: { flexShrink: 1, minWidth: 0 },
  status: { flexShrink: 0 },
  bar: { marginTop: 6 },
  meta: { marginTop: 4, flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  streak: { flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 },
  check: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  record: { flexShrink: 0 },
  recordInner: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  doneMark: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
