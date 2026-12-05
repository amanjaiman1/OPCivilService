"use client";

import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CloudOff,
  NotebookPen,
  RotateCcw,
  Sparkles,
  Target,
  X,
  type LucideIcon,
} from "lucide-react";
import { format } from "date-fns";
import type { Habit, ISODate, JournalEntry, LifeEntry } from "@/lib/types";
import { didAccountSnapshotWriteFail } from "@/lib/account/scope";
import { useChronicle } from "@/lib/store";
import type { CaptureTarget } from "@/lib/capture-routing";
import { useMatchMedia, useToday } from "@/lib/hooks";
import { habitContext, isAutomatic, summarizeToday, todayHabits, habitSchedule } from "@/lib/habit-engine";
import { progressBefore, progressSince } from "@/components/intent/progress-feedback";
import { shiftDay, trackedFields } from "@/lib/life";
import { draftFromEntry, entryFromDraft } from "@/lib/life-entry";
import { canAccessFeature } from "@/lib/features";
import {
  applyGoalDraft,
  applyGoalLinks,
  applyHabitDrafts,
  CAPTURE_SECTIONS,
  goalChanges,
  goalUpdatedOn,
  habitChanges,
  hasGoalChanges,
  lifeRecorded,
  linkChanges,
  parseCaptureDate,
  previewHabits,
  type CaptureSection,
  type GoalDraft,
  type HabitDrafts,
} from "@/lib/daily-capture";
import { CATEGORY_COPY, goalsSummary, habitsSummary, journalSummary, lifeSummary, type CategoryView } from "@/lib/project-one/summary";
import { addStudyMinutes, addWater, preferredSubject, quickLogOffers, STUDY_STEP_MINUTES, subjectHours, WATER_STEP_LITRES } from "@/lib/project-one/quick-log";
import { goalLines, habitLines, journalLines, lifeLines } from "@/lib/project-one/review";
import {
  goalQuestions,
  habitQuestions,
  landedChanges,
  mergeLinks,
  mergeQuestions,
  rebaseJournal,
  rebaseLife,
  weeklyQuestions,
  withSubjectRows,
  type LandedChange,
  type ReconcileQuestion,
} from "@/lib/project-one/reconcile";
import { plannedReload, useWorkHold } from "@/lib/work-in-progress";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import { useEcho } from "@/components/echo/echo-provider";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { emptyEntry, toDraft } from "@/components/journal/constants";
import { JournalFields, commitJournalEntry, linkedGoalIds, prepareJournalEntry, useJournalEditor } from "@/components/journal/journal-editor";
import { LifeFields, TrackedFieldsDialog, useLifeEditor } from "@/components/life/life-form";
import { FormLearningOffer, LearnButton } from "@/components/walkthrough/walkthrough-button";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { beginRouteTransition } from "@/components/layout/route-transition";
import { GoalsTab } from "./goals-tab";
import { HabitTab } from "./habit-tab";
import { draftDates, readDraft, writeDraft } from "./draft-store";
import { Ask, Categories, CATEGORY_ICON, EchoSaved, Questions } from "./day-overview";
import { DoneView, ReviewView, type DoneSummary, type ReviewGroup } from "./day-review";
import { EchoHero, type HeroState } from "./echo-hero";
import { QuickLog, type QuickResult } from "./quick-log";
import { cn, formatDate, formatHours, toISODate } from "@/lib/utils";
import { LoadingState, ThreeBody } from "@/components/ui/loaders";
import { useEchoHandleState } from "./use-echo-state";
import styles from "./project-one.module.css";

const EchoPane = lazy(() => import("@/components/echo/echo-embedded").then((m) => ({ default: m.EchoEmbedded })));

/** Your day's views: the overview, one of the four categories, Echo, the review, and the end. */
type View = "overview" | "echo" | "review" | "done" | CaptureSection;

const ICONS: Record<CaptureSection, LucideIcon> = { day: NotebookPen, life: Activity, goals: Target, habit: CircleCheck };
const LABEL: Record<CaptureSection, string> = { day: "Daily Journal", life: "Life", goals: "Goals", habit: "Habits" };

interface SectionResult {
  ok: boolean;
  message?: string;
}
interface SaveOutcome {
  at: Date;
  results: Partial<Record<CaptureSection, SectionResult>>;
  goalErrors: Record<string, string>;
  /** Where the saved changes are: in the account, still on their way, or kept on this device. */
  cloud: "synced" | "pending" | "device" | "memory" | null;
}

interface EchoSavedItem {
  id: string;
  date: ISODate;
  label: string;
  after: string | null;
}

/**
 * The overview, review and end views: in from below, out upwards; out at once when a category takes their place.
 * With reduced motion, a fade only: nothing travels.
 */
const viewMotion = (reduce: boolean) => ({
  enter: { opacity: 0, y: reduce ? 0 : 8 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } },
  leave: (toCategory: boolean) => (toCategory ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: reduce ? 0 : -6, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }),
});
const VIEW_MOTION = viewMotion(false);
const VIEW_MOTION_STILL = viewMotion(true);
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong while saving.");
const sameRecord = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const dayName = (d: ISODate) => format(new Date(`${d}T00:00:00`), "EEEE d MMMM");
const shortDay = (d: ISODate) => format(new Date(`${d}T00:00:00`), "EEE d MMM");
const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);

/**
 * Your day (Daily Capture, Project ONE): the day's journal, Life readings,
 * goal updates and habit check-ins in one workspace, with Echo at its centre.
 *
 * It owns no data. Each category edits a draft of the records the standalone
 * pages use, and "Finish my entry" applies the drafts through the store's own
 * actions, in an order that keeps them consistent: the journal entry, then
 * the life entry (which mirrors bedtime and wake-up onto it), then goals,
 * then habit check-ins. The store persists to this account's storage and the
 * sync engine carries it to the cloud with its versioned, conflict-aware
 * save. Unsaved drafts are kept per account and day in this browser tab, so
 * a reload, another page or another day never loses them.
 *
 * Echo is shown inside it (components/echo/echo-embedded.tsx): the same
 * runtime and the same reviewed save as Echo's own dialog. When Echo saves
 * to the day open here, the draft is moved onto the records as Echo left
 * them, keeping the student's own edits and asking where the two disagree
 * (lib/project-one/reconcile.ts). Nothing Echo saved is saved twice.
 */
