/*
 * Daily Capture (src/components/capture/capture-workspace.tsx): the day's
 * journal, Life Dashboard readings, goal updates and habit check-ins in one
 * sheet, saved together.
 *
 * It owns no data. Each tab edits a draft of the records the pages use, and
 * Save All Changes applies the drafts through the store's own actions in
 * the web's order (lib/capture-workspace.ts): the journal entry, then the
 * life entry, then goals, then habit check-ins. Unsaved drafts are kept per
 * account and day (./draftStore), so another page or another day never
 * loses them. The tabs, the status line and the closing message are the
 * web's, from the same shared rules.
 */
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactElement, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Check, type LucideProps } from "lucide-react-native";
import { didAccountSnapshotWriteFail } from "@/lib/account/scope";
import type { AccountMode } from "@/lib/account/session";
import type { CaptureTarget } from "@/lib/capture-routing";
import {
  CAPTURE_LABEL,
  CAPTURE_TABS,
  captureViews,
  longDate,
  saveCaptureSections,
  saveStatusFor,
  saveToastFor,
  type SaveOutcome,
  type SectionResult,
  type SectionView,
} from "@/lib/capture-workspace";
import {
  goalChanges,
  habitChanges,
  hasGoalChanges,
  linkChanges,
  parseCaptureDate,
  previewHabits,
  type CaptureSection,
  type GoalDraft,
  type HabitDrafts,
} from "@/lib/daily-capture";
import { entryGuideForSection } from "@/lib/entry-guides";
import { habitContext, habitsMovedOn, movedSummary, summarizeToday, todayHabits } from "@/lib/habit-engine";
import { emptyEntry } from "@/lib/journal-draft";
import { prepareJournalEntry, useJournalEditor } from "@/lib/journal-editor";
import { trackedFields } from "@/lib/life";
import { useLifeEditor } from "@/lib/life-editor";
import { useChronicle } from "@/lib/store";
import type { ISODate, JournalEntry, LifeEntry } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { Button } from "~/components/Button";
import { useConfirm } from "~/components/Confirm";
import { Material } from "~/components/Material";
import { Sheet } from "~/components/Sheet";
import { Spinner } from "~/components/Spinner";
import { Text } from "~/components/Text";
import { useToast } from "~/components/Toast";
import { nestedCard } from "~/design/materials";
import { accentText } from "~/design/tokens";
import { useGateScroll } from "~/dev/gate";
import { useClock } from "~/lib/clock";
import { useTheme } from "~/theme/ThemeProvider";
import { draftDates, readDraft, writeDraft } from "./draftStore";
import { GoalsPanel } from "./GoalsPanel";
import { HabitsPanel } from "./HabitsPanel";
import { LifePanel, TrackedFieldsSheet } from "./LifePanel";
import { CaptureTabs, EntryGuideButton, Notice, PanelIntro, SaveStatus, SectionGuide, WeekStrip } from "./parts";
import { StudyPanel } from "./StudyPanel";

const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** Who is saving, and how their changes reach the account. */
export interface CaptureSession {
  accountId: string;
  mode: AccountMode;
  /** Pushes pending changes; true when everything is in the cloud. */
  flush: (timeoutMs?: number) => Promise<boolean>;
  syncNow: () => void;
  /** The session's sync status: what Capture's status line and the notification inbox's tidy read. */
  sync: { status: string; pending?: boolean | number; lastSyncedAt?: string | null };
}

/** The demo: nothing leaves the phone, as in the web's demo tab. */
export const DEMO_SESSION: CaptureSession = {
  accountId: "demo",
  mode: "demo",
  flush: async () => false,
  syncNow: () => {},
  sync: { status: "idle", pending: false },
};

/** A tab's panel: it fades up 6px over 0.2s when chosen, and stays mounted once visited. */
function TabPanel({ active, children }: { active: boolean; children: ReactNode }) {
  const t = useTheme();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(active ? withTiming(1, { duration: 200, easing: EASE }) : 0);
  }, [active, shown]);
  const reduced = t.reducedMotion;
  const style = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: reduced ? 0 : (1 - shown.get()) * 6 }] }));
  return <Animated.View style={[!active && styles.hidden, style]}>{children}</Animated.View>;
}

