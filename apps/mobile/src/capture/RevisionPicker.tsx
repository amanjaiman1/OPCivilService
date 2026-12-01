/*
 * The revision queue inside the day (src/components/journal/revision-picker.tsx):
 * everything due by the day, as rows to tick; a ticked row asks how it went,
 * which decides how the spaced-repetition ladder moves when the day is
 * saved. Free text still records anything not on the queue.
 */
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AlarmClock, Check, Repeat, RotateCcw } from "lucide-react-native";
import { useChronicle } from "@/lib/store";
import type { RevisionSession } from "@/lib/types";
import { bucketRevisions, describeSchedule } from "@/lib/revision";
import { mergeByKey } from "@/lib/journal-draft";
import { Badge } from "~/components/Badge";
import { ListEditor, TickBox } from "~/components/Controls";
import { Text } from "~/components/Text";
import { line, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { dashedBox } from "./parts";

function ConfidencePips({ value }: { value: number }) {
  const t = useTheme();
  return (
    <View style={styles.pips}>
      {Array.from({ length: 5 }).map((_, i) => (
        <View key={i} style={[styles.pip, { backgroundColor: i < value ? rgb(t, "--accent") : rgb(t, "--paper", 0.15) }]} />
      ))}
    </View>
  );
}

export function RevisionPicker({ date, sessions, onChange }: { date: string; sessions: RevisionSession[]; onChange: (next: RevisionSession[]) => void }) {
  const t = useTheme();
  const revisions = useChronicle((s) => s.revisions);
  const subjects = useChronicle((s) => s.subjects);
  const linked = useMemo(() => sessions.filter((s) => s.revisionItemId), [sessions]);
  const free = useMemo(() => sessions.filter((s) => !s.revisionItemId), [sessions]);
  const pickedIds = useMemo(() => new Set(linked.map((s) => s.revisionItemId)), [linked]);

  // Everything due as of this date, plus anything already picked: saving moves an
  // item's next date on, and a reopened day must still show its ticks.
  const offered = useMemo(() => {
    const { overdue, dueToday } = bucketRevisions(revisions, date);
    const due = [...overdue, ...dueToday];
    const extras = revisions.filter((r) => pickedIds.has(r.id) && !due.some((d) => d.id === r.id));
    return [...due, ...extras];
  }, [revisions, date, pickedIds]);

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? id;
  const toggle = (itemId: string, topic: string, subjectId: string) =>
    onChange(pickedIds.has(itemId) ? sessions.filter((s) => s.revisionItemId !== itemId) : [...sessions, { revisionItemId: itemId, topic, subjectId, recalled: true }]);
  const setRecalled = (itemId: string, recalled: boolean) => onChange(sessions.map((s) => (s.revisionItemId === itemId ? { ...s, recalled } : s)));

  return (
    <View style={styles.stack}>
      {offered.length === 0 ? (
        <View style={[dashedBox(t), styles.empty]}>
          <Text size={12.8} leading={1.5} alpha={0.45}>
            Nothing on the revision queue is due for this date. Anything you type below is still recorded on the day.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.head}>
            <Text size={12} leading={1.5} alpha={0.45} style={styles.flex}>
              Tick what you actually revised — saving reschedules it.
            </Text>
            {linked.length > 0 ? <Badge label={`${linked.length} selected`} tone="accent" /> : null}
          </View>
          <View style={styles.list}>
            {offered.map((r) => {
              const picked = pickedIds.has(r.id);
              const session = linked.find((s) => s.revisionItemId === r.id);
              const recalled = session ? session.recalled !== false : true;
              const late = r.nextDue < date;
              const alreadyLogged = r.lastRevised === date;
              const meta = paper(t, 0.45);
              return (
                <View
                  key={r.id}
                  style={[styles.item, picked ? { borderColor: rgb(t, "--accent", 0.4), backgroundColor: rgb(t, "--accent", 0.07) } : { borderColor: line(t), backgroundColor: wash(t, 0.02) }]}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: picked }}
                    accessibilityLabel={`${r.topic}, ${subjectName(r.subjectId)}, ${describeSchedule(r, date)}`}
                    onPress={() => toggle(r.id, r.topic, r.subjectId)}
                    style={styles.itemRow}
                  >
                    <TickBox on={picked} />
                    <View style={styles.flex}>
                      <Text size={14} weight={500} leading={20 / 14} numberOfLines={1}>
                        {r.topic}
                      </Text>
                      <View style={styles.meta}>
                        <Text size={10.88} leading={1.5} color={meta} numberOfLines={1} style={styles.shrink}>
                          {subjectName(r.subjectId)}
                        </Text>
                        <View style={styles.inline}>
                          {late ? <AlarmClock size={12} color={rgb(t, "--danger")} strokeWidth={2} /> : null}
                          <Text size={10.88} leading={1.5} color={late ? rgb(t, "--danger") : meta}>
                            {describeSchedule(r, date)}
                          </Text>
                        </View>
                        <View style={styles.inline}>
                          <Repeat size={12} color={meta} strokeWidth={2} />
                          <Text size={10.88} leading={1.5} color={meta}>
                            R{r.repetitions}
                          </Text>
                        </View>
                        {alreadyLogged ? (
                          <Text size={10.88} leading={1.5} alpha={0.35}>
                            already logged today
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <ConfidencePips value={r.confidence} />
                  </Pressable>

                  {/* How it went decides which way the ladder moves, so it is asked rather than assumed. */}
                  {picked ? (
                    <View style={[styles.recall, { borderTopColor: rgb(t, "--accent", 0.2) }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: recalled }}
                        accessibilityLabel="Recalled"
                        onPress={() => setRecalled(r.id, true)}
                        style={[styles.recallPill, recalled && { backgroundColor: rgb(t, "--positive", 0.15) }]}
                      >
                        <Check size={12} color={recalled ? rgb(t, "--positive") : paper(t, 0.45)} strokeWidth={2} />
                        <Text size={11.2} weight={600} leading={1.5} color={recalled ? rgb(t, "--positive") : paper(t, 0.45)}>
                          Recalled
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: !recalled }}
                        accessibilityLabel="Didn't stick"
                        onPress={() => setRecalled(r.id, false)}
                        style={[styles.recallPill, !recalled && { backgroundColor: rgb(t, "--danger", 0.15) }]}
                      >
                        <RotateCcw size={12} color={!recalled ? rgb(t, "--danger") : paper(t, 0.45)} strokeWidth={2} />
                        <Text size={11.2} weight={600} leading={1.5} color={!recalled ? rgb(t, "--danger") : paper(t, 0.45)}>
                          Didn’t stick
                        </Text>
                      </Pressable>
                      <Text size={10.56} leading={1.5} alpha={0.35} style={styles.recallNote}>
                        {recalled ? "interval steps up" : "back to a 1-day interval"}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </>
      )}

      <View>
        <Text size={12} weight={500} leading={16 / 12} alpha={0.4} style={styles.mb6}>
          Anything else revised
        </Text>
        <ListEditor
          variant="chips"
          items={free.map((r) => r.topic)}
          onChange={(items) => onChange([...linked, ...mergeByKey(items, free, "topic")])}
          placeholder="Topic revised"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  stack: { gap: 12 },
  mb6: { marginBottom: 6 },
  empty: { paddingHorizontal: 16, paddingVertical: 12 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  list: { gap: 6 },
  item: { borderWidth: 1, borderRadius: 16 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  meta: { marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 },
  inline: { flexDirection: "row", alignItems: "center", gap: 4 },
  pips: { flexDirection: "row", gap: 2, flexShrink: 0 },
  pip: { width: 6, height: 6, borderRadius: 3 },
  recall: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  recallPill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  recallNote: { marginLeft: "auto" },
});