export function CaptureWorkspace({
  onClose,
  target: initialTarget,
  returnFocus,
}: {
  onClose: () => void;
  target: CaptureTarget;
  returnFocus: HTMLElement | null;
}) {
  const { accountId, mode, flush, syncNow } = useAccount();
  const { sync } = useSyncStatus();
  const confirm = useConfirm();
  const toast = useToast();
  const today = useToday();
  const router = useRouter();
  const access = useFeatureAccess();
  const echo = useEcho();
  const { registerForm } = useWalkthrough();
  const wide = useMatchMedia("(min-width: 640px)");

  // Tell the walkthrough provider Daily Capture is open, so it can offer or
  // launch the Daily Capture walkthrough on first use.
  useEffect(() => registerForm("daily-capture", true), [registerForm]);

  /** The categories this account may use. Daily Journal is Your day's own feature, so it's always here. */
  const allowed = useMemo<Record<CaptureSection, boolean>>(
    () => ({ day: true, life: canAccessFeature(access, "life"), goals: canAccessFeature(access, "goals"), habit: canAccessFeature(access, "habits") }),
    [access],
  );
  const sections = useMemo(() => CAPTURE_SECTIONS.filter((s) => allowed[s]), [allowed]);

  const [date, setDate] = useState<ISODate>(() => parseCaptureDate(initialTarget.date, toISODate(new Date())));
  const [view, setView] = useState<View>(() =>
    initialTarget.view === "echo" ? "echo" : initialTarget.section && initialTarget.section !== "day" ? initialTarget.section : initialTarget.section === "day" ? "day" : "overview",
  );
  const [visited, setVisited] = useState<Set<CaptureSection>>(() => new Set(initialTarget.section ? [initialTarget.section] : []));
  const reduceMotion = useReducedMotion();
  const [loaded, setLoaded] = useState<ISODate | null>(null);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const [done, setDone] = useState<DoneSummary | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  /** Where Echo's saves and the student's edits disagree, for the open day. */
  const [questions, setQuestions] = useState<ReconcileQuestion[]>([]);
  /** What Echo saved while Your day was open. */
  const [echoSaved, setEchoSaved] = useState<EchoSavedItem[]>([]);
  /** Where an Echo save was added to the student's own figures, in words. */
  const [combined, setCombined] = useState<string[]>([]);
  /** Echo saved to this day and the change couldn't be combined with the draft: saving asks first. */
  const [echoChanged, setEchoChanged] = useState(false);
  /** Set once everything is saved, so closing doesn't keep a stale draft. */
  const skipPersist = useRef(false);
  const scrollTop = useRef<HTMLDivElement>(null);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const savingRef = useRef(false);
  const dateRef = useRef(date);
  dateRef.current = date;
  const [quickSubject, setQuickSubject] = useState<string | null>(null);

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
  /** The goals linked to the day when its edits started: links made elsewhere meanwhile are kept. */
  const baseLinksRef = useRef<string[]>([]);

  const { reset: resetJournal, setGoalIds } = journalEd;
  const { load: loadLife } = lifeEd;

  /** Opens a day: what's saved for it, with any unsaved draft kept from before on top. */
  const loadDay = useCallback(
    (day: ISODate, keepDrafts = true) => {
      const s = useChronicle.getState();
      const entry = s.journal.find((j) => j.date === day) ?? null;
      const life = s.lifeLog.find((l) => l.date === day) ?? null;
      const stash = keepDrafts ? readDraft(accountId, day) : null;
      baseRef.current = {
        journal: stash?.base?.journal === undefined ? entry : (stash.base.journal && entry?.attachments
          ? { ...stash.base.journal, attachments: entry.attachments } : stash.base.journal),
        life: stash?.base?.life === undefined ? life : stash.base.life,
      };
      baseLinksRef.current = stash?.baseLinks ?? linkedGoalIds(s.goals, day);
      resetJournal(entry ?? emptyEntry(day), stash?.journal && {
        ...stash.journal,
        draft: entry?.attachments ? { ...stash.journal.draft, attachments: entry.attachments } : stash.journal.draft,
      });
      if (stash?.links) setGoalIds(stash.links);
      loadLife(day, stash?.life);
      setGoalDrafts(stash?.goals ?? {});
      setHabitDrafts(stash?.habits ?? {});
      setQuestions(stash?.questions ?? []);
      setEchoChanged(Boolean(stash?.echoChanged));
      setCombined([]);
      setRestored(Boolean(stash));
      setOutcome(null);
      setLoaded(day);
    },
    [accountId, resetJournal, setGoalIds, loadLife],
  );

  useEffect(() => {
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
  const openQuestions = questions.filter((q) => q.date === date);

  // A day nobody is editing follows its saved records, e.g. when another device syncs, or Echo saves.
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
  // And its goal links, while the student hasn't changed them.
  useEffect(() => {
    if (!ready || savingRef.current) return;
    const now = linkedGoalIds(goals, date);
    if (sameRecord([...now].sort(), [...baseLinksRef.current].sort())) return;
    const mine = journalEd.goalIds;
    const untouched = sameRecord([...mine].sort(), [...baseLinksRef.current].sort());
    setGoalIds(untouched ? now : mergeLinks(baseLinksRef.current, mine, now));
    baseLinksRef.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goals]);

  /* ── drafts survive reloads, other pages and other days ─────── */

  const persistRef = useRef<() => boolean>(() => true);
  persistRef.current = () => {
    if (!ready || ((waitingForStorage || savingRef.current) && !anyDirty)) return !waitingForStorage;
    if (!anyDirty && !openQuestions.length) return writeDraft(accountId, date, null) || true;
    const pick = <T,>(ids: string[], from: Record<string, T>) => Object.fromEntries(ids.map((id) => [id, from[id]]));
    return writeDraft(accountId, date, {
      base: {
        journal: dirty.day ? baseRef.current.journal : undefined,
        life: dirty.life ? baseRef.current.life : undefined,
      },
      baseLinks: linkDiff.length ? baseLinksRef.current : undefined,
      journal: dirty.day ? journalEd.snapshot() : undefined,
      links: linkDiff.length ? journalEd.goalIds : undefined,
      life: dirty.life ? lifeEd.draft : undefined,
      goals: goalIdsChanged.length ? pick(goalIdsChanged, goalDrafts) : undefined,
      habits: habitIdsChanged.length ? pick(habitIdsChanged, habitDrafts) : undefined,
      questions: openQuestions.length ? openQuestions : undefined,
      echoChanged: echoChanged || undefined,
    });
  };
  useEffect(() => {
    const t = window.setTimeout(() => persistRef.current(), 350);
    return () => window.clearTimeout(t);
  }, [ready, anyDirty, journalEd.draft, journalEd.sessionFiles, journalEd.goalIds, lifeEd.draft, goalDrafts, habitDrafts, questions, echoChanged]);
  useEffect(
    () => () => {
      if (!skipPersist.current) persistRef.current();
    },
    [],
  );
  useEffect(() => {
    if (!anyDirty && !waitingForStorage && !journalEd.uploading) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      persistRef.current();
      // An app update that has already kept this draft reloads without asking (lib/app-update.ts).
      if (plannedReload() && !journalEd.uploading && !waitingForStorage) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [anyDirty, waitingForStorage, journalEd.uploading]);

  // An app update waits on what this day would lose; a draft kept in this tab's storage comes back after it.
  useWorkHold(
    "daily-capture",
    saving
      ? { kind: "busy", label: "Your day is saving" }
      : journalEd.uploading
        ? { kind: "busy", label: "Files are uploading to your entry" }
        : waitingForStorage
          ? { kind: "unsaved", label: "Your entry couldn't be kept on this device" }
          : anyDirty
            ? { kind: "active", label: `Your unfinished entry for ${dayName(date)}`, keep: () => persistRef.current() }
            : null,
  );

  const otherDrafts = useMemo(
    () => (loaded ? draftDates(accountId).filter((d) => d !== date) : []),
    // Re-read when the day changes or a save settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accountId, date, loaded, outcome],
  );

  const loggedDays = useMemo(() => new Set(journal.map((j) => j.date)), [journal]);
  const waitingDays = useMemo(() => new Set([...otherDrafts, ...(anyDirty ? [date] : [])]), [otherDrafts, anyDirty, date]);

  /* ── the day, the view ──────────────────────────────────────── */

  const toTop = () => scrollTop.current?.closest("[data-modal-scroll]")?.scrollTo({ top: 0 });
  const changeDate = useCallback((next: ISODate) => {
    if (!next || next === dateRef.current || savingRef.current) return;
    persistRef.current(); // this day's unsaved edits wait for it under its own key
    setDate(next);
    setDone(null);
  }, []);
  const go = useCallback((next: View) => {
    if (next !== "overview" && next !== "echo" && next !== "review" && next !== "done") setVisited((v) => (v.has(next) ? v : new Set(v).add(next)));
    setView(next);
    window.requestAnimationFrame(() => scrollTop.current?.closest("[data-modal-scroll]")?.scrollTo({ top: 0 }));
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
  // The same day as saved, to tell what the draft would complete on its own.
  const savedCtx = useMemo(() => habitContext({ journal, lifeLog, revisions, plans, subjects, profile: { weekStart } }, date), [journal, lifeLog, revisions, plans, subjects, weekStart, date]);
  const savedHabitList = useMemo(() => todayHabits(habits, savedCtx), [habits, savedCtx]);

  /* ── how the day stands, from the records ───────────────────── */

  const tracked = useMemo(() => trackedFields(profile.lifeFields, lifeLog), [profile.lifeFields, lifeLog]);
  const liveHours = useMemo(() => journalEd.draft.blocks.reduce((a, b) => a + (b.subjectId ? Number(b.hours) || 0 : 0), 0), [journalEd.draft.blocks]);
  const failed = (s: CaptureSection) => Boolean(outcome?.results[s] && !outcome.results[s]!.ok && dirty[s]);
  const asked = (s: CaptureSection) => openQuestions.filter((q) => q.section === s).length;
  const categories = useMemo<CategoryView[]>(() => {
    const out: CategoryView[] = [];
    const d = journalEd.draft;
    out.push(
      journalSummary({
        dirty: dirty.day,
        failed: failed("day"),
        questions: asked("day"),
        hours: liveHours,
        topics: (d.completedTopics ?? []).filter((c) => c.name.trim()).length,
        revisions: d.revisionSessions?.length ?? 0,
        saved: Boolean(savedEntry),
        reflection: Boolean((d.highlights ?? "").trim() || (d.reflection ?? "").trim()),
      }),
    );
    if (allowed.life) {
      const recorded = lifeRecorded(dirty.life ? lifeEd.entry : lifeEd.saved, tracked);
      out.push(lifeSummary({ dirty: dirty.life, failed: failed("life"), questions: asked("life"), recorded, tracked: tracked.length, saved: Boolean(lifeEd.saved) }));
    }
    if (allowed.goals) {
      const active = goals.filter((g) => g.status === "Active").length;
      const updated = goals.filter((g) => goalUpdatedOn(g, date)).length;
      const pending = new Set([...goalIdsChanged, ...linkDiff.map((g) => g.id)].filter((id) => !goals.find((g) => g.id === id && goalUpdatedOn(g, date)))).size;
      out.push(goalsSummary({ dirty: dirty.goals, failed: failed("goals"), questions: asked("goals"), active, updated, pending }));
    }
    if (allowed.habit) {
      out.push(habitsSummary({ dirty: dirty.habit, failed: failed("habit"), questions: asked("habit"), due: habitSummary.due, done: habitSummary.done, hasHabits: habits.some((h) => !h.archived) }));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journalEd.draft, dirty.day, dirty.life, dirty.goals, dirty.habit, outcome, openQuestions, liveHours, savedEntry, allowed, lifeEd.entry, lifeEd.saved, tracked, goals, date, goalIdsChanged, linkDiff, habitSummary, habits]);
  const tone = Object.fromEntries(categories.map((c) => [c.id, c.tone])) as Record<CaptureSection, CategoryView["tone"]>;

  /* ── Echo inside Your day ───────────────────────────────────── */

  const echoHandle = echo.runtime;
  const echoState = useEchoHandleState(echoHandle);
  const { embed } = echo;
  // Echo is shown here only while its view is: leaving it turns the microphone off, and its words wait in memory.
  useEffect(() => {
    if (view !== "echo") return;
    embed(true);
    return () => embed(false);
  }, [view, embed]);
  // Echo was asked for but isn't available after all (a paused account, an older build): the overview says why.
  useEffect(() => {
    if (view === "echo" && !echo.embeddable) setView("overview");
  }, [view, echo.embeddable]);

  const reconciled = useRef(new Set<string>());
  const pendingEcho = useRef<LandedChange[]>([]);
  const lastSave = useRef<unknown>(null);

  /** Moves the open drafts onto the records as Echo left them (lib/project-one/reconcile.ts). */
  const reconcile = useCallback(
    (changes: LandedChange[]) => {
      const fresh = changes.filter((c) => !reconciled.current.has(c.key));
      if (!fresh.length) return;
      const s = useChronicle.getState();
      const day = dateRef.current;
      const nameOf = (id: string) => s.subjects.find((x) => x.id === id)?.name ?? "A subject";
      const mineDay = fresh.filter((c) => c.date === day);
      const later: LandedChange[] = [];
      const asks: ReconcileQuestion[] = [];
      const notes: string[] = [];
      let diverged = false;

      const journalOps = mineDay.filter((c) => c.params.action === "journal.day.apply");
      if (journalOps.length && journalEd.dirty) {
        const theirs = s.journal.find((j) => j.date === day) ?? null;
        if (sameRecord(theirs, baseRef.current.journal)) later.push(...journalOps);
        else {
          const r = rebaseJournal({ date: day, base: baseRef.current.journal, theirs, mine: journalEd.draft, changes: journalOps, subjectName: nameOf });
          if (r.kind === "rebased" && theirs) {
            baseRef.current.journal = theirs;
            journalEd.rebase(theirs, r.draft);
            asks.push(...r.questions);
            notes.push(...r.combined);
          } else diverged = true;
        }
      }
      const lifeOps = mineDay.filter((c) => c.params.action === "life.day.apply");
      if (lifeOps.length && lifeEd.dirty) {
        const theirsEntry = s.lifeLog.find((l) => l.date === day) ?? null;
        if (sameRecord(theirsEntry, baseRef.current.life)) later.push(...lifeOps);
        else {
          const r = rebaseLife({ date: day, base: draftFromEntry(day, baseRef.current.life ?? undefined), theirs: draftFromEntry(day, theirsEntry ?? undefined), mine: lifeEd.draft, changes: lifeOps });
          if (r.kind === "rebased") {
            baseRef.current.life = theirsEntry;
            lifeEd.rebase(r.draft);
            asks.push(...r.questions);
            notes.push(...r.combined);
          } else diverged = true;
        }
      }
      asks.push(
        ...goalQuestions({
          date: day,
          drafts: goalDrafts,
          changes: mineDay,
          goalTitle: (id) => s.goals.find((g) => g.id === id)?.title ?? "A goal",
          milestoneTitle: (gid, mid) => s.goals.find((g) => g.id === gid)?.milestones?.find((m) => m.id === mid)?.title ?? "A step",
        }),
        ...habitQuestions({ date: day, drafts: habitDrafts, changes: mineDay, habitName: (id) => s.habits.find((h) => h.id === id)?.name ?? "A habit" }),
        ...weeklyQuestions({
          date: day,
          intents: journalEd.weeklyTargets,
          changes: mineDay,
          itemTitle: (pid, iid) => s.plans.find((p) => p.id === pid)?.items?.find((i) => i.id === iid)?.title ?? "A weekly target",
        }),
      );
      // Other days with a draft kept in this tab: their saves will ask before replacing what Echo wrote.
      for (const d of new Set(fresh.map((c) => c.date).filter((x): x is ISODate => Boolean(x) && x !== day))) {
        const stash = readDraft(accountId, d);
        if (stash && (stash.journal || stash.life)) writeDraft(accountId, d, { ...stash, echoChanged: true });
      }
      for (const c of fresh) if (!later.includes(c)) reconciled.current.add(c.key);
      pendingEcho.current = later;
      if (asks.length) setQuestions((q) => mergeQuestions(q, asks));
      if (notes.length) setCombined((n) => [...n, ...notes]);
      if (diverged) setEchoChanged(true);
      setEchoSaved((list) => [
        ...list,
        ...fresh.filter((c) => !list.some((x) => x.id === c.key)).map((c) => ({ id: c.key, date: (c.date ?? day) as ISODate, label: c.label, after: c.after })),
      ]);
    },
    [journalEd, lifeEd, goalDrafts, habitDrafts, accountId],
  );

  // A save Echo finished (here or after leaving Echo's view) is reconciled once.
  useEffect(() => {
    const save = echoState?.save;
    if (!echoState || !save || save === lastSave.current || save.phase !== "done" || !save.report) return;
    lastSave.current = save;
    reconcile(landedChanges(echoState.result, save.report, { account: mode === "cloud", contract: echoState.contract }));
  }, [echoState, reconcile, mode]);
  // A save whose records hadn't arrived yet is reconciled once they have.
  useEffect(() => {
    if (pendingEcho.current.length) reconcile(pendingEcho.current.splice(0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntry, lifeEd.saved]);

  // What the account may use now, the same before and after Echo has loaded: Speak only where voice really is offered to it.
  const echoInputs = echoHandle?.inputs ?? echo.inputs;
  const heroState: HeroState = useMemo(() => {
    if (!echoState) return "ready";
    const v = echoState.voice.state;
    if (v === "proposing" || v === "executing" || echoState.save?.phase === "saving") return "processing";
    if (["probing", "loading", "installing"].includes(echoState.engine.phase)) return "preparing";
    if (echoState.contract && v === "proposed") return echoState.contract.unresolved.length || echoState.contract.counts.needs_info + echoState.contract.counts.ambiguous ? "question" : "review";
    if (echoState.save?.phase === "done") return "saved";
    return "ready";
  }, [echoState]);
  const echoWaiting = echoState && ((echoState.voice.state !== "idle" && echoState.voice.utterance && !echoState.voice.utterance.applied) || echoState.voice.state === "proposed") ? (echoState.contract ? "Back to Echo's review" : "Back to your words") : null;
  const echoUnavailable = !echo.embeddable
    ? null
    : mode === "cloud" && sync.status === "offline"
      ? "You're offline. Echo can read your words, but its saving waits until you're back online. Your own entry below works offline."
      : echoHandle?.paused
        ? "Echo is paused for your account just now. Enter your day yourself below."
        : !echoInputs.typed && !echoInputs.voice
          ? "Echo isn't taking typed or spoken words for your account just now."
          : null;
  const pendingInput = useRef<"voice" | "typed" | null>(null);
  const startEcho = (input: "voice" | "typed") => {
    // Nothing starts: Speak opens Echo's voice set-up, which checks the device and asks before the microphone or a download.
    if (echoHandle) echoHandle.controller.choose(input);
    else pendingInput.current = input;
    go("echo");
  };
  useEffect(() => {
    if (!echoHandle || !pendingInput.current) return;
    echoHandle.controller.choose(pendingInput.current);
    pendingInput.current = null;
  }, [echoHandle]);
  const manualNote = anyDirty
    ? `Echo reads what's saved. Your unsaved entries here (${(Object.keys(dirty) as CaptureSection[]).filter((k) => dirty[k]).map((k) => LABEL[k]).join(", ")}) stay as they are, and what Echo saves is added to them. Where the two disagree you'll be asked.`
    : null;

  /* ── Quick Log ──────────────────────────────────────────────── */

  const manualOpen = useMemo(
    () =>
      habitList
        .filter((t) => !t.done && !isAutomatic(t.habit) && habitSchedule(t.habit).kind !== "weeklyTotal" && t.day.via !== "override")
        .map((t) => ({ id: t.habit.id, name: t.habit.name })),
    [habitList],
  );
  const offers = useMemo(
    () => quickLogOffers({ journal: true, subjects: subjects.length, life: allowed.life, tracked, manualHabitsOpen: allowed.habit ? manualOpen.length : 0 }),
    [subjects.length, allowed.life, allowed.habit, tracked, manualOpen.length],
  );
  const studySubject = useMemo(() => preferredSubject({ draft: journalEd.draft, journal, subjects, lastSelected: quickSubject }), [journalEd.draft, journal, subjects, quickSubject]);
  const quickStudy = (subjectId: string): QuickResult | null => {
    const before = journalEd.draft.blocks;
    const next = addStudyMinutes(before, subjectId, STUDY_STEP_MINUTES);
    journalEd.patch({ blocks: next });
    const name = subjects.find((x) => x.id === subjectId)?.name ?? "Study";
    return { text: `${name}: ${formatHours(subjectHours(next, subjectId))} in your entry`, undo: () => journalEd.patch({ blocks: before }) };
  };
  const quickWater = (): QuickResult | null => {
    const before = lifeEd.draft.numbers.waterLiters;
    const next = addWater(before, WATER_STEP_LITRES);
    if (next === null) return { text: "That would pass the day's limit for water, so nothing was added.", undo: () => undefined };
    lifeEd.setDraft((d) => ({ ...d, numbers: { ...d.numbers, waterLiters: next } }));
    return { text: `Water: ${next} L in your entry`, undo: () => lifeEd.setDraft((d) => ({ ...d, numbers: { ...d.numbers, waterLiters: before } })) };
  };
  const quickSleep = (hours: number): QuickResult | null => {
    const before = lifeEd.draft.numbers.sleepHours;
    lifeEd.setDraft((d) => ({ ...d, numbers: { ...d.numbers, sleepHours: String(hours) } }));
    return { text: `Time asleep: ${formatHours(hours)} in your entry`, undo: () => lifeEd.setDraft((d) => ({ ...d, numbers: { ...d.numbers, sleepHours: before } })) };
  };
  const quickMood = (value: number): QuickResult | null => {
    const before = journalEd.draft.mood;
    journalEd.patch({ mood: value });
    return { text: `Mood: ${["", "Drained", "Low", "Steady", "Good", "In flow"][value]} in your entry`, undo: () => journalEd.patch({ mood: before }) };
  };
  const quickHabit = (habitId: string): QuickResult | null => {
    const name = habits.find((h) => h.id === habitId)?.name ?? "Habit";
    onHabitToggle(habitId, true);
    return { text: `${name}: checked in, in your entry`, undo: () => onHabitToggle(habitId, false) };
  };

  /* ── answering a question ───────────────────────────────────── */

  const answer = useCallback(
    (q: ReconcileQuestion, option: ReconcileQuestion["options"][number]) => {
      const r = option.resolution;
      switch (r.kind) {
        case "study":
          journalEd.patch({ blocks: withSubjectRows(journalEd.draft.blocks, r.subjectId, r.rows) });
          break;
        case "rating":
          journalEd.patch({ [r.key]: r.value } as Partial<JournalEntry>);
          break;
        case "life-number":
          lifeEd.setDraft((d) => ({ ...d, numbers: { ...d.numbers, [r.key]: r.value } }));
          break;
        case "life-night":
          lifeEd.setDraft((d) => ({ ...d, bedtime: r.night.bedtime, wakeTime: r.night.wakeTime, sleepQuality: r.night.sleepQuality, numbers: { ...d.numbers, sleepHours: r.night.sleepHours } }));
          break;
        case "life-text":
          lifeEd.setDraft((d) => ({ ...d, [r.field]: r.value }));
          break;
        case "goal":
          setGoalDrafts((all) => {
            const next = { ...all };
            const cur: GoalDraft = { ...(next[r.goalId] ?? {}), ...(r.set ?? {}) };
            for (const k of r.drop ?? []) delete cur[k];
            if (r.milestone) {
              const m = { ...(cur.milestones ?? {}) };
              if (r.milestone.want === null) delete m[r.milestone.id];
              else m[r.milestone.id] = r.milestone.want;
              cur.milestones = m;
            }
            if (Object.keys(cur).length) next[r.goalId] = cur;
            else delete next[r.goalId];
            return next;
          });
          break;
        case "habit":
          setHabitDrafts((all) => {
            const next = { ...all };
            if (r.want === null) delete next[r.habitId];
            else next[r.habitId] = r.want;
            return next;
          });
          break;
        case "weekly": {
          const rest = journalEd.weeklyTargets.filter((i) => !(i.planId === r.planId && i.itemId === r.itemId));
          journalEd.setWeeklyTargets(r.intent ? [...rest, r.intent] : rest);
          break;
        }
        case "none":
          break;
      }
      setQuestions((all) => all.filter((x) => x.id !== q.id));
    },
    [journalEd, lifeEd],
  );

  /* ── Finish my entry ────────────────────────────────────────── */

  const canFinish = (anyDirty || waitingForStorage) && !openQuestions.length;

  const saveAll = useCallback(async () => {
    if (savingRef.current || (!anyDirty && !waitingForStorage)) return;
    if (openQuestions.length) {
      go("review");
      return;
    }
    if (journalEd.uploading) {
      toast({ title: "Files are still uploading", description: "Finish once they've uploaded.", tone: "error" });
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const s = () => useChronicle.getState();
    const before = progressBefore();
    const results: SaveOutcome["results"] = {};
    const goalErrors: Record<string, string> = {};
    let journalSaved = false;
    let streak: number | null = null;

    try {
      if (waitingForStorage) useChronicle.setState({});
      if (anyDirty) persistRef.current();
      // 1. The journal entry, with its goal links, files, topics and revisions.
      if (dirty.day) {
        try {
          if (!journalEd.entryDirty) {
            s().completeWeeklyTargets(date, journalEd.weeklyTargets);
            results.day = { ok: true };
          } else {
            const prepared = prepareJournalEntry({ ...journalEd.draft, date }, today);
            if (!prepared.entry) throw new Error(prepared.error);
            const latest = s().journal.find((j) => j.date === date) ?? null;
            if (!sameRecord(latest, baseRef.current.journal)) {
              const ok = await confirm({
                title: "This day's entry changed elsewhere",
                description: `${formatDate(date)} was updated on another device, a tab or by Echo after you started, in a way that couldn't be combined with your edits. Saving replaces that version with yours.`,
                confirmLabel: "Save mine",
                cancelLabel: "Not now",
              });
              if (!ok) throw new Error("Not saved, so the other version stays. Review the entry and save again.");
            }
            const committed = commitJournalEntry(journalEd, prepared.entry, { isEdit: Boolean(latest) });
            if (committed.celebration) streak = committed.celebration.streak;
            journalSaved = true;
            results.day = { ok: true };
          }
        } catch (e) {
          results.day = { ok: false, message: message(e) };
          journalEd.setError(message(e));
        }
      }

      // 2. The life entry. It mirrors bedtime and wake-up onto the journal, so it goes second.
      if (dirty.life) {
        try {
          lifeEd.setTouched(true);
          const latest = s().lifeLog.find((l) => l.date === date) ?? null;
          const { entry, errors } = entryFromDraft(lifeEd.draft, today, latest ?? undefined);
          if (Object.keys(errors).length) throw new Error("Some readings need fixing. They're marked in Life.");
          if (!sameRecord(latest, baseRef.current.life)) {
            const ok = await confirm({
              title: "This day's readings changed elsewhere",
              description: `${formatDate(date)} was updated on another device, a tab or by Echo after you started, in a way that couldn't be combined with your edits. Saving replaces those readings with yours.`,
              confirmLabel: "Save mine",
              cancelLabel: "Not now",
            });
            if (!ok) throw new Error("Not saved, so the other readings stay. Review them and save again.");
          }
          if (entry) s().upsertLifeEntry(entry);
          else if (latest) s().deleteLifeEntry(date);
          results.life = { ok: true };
        } catch (e) {
          results.life = { ok: false, message: message(e) };
        }
      }

      // 3. Goals: each update goes to the original goal.
      if (dirty.goals) {
        const doneIds: string[] = [];
        for (const id of goalIdsChanged) {
          try {
            applyGoalDraft(s, id, goalDrafts[id], date);
            doneIds.push(id);
          } catch (e) {
            goalErrors[id] = message(e);
          }
        }
        if (doneIds.length)
          setGoalDrafts((d) => {
            const next = { ...d };
            for (const id of doneIds) delete next[id];
            return next;
          });
        if (linkDiff.length && !journalSaved) {
          if (s().journal.some((j) => j.date === date)) applyGoalLinks(s, journalEd.goalIds, date);
          else goalErrors.__links = "Goal links need a Daily Journal entry for this day. Add to Daily Journal and they'll be linked.";
        }
        const failures = Object.keys(goalErrors).length;
        results.goals = failures ? { ok: false, message: `${failures === 1 ? "One update" : `${failures} updates`} didn't save.` } : { ok: true };
      }

      // 4. Manual check-ins. Connected habits read the records saved above.
      if (dirty.habit) {
        try {
          applyHabitDrafts(s, habitDrafts, date);
          setHabitDrafts({});
          results.habit = { ok: true };
        } catch (e) {
          results.habit = { ok: false, message: message(e) };
        }
      }

      // Saved sections now show what was saved; failed ones keep their edits.
      const after = s();
      if (results.day?.ok) {
        const fresh = after.journal.find((j) => j.date === date) ?? null;
        baseRef.current.journal = fresh;
        resetJournal(fresh ?? emptyEntry(date));
      }
      if (results.life?.ok) {
        baseRef.current.life = after.lifeLog.find((l) => l.date === date) ?? null;
        loadLife(date);
      }
      baseLinksRef.current = linkedGoalIds(after.goals, date);
      if (results.day?.ok && results.life?.ok !== false) setEchoChanged(false);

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
      }
      const failedList = list.filter(([, r]) => !r.ok).map(([k, r]) => ({ section: k, name: LABEL[k], message: r.message ?? "It didn't save." }));
      const moved = progressSince(before, date, today);
      setDone({
        saved: list.filter(([, r]) => r.ok).map(([k]) => LABEL[k]),
        failed: failedList,
        cloud,
        progress: [...(moved.lines ?? []), ...(moved.more ? [`and ${moved.more} more`] : [])],
        streak,
        echo: echoSaved.filter((x) => x.date === date).length,
      });
      if (!failedList.length && cloud !== "memory") {
        // Everything is saved: nothing is left as a draft for this day.
        writeDraft(accountId, date, null);
        setRestored(false);
      }
      setView("done");
      toTop();
      // A review Echo has open was worked out on the records before this save: it's worked out again on them now.
      if (echoState?.voice.state === "proposed" && echoState.save?.phase !== "saving") void echoHandle?.controller.interpret();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [anyDirty, waitingForStorage, openQuestions, go, journalEd, lifeEd, dirty.day, dirty.life, dirty.goals, dirty.habit, date, today, confirm, goalIdsChanged, goalDrafts, linkDiff, habitDrafts, resetJournal, loadLife, mode, flush, toast, accountId, echoSaved, echoState, echoHandle]);

  /** From Done: the category that didn't save, with its edits and what went wrong, so finishing again saves only it. */
  const retry = useCallback(
    (section?: CaptureSection) => {
      if (section) go(section);
      else setView(anyDirty ? "review" : "overview");
    },
    [anyDirty, go],
  );

  const discardAll = useCallback(async () => {
    const ok = await confirm({
      title: `Discard unsaved changes for ${formatDate(date)}?`,
      description: "Every category goes back to what's saved. Files uploaded in this edit are removed.",
      confirmLabel: "Discard",
      tone: "danger",
    });
    if (!ok) return;
    journalEd.discardUploads(new Set());
    writeDraft(accountId, date, null);
    loadDay(date, false);
  }, [confirm, date, journalEd, accountId, loadDay]);

  // Ctrl/⌘ + S saves straight away, as in any editor: the direct path for someone who knows what they entered.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveAll();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveAll]);

  // 1–4 open the categories, as long as you aren't typing and the key was pressed in Your day.
  useEffect(() => {
    if (view === "echo" || view === "review" || view === "done") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const dialog = scrollTop.current?.closest('[role="dialog"]');
      if (!dialog || !t || !(t === dialog || dialog.contains(t))) return;
      const n = Number(e.key);
      if (n >= 1 && n <= sections.length) {
        e.preventDefault();
        go(sections[n - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, sections, go]);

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

  const requestClose = useCallback(async () => {
    if (savingRef.current) return;
    const echoWords = echoState && echoState.voice.utterance && !echoState.voice.utterance.applied && echoState.voice.utterance.transcript.trim();
    if (anyDirty || waitingForStorage || journalEd.uploading) {
      const ok = await confirm({
        title: "Close without saving?",
        description: journalEd.uploading
          ? "Files are still uploading. Closing stops them; everything else stays as a draft."
          : waitingForStorage
            ? "Your changes could only be held in this open page. Try saving again before closing."
            : `Your changes for ${formatDate(date)} stay as a draft. The dock will say Continue entry until you finish or discard them.`,
        confirmLabel: "Close",
        cancelLabel: "Keep editing",
      });
      if (!ok) return;
      persistRef.current();
    } else if (echoWords && view === "echo") {
      // Echo's words wait in this tab's memory: say so, once, rather than closing over them silently.
      toast({ title: "Echo kept your words", description: "They're waiting in Echo until you review, save or clear them. They aren't kept after a reload." });
    }
    onClose();
  }, [anyDirty, waitingForStorage, journalEd.uploading, confirm, date, onClose, echoState, view, toast]);

  /* ── the review ─────────────────────────────────────────────── */

  const subjectName = useCallback((id: string) => subjects.find((x) => x.id === id)?.name ?? "A subject", [subjects]);
  const reviewGroups = useMemo<ReviewGroup[]>(() => {
    if (view !== "review") return [];
    const out: ReviewGroup[] = [];
    const base = toDraft(savedEntry ?? { ...emptyEntry(date), blocks: [] });
    const weekly = journalEd.weeklyTargets.map((w) => ({ ...w, title: plans.find((p) => p.id === w.planId)?.items?.find((i) => i.id === w.itemId)?.title ?? "A weekly target" }));
    const prepared = journalEd.entryDirty ? prepareJournalEntry({ ...journalEd.draft, date }, today) : null;
    const linksNow = new Set(linkedGoalIds(goals, date));
    const linksWant = new Set(journalEd.goalIds);
    const added = [...linksWant].filter((id) => !linksNow.has(id)).map((id) => goals.find((g) => g.id === id)?.title ?? "A goal");
    const removed = [...linksNow].filter((id) => !linksWant.has(id)).map((id) => goals.find((g) => g.id === id)?.title ?? "A goal");
    out.push({
      section: "day",
      title: LABEL.day,
      icon: ICONS.day,
      lines: dirty.day || linkDiff.length ? journalLines({ base, draft: journalEd.draft, subjectName, weekly, links: { added, removed } }) : [],
      problem: prepared && !prepared.entry ? prepared.error : journalEd.error,
    });
    if (allowed.life) out.push({ section: "life", title: LABEL.life, icon: ICONS.life, lines: dirty.life ? lifeLines(lifeEd.base, lifeEd.draft) : [], problem: lifeEd.valid ? null : "Some readings need fixing before they can be saved." });
    if (allowed.goals) out.push({ section: "goals", title: LABEL.goals, icon: ICONS.goals, lines: goalLines(goals, Object.fromEntries(goalIdsChanged.map((id) => [id, goalDrafts[id]])), date) });
    if (allowed.habit) out.push({ section: "habit", title: LABEL.habit, icon: ICONS.habit, lines: habitLines(habits, habitDrafts, date) });
    return out;
  }, [view, savedEntry, date, journalEd, plans, goals, dirty.day, dirty.life, linkDiff.length, subjectName, today, allowed, lifeEd.base, lifeEd.draft, lifeEd.valid, goalIdsChanged, goalDrafts, habits, habitDrafts]);
  const connected = useMemo(() => {
    if (view !== "review") return [] as string[];
    const out: string[] = [];
    const before = new Map(savedHabitList.map((t) => [t.habit.id, t.done] as const));
    for (const t of habitList) {
      if (!isAutomatic(t.habit) || !t.done || before.get(t.habit.id)) continue;
      out.push(`${t.habit.name}: completes automatically from what you're saving.`);
    }
    const base = toDraft(savedEntry ?? { ...emptyEntry(date), blocks: [] });
    const newTopics = (journalEd.draft.completedTopics ?? []).filter((c) => c.topicId && !(base.completedTopics ?? []).some((b) => b.topicId === c.topicId)).length;
    if (newTopics) out.push(`Subject Progress: ${newTopics === 1 ? "a topic is" : `${newTopics} topics are`} marked as studied${journalEd.scheduleRevision ? ", and joined to your revision queue" : ""}.`);
    for (const line of combined) out.push(`Combined with Echo's save · ${line}`);
    return out;
  }, [view, savedHabitList, habitList, savedEntry, date, journalEd.draft.completedTopics, journalEd.scheduleRevision, combined]);
  const savedFacts = useMemo(() => {
    if (view !== "review") return [] as string[];
    const out: string[] = [];
    if (savedEntry) out.push(`Daily Journal: ${savedEntry.totalHours ? `${formatHours(savedEntry.totalHours)} of study` : "an entry"}`);
    if (allowed.life && lifeEd.saved) {
      const n = lifeRecorded(lifeEd.saved, tracked);
      if (n) out.push(`Life: ${n} ${n === 1 ? "reading" : "readings"}`);
    }
    if (allowed.goals) {
      const n = goals.filter((g) => goalUpdatedOn(g, date)).length;
      if (n) out.push(`Goals: ${n} updated`);
    }
    if (allowed.habit && habitSummary.due) {
      const saved = savedHabitList.filter((t) => t.done).length;
      if (saved) out.push(`Habits: ${saved} of ${savedHabitList.length} done`);
    }
    return out;
  }, [view, savedEntry, allowed, lifeEd.saved, tracked, goals, date, habitSummary.due, savedHabitList]);

  /* ── the sections ───────────────────────────────────────────── */

  const panel = (id: CaptureSection) => {
    const outlineEnabled = view === id && !saving;
    switch (id) {
      case "day":
        return (
          <div className="space-y-4">
            {journalEd.error && <Notice tone="danger">{journalEd.error}</Notice>}
            {journalEd.uploading && <Notice>Waiting for files to finish uploading…</Notice>}
            <JournalFields editor={journalEd} isEdit={Boolean(savedEntry)} variant="page" outlineEnabled={outlineEnabled} />
          </div>
        );
      case "life":
        return (
          <div className="space-y-4">
            {lifeEd.touched && !lifeEd.valid && <Notice tone="danger">Fix the highlighted fields to save.</Notice>}
            {outcome?.results.life && !outcome.results.life.ok && dirty.life && lifeEd.valid && <Notice tone="danger">{outcome.results.life.message}</Notice>}
            <LifeFields editor={lifeEd} onChooseFields={() => setFieldsOpen(true)} variant="page" outlineEnabled={outlineEnabled} />
          </div>
        );
      case "goals":
        return (
          <GoalsTab
            date={date}
            drafts={goalDrafts}
            onDraft={onGoalDraft}
            links={journalEd.goalIds}
            onLinks={setGoalIds}
            canLink={Boolean(savedEntry) || journalEd.entryDirty}
            errors={outcome?.goalErrors ?? {}}
            onRecord={go}
            outlineEnabled={outlineEnabled}
          />
        );
      case "habit":
        return (
          <HabitTab
            date={date}
            list={habitList}
            summary={habitSummary}
            saved={habits}
            drafts={habitDrafts}
            onToggle={onHabitToggle}
            hasHabits={habits.some((h: Habit) => !h.archived)}
            previewing={journalEd.dirty || lifeEd.dirty}
            onRecord={(source) => go(source === "life" ? "life" : "day")}
            isToday={date === today}
            outlineEnabled={outlineEnabled}
          />
        );
    }
  };

  const isToday = date === today;
  const sectionView = view !== "overview" && view !== "echo" && view !== "review" && view !== "done" ? view : null;

  /* ── the chrome ─────────────────────────────────────────────── */

  const statusText = saving
    ? "Saving…"
    : openQuestions.length
      ? `${openQuestions.length === 1 ? "A choice" : `${openQuestions.length} choices`} to make before you finish`
      : anyDirty
        ? `Not saved yet: ${sections.filter((s) => dirty[s]).map((s) => LABEL[s]).join(", ")}`
        : "Nothing unsaved";

  const footer =
    view === "echo" ? undefined : view === "done" ? (
      <>
        <p className="mr-auto hidden text-[0.76rem] text-paper/55 sm:block">You can come back to this day at any time.</p>
        {/* On a phone: the two ways on share a row, and Done has the whole row under them. */}
        <Button variant="ghost" onClick={() => go("overview")} data-testid="day-continue" className="max-sm:flex-1">
          Continue editing
        </Button>
        {savedEntry && (
          <Button
            variant="outline"
            onClick={() => {
              // Going to the day's page closes Your day by itself (capture-provider.tsx closes it on a new page).
              // Closing first would step back in history, and that step would undo this navigation.
              const href = `/journal/${date}`;
              beginRouteTransition(href);
              router.push(href);
            }}
            data-testid="day-view"
            className="max-sm:flex-1"
          >
            View my day
          </Button>
        )}
        <Button onClick={onClose} data-testid="day-done-button" className="max-sm:w-full">
          <Check className="h-4 w-4" aria-hidden /> Done
        </Button>
      </>
    ) : view === "review" ? (
      <>
        <p className="mr-auto hidden min-w-0 truncate text-[0.76rem] text-paper/55 sm:block">{openQuestions.length ? "Make the choices above, then finish." : "Ctrl + S also finishes"}</p>
        <Button variant="ghost" onClick={() => go("overview")} disabled={saving}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </Button>
        <Button onClick={() => void saveAll()} disabled={!canFinish || saving} aria-busy={saving} data-testid="day-finish">
          {saving ? <ThreeBody size="inline" tone="current" /> : <Check className="h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Finish my entry"}
        </Button>
      </>
    ) : (
      <>
        <p className={cn("mr-auto hidden min-w-0 truncate text-[0.76rem] sm:block", anyDirty || openQuestions.length ? "text-accent" : "text-paper/55")} data-testid="day-unsaved">
          {statusText}
        </p>
        {anyDirty && (
          <Button variant="ghost" onClick={() => void discardAll()} disabled={saving} className="hidden sm:inline-flex">
            Discard
          </Button>
        )}
        <Button variant="ghost" onClick={() => void requestClose()} disabled={saving}>
          Close
        </Button>
        <Button onClick={() => go("review")} disabled={(!anyDirty && !waitingForStorage) || saving} data-testid="day-review-button">
          <Sparkles className="h-4 w-4" aria-hidden /> {"Review & finish"}
        </Button>
      </>
    );

  return (
    <>
      <TrackedFieldsDialog open={fieldsOpen} onClose={() => setFieldsOpen(false)} />
      <Modal
        open
        onClose={() => void requestClose()}
        ariaLabel="Your day"
        returnFocus={returnFocus}
        className="capture-dialog h-full sm:h-[min(56rem,100%)] sm:max-w-5xl"
        bodyClassName="flex min-h-0 flex-1 flex-col"
        footer={footer}
      >
        <div ref={scrollTop} className={cn(styles.shell, view === "echo" && "h-full")} data-testid="your-day" data-view={view} data-day={date}>
          <header className={styles.header}>
            <div className={styles.brand}>
              <span className={styles.mark} aria-hidden>
                <NotebookPen className="h-[1.15rem] w-[1.15rem]" />
              </span>
              <div className="min-w-0">
                <p className={styles.eyebrow}>Daily Capture</p>
                <h2 className={styles.title}>Your day</h2>
              </div>
            </div>
            <div className={styles.tools}>
              <LearnButton id="daily-capture" />
              <button type="button" className={styles.round} onClick={() => void requestClose()} aria-label="Close" disabled={saving}>
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className={styles.dateRow}>
              <button type="button" className={styles.dateChip} aria-expanded={dateOpen} aria-controls="day-dates" onClick={() => setDateOpen((o) => !o)} disabled={saving} data-testid="day-date">
                <CalendarDays className="h-4 w-4 text-accent" aria-hidden />
                <span className={styles.dateWhen}>{isToday ? "Today" : date === shiftDay(today, -1) ? "Yesterday" : format(new Date(`${date}T00:00:00`), "EEEE")}</span>
                <span className="text-paper/70">{format(new Date(`${date}T00:00:00`), wide ? "d MMMM yyyy" : "d MMM")}</span>
                <span className="sr-only">. Change the day</span>
                <ChevronDown className={cn(styles.dateChevron, "h-3.5 w-3.5 text-paper/50")} aria-hidden />
              </button>
              {!isToday && (
                <button type="button" onClick={() => changeDate(today)} className="text-[0.78rem] font-semibold text-accent hover:underline" disabled={saving}>
                  Back to today
                </button>
              )}
              <SaveStatus saving={saving} anyDirty={anyDirty} outcome={outcome} mode={mode} sync={sync} onRetry={() => (anyDirty || waitingForStorage ? void saveAll() : syncNow())} />
            </div>
            <AnimatePresence initial={false}>
              {dateOpen && (
                <motion.div
                  id="day-dates"
                  key="dates"
                  className={cn(styles.datePanel, "overflow-hidden")}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  <WeekStrip
                    date={date}
                    today={today}
                    logged={loggedDays}
                    waiting={waitingDays}
                    onPick={(d) => {
                      changeDate(d);
                      setDateOpen(false);
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </header>

          {view === "echo" ? (
            <div className="flex min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
              {echoHandle ? (
                <Suspense fallback={<LoadingEcho />}>
                  <EchoPane handle={echoHandle} day={date} today={today} onBack={() => go("overview")} manualNote={manualNote} />
                </Suspense>
              ) : (
                <LoadingEcho />
              )}
            </div>
          ) : (
            <div className={styles.body}>
              {/* Notes about this day's drafts, above whatever view is open. */}
              {restored && anyDirty && view !== "done" && (
                <Notice
                  testId="day-continue-notice"
                  action={
                    <button type="button" onClick={() => void discardAll()} className="font-semibold text-accent hover:underline">
                      Discard it
                    </button>
                  }
                >
                  <span className="font-semibold text-paper">Continue your entry.</span> What you entered earlier for {isToday ? "today" : dayName(date)} is back, just as you left it.
                </Notice>
              )}
              {otherDrafts.length > 0 && view === "overview" && (
                <Notice>
                  Also unfinished:{" "}
                  {otherDrafts.slice(0, 3).map((d, i) => (
                    <span key={d}>
                      {i > 0 && ", "}
                      <button type="button" onClick={() => changeDate(d)} className="font-semibold text-accent hover:underline">
                        {shortDay(d)}
                      </button>
                    </span>
                  ))}
                  {otherDrafts.length > 3 && ` and ${otherDrafts.length - 3} more`}.
                </Notice>
              )}
              {echoChanged && anyDirty && view !== "done" && (
                <Notice testId="day-echo-changed">
                  This day changed after you started (from Echo, another tab or another device), in a way that couldn&apos;t be combined with your edits. Finishing will ask before replacing anything.
                </Notice>
              )}

              {/* The overview, the review and the end crossfade; a category appears at once in their place
                  (it's kept mounted below), so nothing of the overview lingers over it. */}
              <AnimatePresence mode="wait" initial={false} custom={Boolean(sectionView)}>
                {!sectionView && (
                <motion.div
                  key={view}
                  custom={Boolean(sectionView)}
                  variants={reduceMotion ? VIEW_MOTION_STILL : VIEW_MOTION}
                  initial="enter"
                  animate="shown"
                  exit="leave"
                >
                  {view === "overview" && (
                    <div data-testid="day-overview">
                      <Ask
                        title={isToday ? "What did you do today?" : `What did you do on ${format(new Date(`${date}T00:00:00`), "EEEE")}?`}
                        lede={echo.embeddable ? "Speak, type or enter your progress manually." : "Enter your progress yourself, or log something in one tap."}
                      />
                      {/* Project LUMEN: on the very first open, a quiet offer of the lesson, inside Your day. */}
                      <FormLearningOffer form="daily-capture" className="mb-4" />
                      <Questions questions={openQuestions} onAnswer={answer} />
                      <EchoSaved items={echoSaved.filter((x) => x.date === date)} />
                      {echo.embeddable && (
                        <EchoHero
                          state={heroState}
                          voice={echoInputs.voice && echo.offer.voice}
                          typed={echoInputs.typed}
                          unavailable={echoUnavailable}
                          onSpeak={() => startEcho("voice")}
                          onType={() => startEcho("typed")}
                          resume={echoWaiting}
                        />
                      )}
                      {/* Then the day part by part, and last the few things logged in one tap. */}
                      <Categories views={categories} onOpen={go} withEcho={echo.embeddable} />
                      <QuickLog
                        offers={offers}
                        subjects={subjects.map((x) => ({ id: x.id, name: x.name }))}
                        subjectId={studySubject}
                        onSubject={setQuickSubject}
                        habits={manualOpen}
                        onStudy={quickStudy}
                        onWater={quickWater}
                        onSleep={quickSleep}
                        onMood={quickMood}
                        onHabit={quickHabit}
                        mood={journalEd.draft.mood}
                      />
                    </div>
                  )}
                  {view === "review" && (
                    <ReviewView groups={reviewGroups} connected={connected} echoSaved={echoSaved.filter((x) => x.date === date)} questions={openQuestions} onAnswer={answer} onEdit={go} saved={savedFacts} />
                  )}
                  {view === "done" && done && <DoneView summary={done} onRetry={retry} />}
                </motion.div>
                )}
              </AnimatePresence>

              {/* One tab bar for the four categories, kept across them, so the arrow keys move focus to the tab they select. */}
              {sectionView && <SectionBar sections={sections} current={sectionView} tone={tone} onSelect={go} onBack={() => go("overview")} />}

              {/* The categories stay mounted once opened, so moving between them keeps every edit and every open card. */}
              {sections.map((s) =>
                visited.has(s) ? (
                  <div key={s} role="tabpanel" id={`capture-panel-${s}`} aria-labelledby={`capture-tab-${s}`} hidden={sectionView !== s} data-testid={`day-section-${s}`}>
                    <div className={styles.sectionLead}>
                      <h3 className={styles.sectionLeadTitle}>{CATEGORY_COPY[s].name}</h3>
                      <p className={styles.sectionLeadText}>
                        {CATEGORY_COPY[s].tagline}
                        {s === "life" ? " · " : null}
                        {s === "life" && (
                          <Link href="/wellbeing" className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline">
                            My Health <ArrowUpRight className="h-3 w-3" aria-hidden />
                          </Link>
                        )}
                      </p>
                    </div>
                    {panel(s)}
                  </div>
                ) : null,
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

function LoadingEcho() {
  return (
    <div className="grid flex-1 place-items-center py-16">
      <LoadingState scope="inline" size="standard" delay srLabel="Opening Echo" />
    </div>
  );
}

/** The four categories as tabs, with where each stands, and the way back to the overview. */
function SectionBar({
  sections,
  current,
  tone,
  onSelect,
  onBack,
}: {
  sections: CaptureSection[];
  current: CaptureSection;
  tone: Record<CaptureSection, CategoryView["tone"]>;
  onSelect: (s: CaptureSection) => void;
  onBack: () => void;
}) {
  const refs = useRef<Partial<Record<CaptureSection, HTMLButtonElement | null>>>({});
  function onKeyDown(e: React.KeyboardEvent) {
    const i = sections.indexOf(current);
    const n = e.key === "ArrowRight" ? (i + 1) % sections.length : e.key === "ArrowLeft" ? (i + sections.length - 1) % sections.length : e.key === "Home" ? 0 : e.key === "End" ? sections.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    onSelect(sections[n]);
    refs.current[sections[n]]?.focus();
  }
  return (
    <div className={styles.sectionBar}>
      <button type="button" className={styles.back} onClick={onBack} data-testid="day-back">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Your day
      </button>
      <div role="tablist" aria-label="Your day's categories" className={styles.segments} style={{ ["--count" as string]: sections.length }} onKeyDown={onKeyDown}>
        {sections.map((s, i) => {
          const Icon = CATEGORY_ICON[s];
          return (
            <button
              key={s}
              ref={(el) => {
                refs.current[s] = el;
              }}
              type="button"
              role="tab"
              id={`capture-tab-${s}`}
              aria-selected={current === s}
              aria-controls={`capture-panel-${s}`}
              aria-keyshortcuts={String(i + 1)}
              tabIndex={current === s ? 0 : -1}
              className={styles.segment}
              aria-label={s === "day" ? LABEL[s] : undefined}
              data-tone={tone[s]}
              onClick={() => onSelect(s)}
            >
              <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />
              <span className={styles.dot} aria-hidden />
              {/* On a phone the four share one row: "Journal" there, its full name to a screen reader everywhere. */}
              {s === "day" ? (
                <span>
                  <span className="sm:hidden">Journal</span>
                  <span className="max-sm:hidden">{LABEL[s]}</span>
                </span>
              ) : (
                <span>{LABEL[s]}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SaveStatus({
  saving,
  anyDirty,
  outcome,
  mode,
  sync,
  onRetry,
}: {
  saving: boolean;
  anyDirty: boolean;
  outcome: SaveOutcome | null;
  mode: string;
  sync: ReturnType<typeof useSyncStatus>["sync"];
  onRetry: () => void;
}) {
  let tone = "text-paper/60";
  let icon: React.ReactNode = <Check className="h-3.5 w-3.5" aria-hidden />;
  let text: React.ReactNode;
  let retry = false;
  const failures = outcome ? (Object.entries(outcome.results) as [CaptureSection, SectionResult][]).filter(([, r]) => !r.ok) : [];

  if (saving) {
    icon = null;
    text = "Saving…";
  } else if (outcome?.cloud === "memory") {
    tone = "text-danger";
    icon = <AlertTriangle className="h-3.5 w-3.5" aria-hidden />;
    text = "Couldn’t save to this device or account";
    retry = true;
  } else if (failures.length && anyDirty) {
    tone = "text-danger";
    icon = <AlertTriangle className="h-3.5 w-3.5" aria-hidden />;
    text = `Partly saved: ${failures.map(([k]) => LABEL[k]).join(", ")} ${failures.length === 1 ? "needs" : "need"} another look`;
  } else if (anyDirty) {
    tone = "text-accent";
    icon = <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />;
    text = "Not saved yet";
  } else if (outcome) {
    const time = format(outcome.at, "HH:mm");
    const offline = sync.status === "offline" || sync.status === "error";
    if (mode !== "cloud") text = `Saved at ${time} on this device`;
    else if (outcome.cloud === "synced" && !sync.pending) text = `Saved at ${time} · synced`;
    else if (offline) {
      tone = "text-warning";
      icon = <CloudOff className="h-3.5 w-3.5" aria-hidden />;
      text = `Saved at ${time} on this device · syncs when you're back online`;
      retry = true;
    } else {
      icon = <ThreeBody size="inline" />;
      text = `Saved at ${time} · syncing…`;
    }
    if (tone === "text-paper/60" && !offline) tone = "text-positive";
  } else {
    // Nothing edited and nothing saved yet in this sitting: there's nothing to report.
    icon = null;
    text = null;
  }

  return (
    <p className={cn(styles.statusLine, tone)} role="status" aria-live="polite" data-testid="day-save-status">
      {icon}
      <span>{text}</span>
      {retry && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
          <RotateCcw className="h-3 w-3" aria-hidden /> Retry
        </button>
      )}
    </p>
  );
}

/** Seven days around the one shown, each marked when it's logged or has unsaved edits, and the date field. */
function WeekStrip({
  date,
  today,
  logged,
  waiting,
  onPick,
}: {
  date: ISODate;
  today: ISODate;
  logged: Set<ISODate>;
  waiting: Set<ISODate>;
  onPick: (d: ISODate) => void;
}) {
  const end = shiftDay(date, 3) < today ? shiftDay(date, 3) : today;
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(end, i - 6));
  // Today reads "Today" from 640px and its weekday below (the `sm:` classes).
  const wide = useMatchMedia("(min-width: 640px)");
  const arrow = "grid min-h-11 w-8 shrink-0 place-items-center rounded-lg text-paper/60 hover:bg-paper/[0.05] hover:text-paper disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" data-testid="day-week">
      <div className="flex min-w-0 items-center gap-1">
        <button type="button" onClick={() => onPick(shiftDay(date, -1))} aria-label="Previous day" className={arrow}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="grid min-w-0 flex-1 grid-cols-7 gap-1">
          {days.map((d) => {
            const on = d === date;
            const day = new Date(`${d}T00:00:00`);
            const state = waiting.has(d) ? ", unsaved changes" : logged.has(d) ? ", logged" : "";
            // The name begins with what the button shows ("Wed 25"), so voice
            // control and screen readers agree with the eye (WCAG 2.5.3).
            const shown = d === today && wide ? "Today" : format(day, "EEE");
            const name = `${shown} ${format(day, "d MMMM yyyy")}${d === today && !wide ? ", today" : ""}${state}`;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onPick(d)}
                aria-pressed={on}
                aria-label={name}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-0.5 rounded-xl py-1.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  on ? "bg-accent text-accent-fg shadow-accent" : "text-paper/75 hover:bg-paper/[0.05] hover:text-paper",
                )}
              >
                <span className={cn("text-[0.6rem] font-semibold uppercase tracking-[0.08em]", on ? "opacity-85" : "text-paper/45")}>
                  {d === today ? (
                    <>
                      <span className="sm:hidden">{format(day, "EEE")}</span>
                      <span className="hidden sm:inline">Today</span>
                    </>
                  ) : (
                    format(day, "EEE")
                  )}
                </span>
                {/* A space, so the text reads "Wed 25" rather than "Wed25" (the column ignores it). */}{" "}
                <span className="tabular text-[0.94rem] font-semibold leading-tight">{format(day, "d")}</span>
                <span
                  className={cn("h-1.5 w-1.5 rounded-full", waiting.has(d) ? "bg-warning" : logged.has(d) ? (on ? "bg-accent-fg" : "bg-positive") : "bg-transparent")}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => onPick(shiftDay(date, 1))} disabled={date >= today} aria-label="Next day" className={arrow}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs font-medium text-paper/65">
        <span className="shrink-0">Date</span>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => {
            if (e.target.value) onPick(parseCaptureDate(e.target.value, today));
          }}
          className="field min-h-10 min-w-0 rounded-lg border border-line px-2 py-1.5 text-sm text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </label>
      <p className="text-[0.7rem] text-paper/50 sm:col-span-2">
        <span className="mr-3 inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden /> Logged
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden /> Unfinished entry
        </span>
      </p>
    </div>
  );
}

function Notice({ children, tone, action, testId }: { children: React.ReactNode; tone?: "danger"; action?: React.ReactNode; testId?: string }) {
  return (
    <div
      className={cn(
        "mb-3 flex flex-wrap items-start gap-x-3 gap-y-1 rounded-xl border px-3.5 py-2.5 text-[0.8rem]",
        tone === "danger" ? "border-danger/35 bg-danger/10 text-paper/85" : "border-line bg-paper/[0.03] text-paper/70",
      )}
      role={tone === "danger" ? "alert" : undefined}
      data-testid={testId}
    >
      {tone === "danger" && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" aria-hidden />}
      <p className="min-w-0 flex-1">{children}</p>
      {action}
    </div>
  );
}
