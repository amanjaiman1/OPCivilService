/*
 * Daily Capture's Goals tab (src/components/capture/goals-tab.tsx): the
 * account's own goals as cards, each opening onto the update its kind of
 * goal takes (a new total, milestones, a status, a note), and whether the
 * day's journal entry worked on it. Updates are drafts until Save All
 * Changes writes them to the goal (lib/daily-capture.ts). Nothing has to
 * be updated every day.
 */
import { Fragment, memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronUp, Flag, Link2, Minus, Plus, RotateCcw, Target, TriangleAlert } from "lucide-react-native";
import type { Goal, GoalStatus, ISODate } from "@/lib/types";
import { useEditedSection } from "@/lib/entry-edit-outline";
import { byPriority, computeGoalProgress, goalCategory, healthLabel, milestoneCounts, type GoalData, type GoalHealth, type GoalProgress } from "@/lib/goals";
import { goalChanges, goalUpdatedOn, hasGoalChanges, parseAmount, readingOn, type GoalDraft } from "@/lib/daily-capture";
import { useChronicle } from "@/lib/store";
import { formatDate, round } from "@/lib/utils";
import { Button } from "~/components/Button";
import { Checkbox } from "~/components/Controls";
import { EditOutline } from "~/components/EditOutline";
import { EmptyState } from "~/components/EmptyState";
import { SelectField, TextField } from "~/components/Field";
import { Material } from "~/components/Material";
import { Progress, type ProgressTone } from "~/components/Progress";
import { Text } from "~/components/Text";
import { clearGlass } from "~/design/materials";
import { accentText, line, paper, rgb, v, wash, type Tokens } from "~/design/tokens";
import { useClock } from "~/lib/clock";
import { useShell } from "~/shell/ShellContext";
import { useTheme } from "~/theme/ThemeProvider";
import { AccentLink, Rule } from "./parts";

const STATUSES: GoalStatus[] = ["Active", "Paused", "Completed", "Missed"];
const EASE = Easing.bezier(0.22, 1, 0.36, 1);
/** The update panel opens and closes in 0.22s: the card's height eases while the panel fades. */
const reflow = LinearTransition.duration(220).easing(EASE);

const TONE: Record<GoalHealth, ProgressTone> = {
  achieved: "positive",
  onTrack: "accent",
  atRisk: "warning",
  behind: "danger",
  missed: "danger",
  paused: "neutral",
  unmeasurable: "neutral",
  open: "accent",
};

/** `bg-<tone>/10 text-<tone>`, and the neutral `bg-paper/[0.06] text-paper/60`. */
function pill(t: Tokens, tone: ProgressTone): { bg: string; fg: string } {
  if (tone === "neutral") return { bg: wash(t, 0.06), fg: paper(t, 0.6) };
  if (tone === "accent") return { bg: rgb(t, "--accent", 0.1), fg: accentText(t) };
  return { bg: rgb(t, `--${tone}`, 0.1), fg: rgb(t, `--${tone}`) };
}

function useGoalData(): GoalData {
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const reflections = useChronicle((s) => s.reflections);
  const mistakes = useChronicle((s) => s.mistakes);
  const lifeLog = useChronicle((s) => s.lifeLog);
  return useMemo(
    () => ({ journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog }),
    [journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog],
  );
}

