/*
 * The week's planned work (src/components/journal/weekly-targets.tsx): for
 * each weekly plan covering the day, its items to check off. Checking one
 * records the intent with the state it was in, so saving notices a change
 * made elsewhere meanwhile. Nothing shows when no weekly plan covers the day.
 */
import { useMemo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useChronicle } from "@/lib/store";
import { formatDay, periodLabel, planName, suggestsWeeklyTarget, weeklyTargets, type WeeklyTargetIntent } from "@/lib/roadmap";
import type { JournalEntry, PlanItem, RoadmapPlan } from "@/lib/types";
import { Checkbox } from "~/components/Controls";
import { Fieldset } from "~/components/Fieldset";
import { Text } from "~/components/Text";
import { rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export function WeeklyTargets({
  entry,
  changes,
  onChange,
  frame,
}: {
  entry: JournalEntry;
  changes: WeeklyTargetIntent[];
  onChange: (changes: WeeklyTargetIntent[]) => void;
  /** Wraps it when it shows: Daily Capture's divider and padding. */
  frame?: (children: ReactNode) => ReactNode;
}) {
  const t = useTheme();
  const plans = useChronicle((state) => state.plans);
  const groups = useMemo(() => weeklyTargets(plans, entry.date), [plans, entry.date]);
  const matches = (change: WeeklyTargetIntent, plan: RoadmapPlan, item: PlanItem) => change.planId === plan.id && change.itemId === item.id;
  const unavailable = changes.filter((change) => !groups.some(({ plan, items }) => items.some((item) => matches(change, plan, item))));
  if (!groups.length && !unavailable.length) return null;

  const body = (
    <View accessibilityLabel="Your weekly targets" style={styles.stack}>
      <View>
        {/* An h3 with no spacing of its own: globals.css sets headings at -0.025em. */}
        <Text size={14} weight={600} leading={20 / 14} trackingEm={-0.025} accessibilityRole="header">
          Your weekly targets
        </Text>
        <Text size={12} leading={16 / 12} alpha={0.65} style={styles.mt4}>
          Check off the work you finished on this day.
        </Text>
      </View>
      {groups.map(({ plan, items }) => (
        <Fieldset
          key={plan.id}
          legend={
            <Text size={12} weight={600} leading={16 / 12} alpha={0.75}>
              {planName(plan)} · {periodLabel(plan)}
            </Text>
          }
        >
          <View style={styles.items}>
            {items.map((item) => {
              const change = changes.find((intent) => matches(intent, plan, item));
              const done = item.status === "completed";
              const checked = change?.complete ?? done;
              const changed =
                change &&
                (change.expectedStatus !== item.status ||
                  change.expectedCompletedAt !== item.completedAt ||
                  (change.expectedTitle !== undefined && (change.expectedTitle !== item.title || change.expectedTargetDate !== item.targetDate)));
              const detail = !item.targetDate
                ? "Remaining weekly work"
                : item.targetDate === entry.date
                  ? "Due this day"
                  : item.targetDate < entry.date
                    ? `Overdue · ${formatDay(item.targetDate)}`
                    : `Upcoming · ${formatDay(item.targetDate)}`;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={item.title}
                  onPress={() => {
                    const complete = !checked;
                    const remaining = changes.filter((intent) => !matches(intent, plan, item));
                    onChange(
                      complete === done
                        ? remaining
                        : [
                            ...remaining,
                            {
                              planId: plan.id,
                              itemId: item.id,
                              complete,
                              expectedStatus: item.status,
                              expectedCompletedAt: item.completedAt,
                              expectedTitle: item.title,
                              expectedTargetDate: item.targetDate,
                            },
                          ],
                    );
                  }}
                  style={styles.item}
                >
                  <Checkbox checked={checked} />
                  <View style={styles.flex}>
                    <Text size={14} leading={20 / 14}>
                      {item.title}
                    </Text>
                    <Text size={12} leading={16 / 12} alpha={0.6} style={styles.capitalize}>
                      {item.kind} · {done ? "Completed" : detail}
                      {!done && suggestsWeeklyTarget(item, entry.completedTopics) ? " · Matches a topic you logged" : ""}
                      {changed ? " · Changed elsewhere" : ""}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Fieldset>
      ))}
      {unavailable.length > 0 ? (
        <Text size={12} leading={16 / 12} color={rgb(t, "--warning")} accessibilityLiveRegion="polite">
          Some selected targets changed elsewhere.{" "}
          <Text
            size={12}
            leading={16 / 12}
            color={rgb(t, "--warning")}
            style={styles.underline}
            accessibilityRole="button"
            onPress={() => onChange(changes.filter((change) => !unavailable.includes(change)))}
          >
            Clear unavailable selections
          </Text>
        </Text>
      ) : null}
    </View>
  );
  return <>{frame ? frame(body) : body}</>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: 12 },
  mt4: { marginTop: 4 },
  items: { gap: 4, marginTop: 4 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6 },
  capitalize: { textTransform: "capitalize" },
  underline: { textDecorationLine: "underline" },
});