export function CaptureWorkspace({
  target: initialTarget,
  onClose,
  navigate,
  session,
}: {
  target: CaptureTarget;
  onClose: () => void;
  navigate: (href: string) => void;
  session: CaptureSession;
}) {
  const t = useTheme();
  const { accountId, mode, flush, syncNow, sync } = session;
  const confirm = useConfirm();
  const toast = useToast();
  const { today } = useClock();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useGateScroll("capture", scrollRef);

  const [date, setDate] = useState<ISODate>(() => parseCaptureDate(initialTarget.date, today));
  const [section, setSection] = useState<CaptureSection>(() => initialTarget.section ?? "day");
  const [visited, setVisited] = useState<Set<CaptureSection>>(() => new Set([initialTarget.section ?? "day"]));
  const [loaded, setLoaded] = useState<ISODate | null>(null);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  /** Set once everything is saved, so closing doesn't keep a stale draft. */
  const skipPersist = useRef(false);
  const savingRef = useRef(false);
  const dateRef = useRef(date);

  const journal = useChronicle((s) => s.journal);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const goals = useChronicle((s) => s.goals);
  const habits = useChronicle((s) => s.habits);
  const revisions = useChronicle((s) => s.revisions);
  const plans = useChronicle((s) => s.plans);
  const subjects = useChronicle((s) => s.subjects);
  const profile = useChronicle((s) => s.profile);

  const savedEntry = useMemo(() => journal.find((j) => j.date === date), [journal, date]);
  const journalEd = useJournalEditor(savedEntry ?? emptyEntry(date));
  const lifeEd = useLifeEditor(date);
  const [goalDrafts, setGoalDrafts] = useState<Record<string, GoalDraft>>({});
  const [habitDrafts, setHabitDrafts] = useState<HabitDrafts>({});
  /** The saved records the day's edits started from, to notice changes made elsewhere meanwhile. */
  const baseRef = useRef<{ journal: JournalEntry | null; life: LifeEntry | null }>({ journal: null, life: null });

  const { reset: resetJournal, setGoalIds } = journalEd;
  const { load: loadLife } = lifeEd;

  /** Opens a day: what's saved for it, with any unsaved draft kept from before on top. */
  const loadDay = useCallback(
    (day: ISODate, keepDrafts = true) => {
      const s = useChronicle.getState();
      const entry = s.journal.find((j) => j.date === day) ?? null;
      const life = s.lifeLog.find((l) => l.date === day) ?? null;
      const stash = keepDrafts ? readDraft(accountId, day) : null;
      baseRef.current = stash?.base ?? { journal: entry, life };
      resetJournal(entry ?? emptyEntry(day), stash?.journal);
      if (stash?.links) setGoalIds(stash.links);
      loadLife(day, stash?.life);
      setGoalDrafts(stash?.goals ?? {});
      setHabitDrafts(stash?.habits ?? {});
      setRestored(Boolean(stash));
      setOutcome(null);
      setLoaded(day);
    },
    [accountId, resetJournal, setGoalIds, loadLife],
  );

  useEffect(() => {
    // Opening a day loads its records and any draft into the editors, as on the web.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDay(date);
  }, [date, loadDay]);

  /* ── what's unsaved ─────────────────────────────────────────── */

  const linkDiff = useMemo(() => linkChanges(goals, journalEd.goalIds, date), [goals, journalEd.goalIds, date]);
  const goalIdsChanged = useMemo(
    () =>
      Object.keys(goalDrafts).filter((id) => {
        const g = goals.find((x) => x.id === id);
        return g ? hasGoalChanges(goalChanges(g, goalDrafts[id], date)) : false;
      }),
    [goalDrafts, goals, date],
  );
  const habitIdsChanged = useMemo(() => habitChanges(habits, habitDrafts, date), [habits, habitDrafts, date]);
  const dirty: Record<CaptureSection, boolean> = {
    day: journalEd.dirty,
    life: lifeEd.dirty,
    goals: linkDiff.length > 0 || goalIdsChanged.length > 0,
    habit: habitIdsChanged.length > 0,
  };
  const anyDirty = dirty.day || dirty.life || dirty.goals || dirty.habit;
  const waitingForStorage = outcome?.cloud === "memory";
  const ready = loaded === date && journalEd.base.date === date && lifeEd.draft.date === date;

  // A day nobody is editing follows its saved records, e.g. when another device syncs.
  useEffect(() => {
    if (!ready || journalEd.dirty || savingRef.current) return;
    if (savedEntry ? savedEntry !== baseRef.current.journal : baseRef.current.journal) {
      baseRef.current.journal = savedEntry ?? null;
      resetJournal(savedEntry ?? emptyEntry(date));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntry]);
  useEffect(() => {
    if (!ready || lifeEd.dirty || savingRef.current) return;
    if ((lifeEd.saved ?? null) !== baseRef.current.life) {
      baseRef.current.life = lifeEd.saved ?? null;
      loadLife(date);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifeEd.saved]);

  /* ── drafts survive other pages and other days ──────────────── */

  const persistRef = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    dateRef.current = date;
    persistRef.current = () => {
      if (!ready || ((waitingForStorage || savingRef.current) && !anyDirty)) return;
      if (!anyDirty) return writeDraft(accountId, date, null);
      const pick = <T,>(ids: string[], from: Record<string, T>) => Object.fromEntries(ids.map((id) => [id, from[id]]));
      writeDraft(accountId, date, {
        base: baseRef.current,
        journal: dirty.day ? journalEd.snapshot() : undefined,
        links: linkDiff.length ? journalEd.goalIds : undefined,
        life: dirty.life ? lifeEd.draft : undefined,
        goals: goalIdsChanged.length ? pick(goalIdsChanged, goalDrafts) : undefined,
        habits: habitIdsChanged.length ? pick(habitIdsChanged, habitDrafts) : undefined,
      });
    };
  });
  useEffect(() => {
    const timer = setTimeout(() => persistRef.current(), 350);
    return () => clearTimeout(timer);
  }, [ready, anyDirty, journalEd.draft, journalEd.sessionFiles, journalEd.goalIds, lifeEd.draft, goalDrafts, habitDrafts]);
  useEffect(
    () => () => {
      if (!skipPersist.current) persistRef.current();
    },
    [],
  );

  const otherDrafts = useMemo(
    () => (loaded ? draftDates(accountId).filter((d) => d !== date) : []),
    // Re-read when the day changes or a save settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accountId, date, loaded, outcome],
  );
  const loggedDays = useMemo(() => new Set(journal.map((j) => j.date)), [journal]);
  const waitingDays = useMemo(() => new Set([...otherDrafts, ...(anyDirty ? [date] : [])]), [otherDrafts, anyDirty, date]);

  /* ── the day and the tab ─────────────────────────────────────── */

  const changeDate = useCallback((next: ISODate) => {
    if (!next || next === dateRef.current || savingRef.current) return;
    persistRef.current(); // this day's unsaved edits wait for it under its own key
    setDate(next);
  }, []);
  const selectSection = useCallback((s: CaptureSection) => {
    setSection(s);
    setVisited((v) => (v.has(s) ? v : new Set(v).add(s)));
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  /* ── the Habit Engine's view of the day, unsaved edits included ─ */

  const deferredDraft = useDeferredValue(journalEd.draft);
  const { blocks, completedTopics, revisionSessions } = deferredDraft;
  const previewJournal = useMemo(() => {
    if (!journalEd.entryDirty) return journal;
    const p = prepareJournalEntry({ ...deferredDraft, date }, today);
    return p.entry ? [...journal.filter((j) => j.date !== date), p.entry].sort(byDate) : journal;
    // Only what the engine reads from an entry rebuilds the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journal, journalEd.entryDirty, blocks, completedTopics, revisionSessions, date, today]);
  const previewLife = useMemo(() => {
    if (!lifeEd.dirty) return lifeLog;
    const rest = lifeLog.filter((l) => l.date !== date);
    return lifeEd.entry ? [...rest, lifeEd.entry].sort(byDate) : rest;
  }, [lifeLog, lifeEd.dirty, lifeEd.entry, date]);
  const habitsPreview = useMemo(() => previewHabits(habits, habitDrafts, date), [habits, habitDrafts, date]);
  const weekStart = profile.weekStart;
  const ctx = useMemo(
    () => habitContext({ journal: previewJournal, lifeLog: previewLife, revisions, plans, subjects, profile: { weekStart } }, date),
    [previewJournal, previewLife, revisions, plans, subjects, weekStart, date],
  );
  const habitList = useMemo(() => todayHabits(habitsPreview, ctx), [habitsPreview, ctx]);
  const habitSummary = useMemo(() => summarizeToday(habitList), [habitList]);

  /* ── how far the day has got ─────────────────────────────────── */

  const tracked = useMemo(() => trackedFields(profile.lifeFields, lifeLog), [profile.lifeFields, lifeLog]);
  const liveHours = useMemo(() => blocks.reduce((a, b) => a + (Number(b.hours) || 0), 0), [blocks]);
  const views = useMemo<Record<CaptureSection, SectionView>>(
    () =>
      captureViews({
        outcome,
        dirty: { day: dirty.day, life: dirty.life, goals: dirty.goals, habit: dirty.habit },
        savedEntry,
        lifeEntry: lifeEd.entry,
        lifeSaved: lifeEd.saved,
        tracked,
        goals,
        date,
        goalIdsChanged,
        linkDiff,
        habitSummary,
        liveHours,
        target: profile.dailyHourTarget,
      }),
    [outcome, dirty.day, dirty.life, dirty.goals, dirty.habit, savedEntry, lifeEd.entry, lifeEd.saved, tracked, goals, date, goalIdsChanged, linkDiff, habitSummary, liveHours, profile.dailyHourTarget],
  );

  /* ── Save All Changes ───────────────────────────────────────── */

  const saveAll = useCallback(async () => {
    if (savingRef.current || (!anyDirty && !waitingForStorage)) return;
    if (journalEd.uploading) {
      toast({ title: "Files are still uploading", description: "Save once they've finished.", tone: "error" });
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (waitingForStorage) useChronicle.setState({});
      if (anyDirty) persistRef.current();
      const { results, goalErrors, goalsSaved, habitsSaved } = await saveCaptureSections({
        dirty: { day: dirty.day, life: dirty.life, goals: dirty.goals, habit: dirty.habit },
        date,
        today,
        journalEd,
        lifeEd,
        base: baseRef.current,
        goalIdsChanged,
        goalDrafts,
        linkDiff,
        habitDrafts,
        confirm,
      });
      if (goalsSaved.length)
        setGoalDrafts((d) => {
          const next = { ...d };
          for (const id of goalsSaved) delete next[id];
          return next;
        });
      if (habitsSaved) setHabitDrafts({});

      // Saved sections now show what was saved; failed ones keep their edits.
      const after = useChronicle.getState();
      if (results.day?.ok) {
        const fresh = after.journal.find((j) => j.date === date) ?? null;
        baseRef.current.journal = fresh;
        resetJournal(fresh ?? emptyEntry(date));
      }
      if (results.life?.ok) {
        baseRef.current.life = after.lifeLog.find((l) => l.date === date) ?? null;
        loadLife(date);
      }

      const list = Object.entries(results) as [CaptureSection, SectionResult][];
      const okCount = list.filter(([, r]) => r.ok).length;
      let cloud: SaveOutcome["cloud"] = null;
      if (okCount || waitingForStorage) {
        const synced = mode === "cloud" && (await flush(10_000));
        cloud = synced ? "synced" : didAccountSnapshotWriteFail() ? "memory" : mode === "cloud" ? "pending" : "device";
      }
      setOutcome({ at: new Date(), results, goalErrors, cloud });
      if (cloud === "memory") {
        toast({ title: "Couldn’t save these changes", description: "Your changes are still open. Retry before closing this page.", tone: "error" });
        return;
      }

      const failedNames = list.filter(([, r]) => !r.ok).map(([k]) => CAPTURE_LABEL[k]);
      const moved = failedNames.length ? undefined : movedSummary(habitsMovedOn(after.habits, habitContext(after, today), date, ["journal", "life", "revision", "roadmap"]));
      toast(saveToastFor(results, cloud, date, moved));
      if (!failedNames.length) {
        // Everything is saved: the sheet closes, as every entry form does.
        skipPersist.current = true;
        writeDraft(accountId, date, null);
        onClose();
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [anyDirty, waitingForStorage, journalEd, lifeEd, dirty.day, dirty.life, dirty.goals, dirty.habit, date, today, confirm, goalIdsChanged, goalDrafts, linkDiff, habitDrafts, resetJournal, loadLife, mode, flush, toast, accountId, onClose]);

  const discardAll = useCallback(async () => {
    const ok = await confirm({
      title: `Discard unsaved changes for ${formatDate(date)}?`,
      description: "Every tab goes back to what's saved. Files uploaded in this edit are removed.",
      confirmLabel: "Discard",
      tone: "danger",
    });
    if (!ok) return;
    journalEd.discardUploads(new Set());
    writeDraft(accountId, date, null);
    loadDay(date, false);
  }, [confirm, date, journalEd, accountId, loadDay]);

  const requestClose = useCallback(async () => {
    if (savingRef.current) return;
    if (anyDirty || waitingForStorage || journalEd.uploading) {
      const ok = await confirm({
        title: "Close without saving?",
        description: journalEd.uploading
          ? "Files are still uploading. Closing stops them; everything else stays as a draft."
          : waitingForStorage
            ? "Your changes could only be held in this open page. Try saving again before closing."
            : `Your changes for ${formatDate(date)} stay as a draft and come back when you open Daily Capture again.`,
        confirmLabel: "Close",
        cancelLabel: "Keep editing",
      });
      if (!ok) return;
      persistRef.current();
    }
    onClose();
  }, [anyDirty, waitingForStorage, journalEd.uploading, confirm, date, onClose]);

  const onGoalDraft = useCallback(
    (id: string, next: GoalDraft | null) =>
      setGoalDrafts((d) => {
        const copy = { ...d };
        if (next) copy[id] = next;
        else delete copy[id];
        return copy;
      }),
    [],
  );
  const onHabitToggle = useCallback((id: string, want: boolean) => {
    const isSaved = useChronicle.getState().habits.find((h) => h.id === id)?.log?.[dateRef.current] === true;
    setHabitDrafts((d) => {
      const copy = { ...d };
      if (want === isSaved) delete copy[id];
      else copy[id] = want;
      return copy;
    });
  }, []);

  const unsavedNames = CAPTURE_TABS.filter((s) => dirty[s.id]).map((s) => s.label);
  const failures = outcome ? (Object.entries(outcome.results) as [CaptureSection, SectionResult][]).filter(([, r]) => !r.ok) : [];
  const roomy = t.layout !== "phone";

  const panel = (id: CaptureSection) => {
    const outlineEnabled = section === id && !saving;
    switch (id) {
      case "day":
        return (
          <View style={styles.gap16}>
            {journalEd.error ? <Notice tone="danger">{journalEd.error}</Notice> : null}
            {journalEd.uploading ? <Notice>Waiting for files to finish uploading…</Notice> : null}
            <StudyPanel editor={journalEd} outlineEnabled={outlineEnabled} mode={mode} />
          </View>
        );
      case "life":
        return (
          <View style={styles.gap16}>
            <PanelIntro title="Life readings" text="Leave a field empty when you have no reading." link={{ label: "My Health", onPress: () => navigate("/wellbeing") }} />
            {lifeEd.touched && !lifeEd.valid ? <Notice tone="danger">Fix the highlighted fields to save.</Notice> : null}
            {outcome?.results.life && !outcome.results.life.ok && dirty.life && lifeEd.valid ? <Notice tone="danger">{outcome.results.life.message}</Notice> : null}
            <LifePanel editor={lifeEd} onChooseFields={() => setFieldsOpen(true)} outlineEnabled={outlineEnabled} />
          </View>
        );
      case "goals":
        return (
          <GoalsPanel
            date={date}
            drafts={goalDrafts}
            onDraft={onGoalDraft}
            links={journalEd.goalIds}
            onLinks={setGoalIds}
            canLink={Boolean(savedEntry) || journalEd.entryDirty}
            errors={outcome?.goalErrors ?? {}}
            outlineEnabled={outlineEnabled}
          />
        );
      case "habit":
        return (
          <HabitsPanel
            date={date}
            list={habitList}
            summary={habitSummary}
            saved={habits}
            drafts={habitDrafts}
            onToggle={onHabitToggle}
            hasHabits={habits.some((h) => !h.archived)}
            previewing={journalEd.dirty || lifeEd.dirty}
            outlineEnabled={outlineEnabled}
          />
        );
    }
  };

  const status = saveStatusFor({ saving, anyDirty, outcome, failures, mode, sync });

  const footer = (
    <>
      {roomy ? (
        <Text size={12.16} leading={1.5} alpha={0.55} numberOfLines={1} style={styles.footerNote}>
          {saving ? "Saving…" : anyDirty ? `Unsaved: ${unsavedNames.join(", ")}` : ""}
        </Text>
      ) : null}
      {roomy && anyDirty ? <Button variant="ghost" label="Discard" disabled={saving} onPress={() => void discardAll()} /> : null}
      <Button variant="ghost" label="Close" disabled={saving} onPress={() => void requestClose()} />
      <Button
        label={saving ? "Saving…" : "Save All Changes"}
        icon={saving ? SavingMark : Check}
        disabled={saving || (!anyDirty && !waitingForStorage)}
        accessibilityState={{ busy: saving, disabled: saving || (!anyDirty && !waitingForStorage) }}
        onPress={() => void saveAll()}
      />
    </>
  );

  // The blocks above the tab bar, `space-y-3` apart.
  const above: { key: string; node: ReactElement }[] = [
    {
      key: "day",
      node: (
        <>
          <WeekStrip date={date} today={today} logged={loggedDays} waiting={waitingDays} onPick={changeDate} />
          <View style={styles.statusRow}>
            <SaveStatus status={status} onRetry={() => (anyDirty || waitingForStorage ? void saveAll() : syncNow())} />
            <EntryGuideButton guide={entryGuideForSection(section)} />
          </View>
        </>
      ),
    },
  ];
  if (restored && anyDirty) {
    above.push({
      key: "restored",
      node: (
        <Notice
          action={
            <Text size={12.48} weight={600} leading={1.5} color={accentText(t)} accessibilityRole="button" onPress={() => void discardAll()}>
              Discard them
            </Text>
          }
        >
          Unsaved changes you made earlier for this day are back. Save them when you’re ready.
        </Notice>
      ),
    });
  }
  if (otherDrafts.length > 0) {
    above.push({
      key: "others",
      node: (
        <Notice>
          Unsaved changes are also waiting on{" "}
          {otherDrafts.slice(0, 3).map((d, i) => (
            <Text key={d}>
              {i > 0 ? ", " : ""}
              <Text size={12.48} weight={600} leading={1.5} color={accentText(t)} accessibilityRole="button" onPress={() => changeDate(d)}>
                {formatDate(d)}
              </Text>
            </Text>
          ))}
          {otherDrafts.length > 3 ? ` and ${otherDrafts.length - 3} more` : ""}.
        </Notice>
      ),
    });
  }
  // The body's children, in order. The tab bar is one of them, so it can stay at the top while the form
  // scrolls. On the web it sticks 16px below the sheet's edge (inside the body's padding) yet sits 12px
  // below the block above: the bar keeps 16px above itself, and the block above gives 4px back.
  const tabsAt = above.length;
  const body: ReactElement[] = [
    ...above.map((b, i) => (
      <View key={b.key} style={[i > 0 && styles.mt12, i === above.length - 1 && styles.beforeTabs]}>
        {b.node}
      </View>
    )),
    <View key="tabs" style={styles.sticky} pointerEvents="box-none">
      <Material spec={nestedCard(t, "none", false)} style={styles.tabBar}>
        <CaptureTabs section={section} onSelect={selectSection} views={views} />
      </Material>
    </View>,
    <View key="panels" style={styles.mt12}>
      {CAPTURE_TABS.map((s) =>
        visited.has(s.id) ? (
          <TabPanel key={s.id} active={section === s.id}>
            {panel(s.id)}
            <SectionGuide section={s.id} />
          </TabPanel>
        ) : null,
      )}
    </View>,
  ];

  return (
    <>
      <Sheet
        open
        onClose={() => void requestClose()}
        title="Daily Capture"
        description={`${longDate(date)}${date === today ? " · Today" : ""}`}
        maxHeight={0.97}
        footer={footer}
        scrollRef={scrollRef}
        stickyHeaderIndices={[tabsAt]}
      >
        {body}
      </Sheet>
      <TrackedFieldsSheet open={fieldsOpen} onClose={() => setFieldsOpen(false)} />
    </>
  );
}

/** The spinner in the button while saving, drawn in the button's colour. */
function SavingMark({ size, color }: LucideProps) {
  return <Spinner size={typeof size === "number" ? size : 16} color={typeof color === "string" ? color : "#ffffff"} />;
}

const styles = StyleSheet.create({
  hidden: { display: "none" },
  gap16: { gap: 16 },
  mt12: { marginTop: 12 },
  statusRow: { marginTop: 6, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 16, rowGap: 4, paddingHorizontal: 6 },
  beforeTabs: { marginBottom: -4 },
  sticky: { paddingTop: 16, zIndex: 10 },
  tabBar: { paddingVertical: 8 },
  footerNote: { marginRight: "auto", flexShrink: 1, minWidth: 0 },
});