export function GoalsPanel({
  date,
  drafts,
  onDraft,
  links,
  onLinks,
  canLink,
  errors,
  outlineEnabled,
}: {
  date: ISODate;
  drafts: Record<string, GoalDraft>;
  onDraft: (goalId: string, next: GoalDraft | null) => void;
  /** Goals the day's journal entry should be linked to. */
  links: string[];
  onLinks: (ids: string[]) => void;
  /** A journal entry exists for the day, or is being written. */
  canLink: boolean;
  /** Messages from the last save, by goal id. */
  errors: Record<string, string>;
  outlineEnabled: boolean;
}) {
  const t = useTheme();
  const goals = useChronicle((s) => s.goals);
  const data = useGoalData();
  const { today } = useClock();
  const { navigate } = useShell();

  const shown = useMemo(() => {
    const keep = (g: Goal) => g.status === "Active" || g.id in drafts || links.includes(g.id) || goalUpdatedOn(g, date);
    return goals
      .filter(keep)
      .map((g) => computeGoalProgress(g, data, today))
      .sort((a, b) => Number(b.goal.status === "Active") - Number(a.goal.status === "Active") || byPriority(a, b));
  }, [goals, drafts, links, date, data, today]);
  const edited = useEditedSection(Object.fromEntries(shown.map(({ goal }) => [goal.id, [drafts[goal.id], links.includes(goal.id)]])), date, outlineEnabled);

  const activeCount = goals.filter((g) => g.status === "Active").length;
  const updated = goals.filter((g) => goalUpdatedOn(g, date)).length;
  // The goal form belongs to the Goals page, which comes with the page-by-page work (05D).
  const newGoal = () => {};

  return (
    <View style={styles.stack}>
      <View style={styles.head}>
        <View style={styles.shrink}>
          <Text size={16.32} weight={600} leading={1.5} trackingEm={-0.02} accessibilityRole="header">
            Goals you’re working on
          </Text>
          <Text size={12.8} leading={1.5} alpha={0.6} style={styles.mt2}>
            {activeCount
              ? `${activeCount} active${updated ? ` · ${updated} updated on ${formatDate(date)}` : ""}. Update the ones you worked on; the rest can wait.`
              : "Goals you create show up here, ready to update each day."}
          </Text>
        </View>
        <View style={styles.headActions}>
          <AccentLink label="Manage goals" onPress={() => navigate("/goals")} />
          <Button size="sm" variant="ghost" label="New goal" icon={Plus} onPress={newGoal} />
        </View>
      </View>

      {shown.length === 0 ? (
        <EmptyState
          icon={Target}
          title={goals.length ? "No active goals" : "No goals yet"}
          description={
            goals.length
              ? "Your goals are paused or finished. Start a new one, or reopen one on the Short Term Goals page."
              : "Set a goal for study hours, topics, mocks or anything you track by hand, then record progress here each day."
          }
          action={<Button size="sm" label="Create a goal" icon={Plus} onPress={newGoal} />}
        />
      ) : (
        // `divide-y overflow-hidden rounded-3xl border border-line bg-paper/[0.015] shadow-soft`; the drop on the outer view, the clip inside.
        <View style={[styles.listShadow, { boxShadow: v(t, "--glass-drop") }]}>
          <View accessibilityLabel="Goals" style={[styles.list, { borderColor: line(t), backgroundColor: rgb(t, "--paper", 0.015) }]}>
            {shown.map((p, i) => (
              <Fragment key={p.goal.id}>
                {i > 0 ? <Rule /> : null}
                <GoalCaptureCard
                  p={p}
                  date={date}
                  draft={drafts[p.goal.id]}
                  onDraft={onDraft}
                  linked={links.includes(p.goal.id)}
                  onLink={(on) => onLinks(on ? [...links, p.goal.id] : links.filter((x) => x !== p.goal.id))}
                  canLink={canLink}
                  error={errors[p.goal.id]}
                  edited={edited === p.goal.id}
                />
              </Fragment>
            ))}
          </View>
        </View>
      )}
      {errors.__links ? (
        <View accessibilityRole="alert" style={[styles.warning, { borderColor: rgb(t, "--warning", 0.35), backgroundColor: rgb(t, "--warning", 0.1) }]}>
          <TriangleAlert size={14} color={rgb(t, "--warning")} strokeWidth={2} style={styles.mt2} />
          <Text size={12} leading={16 / 12} alpha={0.8} style={styles.flex}>
            {errors.__links}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** `grid h-10 w-10 place-items-center rounded-xl border border-line`: clear glass with its edge. */
function StepButton({ label, icon: Icon, onPress }: { label: string; icon: typeof Plus; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {({ pressed }) => (
        <Material spec={clearGlass(t, { bordered: true, lit: pressed })} radius={16} style={styles.step}>
          <Icon size={16} color={pressed ? rgb(t, "--paper") : paper(t, 0.7)} strokeWidth={2} />
        </Material>
      )}
    </Pressable>
  );
}

const GoalCaptureCard = memo(function GoalCaptureCard({
  p,
  date,
  draft,
  onDraft,
  linked,
  onLink,
  canLink,
  error,
  edited,
}: {
  p: GoalProgress;
  date: ISODate;
  draft?: GoalDraft;
  onDraft: (goalId: string, next: GoalDraft | null) => void;
  linked: boolean;
  onLink: (on: boolean) => void;
  canLink: boolean;
  error?: string;
  edited: boolean;
}) {
  const t = useTheme();
  const { navigate } = useShell();
  const g = p.goal;
  const [open, setOpen] = useState(Boolean(draft));
  const unit = g.unit || p.metric.unit;
  const tone = TONE[p.health];
  const colours = pill(t, tone);
  const changes = goalChanges(g, draft, date);
  const pending = hasGoalChanges(changes) || linked !== (g.journalDates ?? []).includes(date);
  const reading = readingOn(g, date);
  const milestones = g.milestones ?? [];
  const steps = milestoneCounts(g);
  const isMilestones = p.metric.id === "milestones";
  const set = (patch: Partial<GoalDraft>) => onDraft(g.id, { ...draft, ...patch });
  const value = draft?.value ?? String(reading.value);
  const typed = parseAmount(value);
  const status = draft?.status ?? g.status;
  const linkable = canLink || linked;
  const figure = isMilestones
    ? `${steps.done} of ${steps.total} milestones`
    : p.current != null
      ? `${round(p.current, 1)}${p.target != null ? ` / ${round(p.target, 1)}` : ""} ${unit}`.trim()
      : "Not measured yet";
  const Icon = isMilestones ? Flag : Target;

  return (
    <Animated.View layout={reflow} style={[styles.card, pending && { backgroundColor: rgb(t, "--accent", 0.05) }, error ? { backgroundColor: rgb(t, "--danger", 0.06) } : null]}>
      <View style={styles.cardHead}>
        <View style={[styles.tile, { backgroundColor: colours.bg }]}>
          <Icon size={16.8} color={colours.fg} strokeWidth={2} />
        </View>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            {/* An h3 with no spacing of its own: globals.css sets headings at -0.025em. */}
            <Text size={14.72} weight={600} leading={1.375} trackingEm={-0.025} accessibilityRole="header" style={styles.flex}>
              {g.title}
            </Text>
            <View style={[styles.pill, { backgroundColor: colours.bg }]}>
              <Text size={10.56} weight={600} leading={1.5} color={colours.fg}>
                {g.status === "Active" ? healthLabel(p.health) : g.status}
              </Text>
            </View>
          </View>
          <View style={styles.meta}>
            <Text size={11.2} leading={1.5} alpha={0.55}>
              {goalCategory(g)}
            </Text>
            <Text size={11.2} leading={1.5} alpha={0.55} accessibilityElementsHidden importantForAccessibility="no">
              ·
            </Text>
            <Text size={11.2} leading={1.5} alpha={0.55}>
              {g.horizon}
            </Text>
            {g.deadline ? (
              <>
                <Text size={11.2} leading={1.5} alpha={0.55} accessibilityElementsHidden importantForAccessibility="no">
                  ·
                </Text>
                <View style={styles.inline}>
                  <CalendarDays size={12} color={paper(t, 0.55)} strokeWidth={2} />
                  <Text size={11.2} leading={1.5} alpha={0.55}>
                    {formatDate(g.deadline)}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.mt14}>
        <View style={styles.figureRow}>
          <Text size={11.84} weight={600} leading={1.5} tabular>
            {figure}
          </Text>
          {p.pct != null ? (
            <Text size={11.84} leading={1.5} tabular alpha={0.55}>
              {Math.round(p.pct)}%
            </Text>
          ) : null}
        </View>
        <Progress value={p.pct ?? 0} tone={tone} label={`${g.title} progress`} valueText={figure} />
      </View>

      <View style={styles.actions}>
        <Button
          size="sm"
          variant={open ? "outline" : "ghost"}
          label="Update progress"
          iconAfter={open ? ChevronUp : ChevronDown}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((o) => !o)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Worked on this"
          accessibilityState={{ selected: linked, disabled: !linkable }}
          accessibilityHint={linkable ? "Link this day's journal entry to the goal" : "Write the Day Update first to link this day"}
          disabled={!linkable}
          onPress={() => onLink(!linked)}
          style={!linkable && styles.half}
        >
          <Material
            spec={linked ? { backgroundColor: rgb(t, "--accent", 0.12), borderColor: rgb(t, "--accent", 0.4), borderWidth: 1 } : clearGlass(t, { bordered: true })}
            radius={999}
            style={styles.link}
          >
            {linked ? <Check size={14} color={accentText(t)} strokeWidth={2} /> : <Link2 size={14} color={paper(t, 0.65)} strokeWidth={2} />}
            <Text size={12} weight={600} leading={16 / 12} color={linked ? accentText(t) : paper(t, 0.65)}>
              Worked on this
            </Text>
          </Material>
        </Pressable>
        {pending ? (
          <Text size={11.2} weight={600} leading={1.5} color={accentText(t)}>
            Unsaved
          </Text>
        ) : goalUpdatedOn(g, date) ? (
          <View style={styles.inline}>
            <Check size={12} color={rgb(t, "--positive")} strokeWidth={2} />
            <Text size={11.2} weight={600} leading={1.5} color={rgb(t, "--positive")}>
              Updated
            </Text>
          </View>
        ) : null}
      </View>

      {open ? (
        <Animated.View entering={FadeIn.duration(220).easing(EASE)} exiting={FadeOut.duration(220).easing(EASE)} style={[styles.update, { borderTopColor: line(t) }]}>
          {!p.tracked ? (
            <View>
              <Text size={12.16} weight={600} leading={1.5} alpha={0.75} style={styles.mb6}>
                New total
              </Text>
              <View style={styles.totalRow}>
                <View style={styles.inline}>
                  <StepButton label="One less" icon={Minus} onPress={() => set({ value: String(Math.max(0, round((typed ?? reading.value) - 1, 2))) })} />
                  <TextField
                    keyboardType="decimal-pad"
                    value={value}
                    onChangeText={(next) => set({ value: next })}
                    accessibilityLabel={`New total for ${g.title}`}
                    invalid={typed === null}
                    style={styles.amount}
                    textStyle={styles.centre}
                  />
                  <StepButton label="One more" icon={Plus} onPress={() => set({ value: String(round((typed ?? reading.value) + 1, 2)) })} />
                </View>
                <Text size={12.8} leading={1.5} alpha={0.55}>
                  {p.target != null ? `of ${p.target} ${unit}` : unit}
                </Text>
              </View>
              <Text size={11.2} leading={1.5} color={typed === null ? rgb(t, "--danger") : paper(t, 0.5)} style={styles.mt4}>
                {typed === null
                  ? "Enter a number of zero or more."
                  : reading.onDay
                    ? `${formatDate(date)} already has a reading of ${reading.value}. Saving replaces it.`
                    : "One reading is kept per day."}
              </Text>
            </View>
          ) : null}

          {p.tracked && !isMilestones ? (
            <View style={[styles.tracked, { backgroundColor: wash(t, 0.04) }]}>
              <Text size={12.16} leading={1.625} alpha={0.65}>
                This goal counts itself from {p.metric.source}. Record the day in Day Update or Life and it moves on its own.
              </Text>
            </View>
          ) : null}

          {milestones.length > 0 ? (
            <View accessibilityLabel="Milestones">
              <Text size={12.16} weight={600} leading={1.5} alpha={0.75} style={styles.mb6}>
                Milestones
              </Text>
              <View style={styles.gap4}>
                {milestones.map((m) => {
                  const want = draft?.milestones?.[m.id] ?? Boolean(m.doneOn);
                  return (
                    <Pressable
                      key={m.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: want }}
                      accessibilityLabel={m.title}
                      onPress={() => set({ milestones: { ...draft?.milestones, [m.id]: !want } })}
                      style={styles.milestone}
                    >
                      <Checkbox checked={want} size={16} />
                      <Text size={13.12} leading={1.5} color={want ? paper(t, 0.6) : rgb(t, "--paper")} style={[styles.flex, want && styles.struck]}>
                        {m.title}
                      </Text>
                      {m.doneOn && want ? (
                        <Text size={10.88} leading={1.5} alpha={0.45}>
                          {formatDate(m.doneOn)}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.gap12}>
            <TextField
              value={draft?.note ?? ""}
              onChangeText={(note) => set({ note })}
              placeholder={p.tracked ? "A note for today (optional)" : "What moved it? (optional)"}
              accessibilityLabel={`Note for ${g.title}`}
              maxLength={200}
            />
            <SelectField
              value={status}
              label={`Status of ${g.title}`}
              options={STATUSES.map((s) => ({ value: s, label: s }))}
              onChange={(s) => set({ status: s as GoalStatus })}
            />
          </View>
          {p.readyToComplete && status === "Active" ? (
            <Pressable accessibilityRole="button" onPress={() => set({ status: "Completed" })} style={styles.inline}>
              <Check size={14} color={rgb(t, "--positive")} strokeWidth={2} />
              <Text size={12.16} weight={600} leading={1.5} color={rgb(t, "--positive")}>
                Target reached. Mark it completed?
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.footer}>
            <Pressable accessibilityRole="link" accessibilityLabel="Open on Short Term Goals" onPress={() => navigate(`/goals?goal=${encodeURIComponent(g.id)}`)} hitSlop={8} style={styles.inline}>
              <Text size={11.84} weight={600} leading={1.5} alpha={0.6}>
                Open on Short Term Goals
              </Text>
              <ArrowUpRight size={12} color={paper(t, 0.6)} strokeWidth={2} />
            </Pressable>
            {draft ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Undo changes" onPress={() => onDraft(g.id, null)} hitSlop={8} style={styles.inline}>
                <RotateCcw size={12} color={paper(t, 0.6)} strokeWidth={2} />
                <Text size={11.84} weight={600} leading={1.5} alpha={0.6}>
                  Undo changes
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
      {error ? (
        <Text size={11.84} leading={1.5} color={rgb(t, "--danger")} accessibilityRole="alert" style={styles.mt12}>
          {error}
        </Text>
      ) : null}
      {edited ? <EditOutline /> : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  centre: { textAlign: "center" },
  struck: { textDecorationLine: "line-through" },
  half: { opacity: 0.5 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mb6: { marginBottom: 6 },
  gap4: { gap: 4 },
  gap12: { gap: 12 },
  stack: { gap: 20 },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  headActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  listShadow: { borderRadius: 28 },
  list: { borderWidth: 1, borderRadius: 28, overflow: "hidden" },
  warning: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  card: { minWidth: 0, paddingHorizontal: 16, paddingVertical: 16 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8, minWidth: 0 },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, flexShrink: 0 },
  meta: { marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 2 },
  inline: { flexDirection: "row", alignItems: "center", gap: 4 },
  figureRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 },
  actions: { marginTop: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  link: { height: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12 },
  update: { marginTop: 16, gap: 16, borderTopWidth: 1, paddingTop: 16 },
  totalRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  step: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  amount: { width: 112 },
  tracked: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  milestone: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40, borderRadius: 16, paddingHorizontal: 8, paddingVertical: 6 },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
