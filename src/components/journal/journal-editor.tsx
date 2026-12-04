"use client";

import { useCallback, useMemo, useState } from "react";
import { Plus, Minus, Trash2, Sunrise, Moon, ChevronDown, AlertTriangle, Target, Check, GraduationCap, BookOpenCheck, PenLine, Paperclip, RotateCcw, Smile } from "lucide-react";
import type { Goal, ISODate, JournalEntry, StudyBlock, Subject } from "@/lib/types";
import { useChronicle, type JournalSaveResult } from "@/lib/store";
import { Field, Input, Textarea, Select, ListEditor } from "@/components/ui/form";
import { RadialProgress } from "@/components/ui/progress";
import { RevisionPicker } from "./revision-picker";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import { WeeklyTargets } from "./weekly-targets";
import { TopicPicker } from "./topic-picker";
import { AttachmentTray, type SessionFile } from "@/components/attachments/attachment-tray";
import { removeStoredPaths } from "@/lib/file-storage";
import { toDraft, mergeByKey } from "./constants";
import { prepareJournalDraft, recordedSleepFor, type PreparedJournalEntry } from "@/lib/journal-draft";
import { FeelingSliders } from "./feeling-sliders";
import { useEntryEditOutline } from "@/components/ui/entry-edit-outline";
import { round, formatHours, cn, toISODate, formatDate } from "@/lib/utils";
import { accomplishedStreak } from "@/lib/selectors";
import { formatClock, timeFormatOf } from "@/lib/sleep";

/**
 * The journal form, shared by the entry dialog (`composer.tsx`) and the Daily
 * Capture workspace. The editor hook holds a draft of one day; nothing reaches
 * the store until `commitJournalEntry` runs, which saves through the same
 * `saveJournalEntry` action either way.
 */

/** A titled block of the form. Light on chrome: a label, and the controls. */
function Section({
  className,
  title,
  aside,
  hint,
  children,
}: {
  className?: string;
  title: string;
  aside?: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("space-y-2.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[0.78rem] font-semibold tracking-snugg text-paper/80">{title}</h3>
        {aside && <span className="text-xs text-paper/55">{aside}</span>}
      </div>
      {hint && <p className="-mt-1.5 text-[0.7rem] text-paper/45">{hint}</p>}
      {children}
    </section>
  );
}

/* ── the page layout (Daily Capture) ───────────────────────────── */

/** The two things a day is mostly about: the sections that lead the form. */
function HeroCard({
  icon: Icon,
  title,
  hint,
  aside,
  children,
  className,
}: {
  icon: typeof Plus;
  title: string;
  hint: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0", className)}>
      <header className="mb-5 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent ring-1 ring-accent/20" aria-hidden>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[1.08rem] font-semibold tracking-snugg text-paper">{title}</h3>
            <p className="text-[0.76rem] text-paper/55">{hint}</p>
          </div>
        </div>
        {aside}
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/** Everything else: a quieter section with a small heading. */
function PlainCard({
  icon: Icon,
  title,
  aside,
  children,
  className,
}: {
  icon: typeof Plus;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0", className)}>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[0.88rem] font-semibold tracking-snugg text-paper">
          <Icon className="h-4 w-4 text-accent" aria-hidden /> {title}
        </h3>
        {aside && <span className="text-[0.72rem] text-paper/55">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

/** One part of the day's entry, in Daily Capture: a small step name, a heading and what it holds. */
function Part({ step, title, hint, children }: { step: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.5rem] border border-line bg-card p-4 shadow-soft sm:p-6" aria-label={title}>
      <header className="mb-5">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-accent">{step}</p>
        <h3 className="mt-1 text-[1.1rem] font-semibold tracking-snugg text-paper">{title}</h3>
        <p className="mt-0.5 text-[0.78rem] text-paper/60">{hint}</p>
      </header>
      {children}
    </section>
  );
}

/** Shades of the accent for each subject's share of the day, in row order. */
const SHADES = ["bg-accent", "bg-accent/70", "bg-accent/50", "bg-accent/35", "bg-accent/25", "bg-accent/15"];

/**
 * Hours by subject. Rows work as they always have (choose a subject, give
 * it hours, "Add a subject" for another row), with half-hour steps on each
 * row and the day shown against your daily target.
 */
function StudyCard({
  draft,
  patch,
  subjects,
  target,
  className,
  onStudySubject,
}: {
  draft: JournalEntry;
  patch: (p: Partial<JournalEntry>) => void;
  subjects: Subject[];
  target: number;
  className?: string;
  onStudySubject: (id: string) => void;
}) {
  const blocks = draft.blocks;
  const total = round(blocks.reduce((a, b) => a + (Number(b.hours) || 0), 0), 2);
  const counted = blocks.filter((b) => b.subjectId && Number(b.hours) > 0);

  const setBlock = (i: number, p: Partial<StudyBlock>) => {
    const next = [...blocks];
    next[i] = { ...next[i], ...p };
    patch({ blocks: next });
  };
  const step = (i: number, by: number) => setBlock(i, { hours: Math.min(24, Math.max(0, round((Number(blocks[i].hours) || 0) + by, 2))) });
  const pct = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : null;
  const left = target > 0 ? round(target - total, 2) : 0;

  return (
    <HeroCard
      className={className}
      icon={GraduationCap}
      title="Study"
      hint="What you studied today, and for how long."
      aside={
        pct != null ? (
          <RadialProgress
            value={pct}
            tone={pct >= 100 ? "positive" : "accent"}
            ariaLabel="Study hours against your daily target"
            size={58}
            stroke={5}
            label={<span className="tabular text-[0.72rem] font-semibold text-paper">{pct}%</span>}
          />
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <p className="tabular text-xl font-semibold leading-none tracking-[-0.03em] text-paper">{formatHours(total)}</p>
        <p className={cn("pb-1 text-[0.78rem]", total > 24 ? "font-semibold text-danger" : left <= 0 && target > 0 ? "font-semibold text-positive" : "text-paper/60")}>
          {total > 24
            ? "More than 24 hours. Check the rows below."
            : target > 0
              ? left > 0
                ? `${formatHours(left)} to your ${formatHours(target)} target`
                : `Daily target of ${formatHours(target)} reached`
              : `${counted.length} ${counted.length === 1 ? "subject" : "subjects"}`}
        </p>
      </div>

      {total > 0 && (
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-paper/[0.06]" aria-hidden>
          {blocks.map((b, i) =>
            Number(b.hours) > 0 && b.subjectId ? (
              <span key={i} className={cn("h-full transition-all duration-300", SHADES[i % SHADES.length])} style={{ width: `${(Number(b.hours) / Math.max(total, target || 0)) * 100}%` }} />
            ) : null,
          )}
        </div>
      )}

      <ul className="space-y-2" aria-label="Study by subject">
        {blocks.map((b, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className={cn("hidden h-2.5 w-2.5 shrink-0 rounded-full sm:block", b.subjectId ? SHADES[i % SHADES.length] : "bg-paper/20")} aria-hidden />
            <Select
              value={b.subjectId}
              aria-label={`Subject ${i + 1}`}
              onChange={(event) => {
                const subjectId = event.target.value;
                setBlock(i, { subjectId });
                onStudySubject(subjectId);
              }}
              className="min-w-0 flex-1 font-medium"
            >
              <option value="">Choose a subject…</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <div className="flex h-10 shrink-0 items-center rounded-xl border border-line bg-paper/[0.03]">
              <button type="button" onClick={() => step(i, -0.5)} aria-label={`Half an hour less for subject ${i + 1}`} className="grid h-full w-7 place-items-center rounded-l-xl text-paper/55 hover:text-paper sm:w-8">
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                max="24"
                aria-label={`Hours for subject ${i + 1}`}
                value={b.hours}
                onChange={(e) => setBlock(i, { hours: parseFloat(e.target.value) || 0 })}
                className="tabular h-full w-10 bg-transparent sm:w-11 text-center text-sm font-semibold text-paper outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="hidden pr-1 text-xs text-paper/45 sm:inline" aria-hidden>
                h
              </span>
              <button type="button" onClick={() => step(i, 0.5)} aria-label={`Half an hour more for subject ${i + 1}`} className="grid h-full w-7 place-items-center rounded-r-xl text-paper/55 hover:text-paper sm:w-8">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => patch({ blocks: blocks.filter((_, bi) => bi !== i) })}
              aria-label={`Remove subject ${i + 1}`}
              className="grid h-10 w-8 shrink-0 place-items-center rounded-xl text-paper/40 hover:bg-paper/[0.06] hover:text-paper sm:w-9"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => patch({ blocks: [...blocks, { subjectId: "", hours: 1 }] })}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
      >
        <Plus className="h-3.5 w-3.5" /> Add a subject
      </button>
    </HeroCard>
  );
}

// Wake-up and bedtime come from the morning check-in: see lib/journal-draft.ts.
export { recordedSleepFor };

export function linkedGoalIds(goals: Goal[], date: ISODate): string[] {
  return goals.filter((g) => g.journalDates?.includes(date)).map((g) => g.id);
}

function hasMore(d: JournalEntry): boolean {
  return Boolean(
    d.wins?.length ||
      d.failures?.length ||
      d.lessons?.length ||
      d.booksStudied?.length ||
      d.currentAffairs?.length ||
      d.mocksAttempted?.length ||
      d.tags?.length,
  );
}

/** Everything an unsaved edit holds, as plain data (kept as a draft across reloads). */
export interface JournalDraftSnapshot {
  draft: JournalEntry;
  sessionFiles: SessionFile[];
  replaced: Record<string, string>;
  goalIds: string[];
  scheduleRevision: boolean;
  weeklyTargets?: WeeklyTargetIntent[];
}

export interface JournalEditor {
  /** The entry the edit started from. */
  base: JournalEntry;
  draft: JournalEntry;
  patch: (p: Partial<JournalEntry>) => void;
  sessionFiles: SessionFile[];
  replaced: Record<string, string>;
  uploading: boolean;
  goalIds: string[];
  setGoalIds: React.Dispatch<React.SetStateAction<string[]>>;
  scheduleRevision: boolean;
  setScheduleRevision: (v: boolean) => void;
  weeklyTargets: WeeklyTargetIntent[];
  setWeeklyTargets: (changes: WeeklyTargetIntent[]) => void;
  entryDirty: boolean;
  more: boolean;
  setMore: React.Dispatch<React.SetStateAction<boolean>>;
  error: string | null;
  setError: (e: string | null) => void;
  /** The entry itself changed (goal links are reported separately). */
  dirty: boolean;
  reset: (initial: JournalEntry, restore?: JournalDraftSnapshot) => void;
  /**
   * Moves the edit onto a newer saved record (`base`) with `draft` as the
   * edit on top of it, keeping everything else the edit holds (its files,
   * goal links, weekly targets). Daily Capture uses it after Echo saves to
   * the same day (lib/project-one/reconcile.ts).
   */
  rebase: (base: JournalEntry, draft: JournalEntry) => void;
  snapshot: () => JournalDraftSnapshot;
  onBusyChange: (busy: boolean) => void;
  onSessionFile: (f: SessionFile) => void;
  onReplace: (from: string, to: string) => void;
  /** Deletes what this edit uploaded and isn't keeping. */
  discardUploads: (keep: Set<string>) => void;
}

export function useJournalEditor(initial: JournalEntry): JournalEditor {
  const [base, setBase] = useState<JournalEntry>(initial);
  const [draft, setDraft] = useState<JournalEntry>(() => toDraft(initial));
  const [sessionFiles, setSessionFiles] = useState<SessionFile[]>([]);
  const [replaced, setReplaced] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [goalIds, setGoalIds] = useState<string[]>(() => linkedGoalIds(useChronicle.getState().goals, initial.date));
  const [scheduleRevision, setScheduleRevision] = useState(true);
  const [weeklyTargets, setWeeklyTargets] = useState<WeeklyTargetIntent[]>([]);
  const [more, setMore] = useState(() => hasMore(initial));
  const [error, setError] = useState<string | null>(null);

  const patch = useCallback((p: Partial<JournalEntry>) => {
    setDraft((d) => ({ ...d, ...p }));
    setError(null);
  }, []);

  const reset = useCallback((next: JournalEntry, restore?: JournalDraftSnapshot) => {
    const d = restore?.draft ?? toDraft(next);
    setBase(next);
    setDraft(d);
    setSessionFiles(restore?.sessionFiles ?? []);
    setReplaced(restore?.replaced ?? {});
    setGoalIds(restore?.goalIds ?? linkedGoalIds(useChronicle.getState().goals, next.date));
    setScheduleRevision(restore?.scheduleRevision ?? true);
    setWeeklyTargets(restore?.weeklyTargets ?? []);
    setMore(hasMore(d));
    setError(null);
  }, []);

  const rebase = useCallback((nextBase: JournalEntry, next: JournalEntry) => {
    setBase(nextBase);
    setDraft(next);
    setError(null);
  }, []);

  const onBusyChange = useCallback((b: boolean) => setUploading(b), []);
  const onSessionFile = useCallback((f: SessionFile) => setSessionFiles((list) => [...list, f]), []);
  const onReplace = useCallback(
    (from: string, to: string) =>
      setReplaced((m) => {
        // A replacement of a replacement still traces back to the original.
        const origin = Object.entries(m).find(([, v]) => v === from)?.[0] ?? from;
        return { ...m, [origin]: to };
      }),
    [],
  );

  /** Uploaded this session but not kept: delete what this session created. */
  const discardUploads = useCallback(
    (keep: Set<string>) => {
      const stored = new Set(useChronicle.getState().files.map((f) => f.path));
      const paths = sessionFiles
        .filter((s) => s.created && !keep.has(s.record.id) && !stored.has(s.record.path))
        .map((s) => s.record.path);
      if (paths.length) void removeStoredPaths(paths);
    },
    [sessionFiles],
  );

  const baseJson = useMemo(() => JSON.stringify(toDraft(base)), [base]);
  const entryDirty = useMemo(() => JSON.stringify(draft) !== baseJson || sessionFiles.length > 0, [draft, baseJson, sessionFiles]);
  const dirty = entryDirty || weeklyTargets.length > 0;
  const snapshot = useCallback(
    () => ({ draft, sessionFiles, replaced, goalIds, scheduleRevision, weeklyTargets }),
    [draft, sessionFiles, replaced, goalIds, scheduleRevision, weeklyTargets],
  );

  return useMemo(
    () => ({
      base,
      draft,
      patch,
      sessionFiles,
      replaced,
      uploading,
      goalIds,
      setGoalIds,
      scheduleRevision,
      setScheduleRevision,
      weeklyTargets,
      setWeeklyTargets,
      entryDirty,
      more,
      setMore,
      error,
      setError,
      dirty,
      reset,
      rebase,
      snapshot,
      onBusyChange,
      onSessionFile,
      onReplace,
      discardUploads,
    }),
    [base, draft, patch, sessionFiles, replaced, uploading, goalIds, scheduleRevision, weeklyTargets, entryDirty, more, error, dirty, reset, rebase, snapshot, onBusyChange, onSessionFile, onReplace, discardUploads],
  );
}

/**
 * Checks the draft and builds the entry to save, or says what to fix. The
 * rules are `prepareJournalDraft` (lib/journal-draft.ts); this reads the
 * records they need from the store at save time.
 */
export function prepareJournalEntry(draft: JournalEntry, today: ISODate): PreparedJournalEntry {
  return prepareJournalDraft(draft, today, useChronicle.getState());
}

export interface JournalCelebration {
  date: ISODate;
  hours: number;
  streak: number;
  total: number;
}

/**
 * Saves a prepared entry with everything the day implies (files, goal links,
 * syllabus topics, revisions) and marks a first entry for the day accomplished.
 */
export function commitJournalEntry(
  editor: Pick<JournalEditor, "sessionFiles" | "replaced" | "goalIds" | "scheduleRevision" | "weeklyTargets" | "discardUploads">,
  entry: JournalEntry,
  opts: { previousDate?: ISODate; isEdit: boolean },
): { result: JournalSaveResult; celebration: JournalCelebration | null } {
  const s = useChronicle.getState();
  const kept = new Set(entry.fileIds ?? []);
  const result = s.saveJournalEntry({
    entry,
    previousDate: opts.previousDate,
    newFiles: editor.sessionFiles.filter((f) => kept.has(f.record.id)).map((f) => f.record),
    goalIds: editor.goalIds,
    scheduleRevision: editor.scheduleRevision,
    weeklyTargets: editor.weeklyTargets,
    replaced: editor.replaced,
  });
  editor.discardUploads(kept);
  let celebration: JournalCelebration | null = null;
  if (result.isNewDay && !opts.isEdit && s.markAccomplished(entry.date)) {
    // Read back rather than reusing an earlier copy, so the streak counts the day just added.
    const marked = useChronicle.getState().accomplished ?? [];
    celebration = { date: entry.date, hours: entry.totalHours, streak: accomplishedStreak(marked), total: marked.length };
  }
  return { result, celebration };
}

/**
 * The form itself. `dialog` is the single column the entry dialog has always
 * shown (History's composer, unchanged). `page` is Daily Capture's (Project
 * ONE): the same fields in the order a day is thought about, in four parts.
 * Essentials (study time by subject, topics completed, revision), then
 * Reflection (how the day felt, the highlight and notes), then Connected
 * progress (this week's targets and the goals the day served), then the
 * rest behind one labelled door: files, the morning check-in, wins,
 * setbacks, lessons, books, current affairs, mocks and tags. The date lives
 * in Daily Capture's own header.
 */
export function JournalFields({
  editor,
  isEdit,
  variant = "dialog",
  outlineEnabled = true,
}: {
  editor: JournalEditor;
  isEdit: boolean;
  variant?: "dialog" | "page";
  outlineEnabled?: boolean;
}) {
  const subjects = useChronicle((s) => s.subjects);
  const journal = useChronicle((s) => s.journal);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const goals = useChronicle((s) => s.goals);
  const profile = useChronicle((s) => s.profile);
  const clock = timeFormatOf(profile);
  const { draft, patch, base, goalIds, setGoalIds, more, setMore } = editor;
  const page = variant === "page";
  const outline = useEntryEditOutline({
    date: [draft.date],
    study: [draft.blocks],
    topics: [draft.completedTopics, editor.scheduleRevision],
    revision: [draft.revisionSessions],
    feelings: [draft.mood, draft.energy, draft.motivation, draft.focus],
    notes: [draft.highlights, draft.reflection],
    files: draft.fileIds ?? [],
    goals: goalIds,
    weekly: [editor.weeklyTargets],
    wins: [draft.wins],
    setbacks: [draft.failures],
    lessons: [draft.lessons],
    books: [draft.booksStudied],
    affairs: [draft.currentAffairs],
    mocks: [draft.mocksAttempted],
    tags: [draft.tags],
  }, base, outlineEnabled);

  const existingDates = useMemo(() => new Set(journal.map((j) => j.date)), [journal]);
  const todayISO = toISODate(new Date());
  const wouldReplaceAnotherDay = draft.date !== base.date && existingDates.has(draft.date);
  const totalDraftHours = round(draft.blocks.reduce((a, b) => a + (Number(b.hours) || 0), 0), 1);
  const recordedSleep = useMemo(() => recordedSleepFor(draft.date, journal, lifeLog), [journal, lifeLog, draft.date]);
  const [lastSelection, setLastSelection] = useState<{ base: JournalEntry; id: string; revision: number } | null>(null);
  const studiedSubjects = useMemo(() => draft.blocks.map((block) => block.subjectId).filter(Boolean), [draft.blocks]);
  const lastStudySubject = lastSelection?.base === base && studiedSubjects.includes(lastSelection.id)
    ? lastSelection.id
    : studiedSubjects.at(-1) ?? "";

  const topicPickerKey = `${base.date}:${lastStudySubject}:${lastSelection?.base === base ? lastSelection.revision : 0}`;

  function selectStudySubject(id: string) {
    if (id) setLastSelection((previous) => ({ base, id, revision: (previous?.revision ?? 0) + 1 }));
  }
  const activeGoals = useMemo(
    () => goals.filter((g) => g.status === "Active" || goalIds.includes(g.id)).sort((a, b) => a.title.localeCompare(b.title)),
    [goals, goalIds],
  );
  const newSyllabusTopics = useMemo(() => {
    const before = new Set(
      (journal.find((j) => j.date === base.date)?.completedTopics ?? []).map((c) => c.topicId).filter(Boolean),
    );
    return (draft.completedTopics ?? []).filter((c) => c.topicId ? !before.has(c.topicId) : Boolean(c.subjectId)).length;
  }, [draft.completedTopics, journal, base.date]);

  const sleepLine = (
    <p className="flex flex-wrap items-center gap-3 text-xs text-paper/60" title="From your morning check-in">
      <span className="inline-flex items-center gap-1">
        <Sunrise className="h-3.5 w-3.5 text-paper/45" aria-hidden />
        <span className="sr-only">Woke at</span>
        {recordedSleep.wakeTime ? formatClock(recordedSleep.wakeTime, clock) : "—"}
      </span>
      <span className="inline-flex items-center gap-1">
        <Moon className="h-3.5 w-3.5 text-paper/45" aria-hidden />
        <span className="sr-only">Went to bed at</span>
        {recordedSleep.sleepTime ? formatClock(recordedSleep.sleepTime, clock) : "—"}
      </span>
      <span className={cn("text-paper/45", !page && "hidden sm:inline")}>from the morning check-in</span>
    </p>
  );

  const study = (
    <Section className={outline("study", true)} title="Study" aside={`${formatHours(totalDraftHours)} total`} hint={page ? "Hours by subject. Empty rows are left out." : undefined}>
      <div className="space-y-2">
        {draft.blocks.map((b, i) => (
          <div key={i} className="flex items-center gap-2">
            <Select
              value={b.subjectId}
              aria-label={`Subject ${i + 1}`}
              onChange={(e) => {
                const blocks = [...draft.blocks];
                blocks[i] = { ...blocks[i], subjectId: e.target.value };
                patch({ blocks });
                selectStudySubject(e.target.value);
              }}
              className="min-w-0 flex-1"
            >
              <option value="">Choose a subject…</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <div className="relative w-24 shrink-0">
              <Input
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                max="24"
                aria-label={`Hours for subject ${i + 1}`}
                value={b.hours}
                onChange={(e) => {
                  const blocks = [...draft.blocks];
                  blocks[i] = { ...blocks[i], hours: parseFloat(e.target.value) || 0 };
                  patch({ blocks });
                }}
                className="pr-8"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-paper/45">h</span>
            </div>
            <button
              type="button"
              onClick={() => patch({ blocks: draft.blocks.filter((_, bi) => bi !== i) })}
              aria-label={`Remove subject ${i + 1}`}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-paper/45 hover:bg-paper/[0.06] hover:text-paper"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => patch({ blocks: [...draft.blocks, { subjectId: "", hours: 1 }] })}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
      >
        <Plus className="h-3.5 w-3.5" /> Add a subject
      </button>
    </Section>
  );

  const topics = (
    <Section className={outline("topics", true)} title="Topics completed" aside={draft.completedTopics?.length ? `${draft.completedTopics.length}` : undefined}>
      <TopicPicker
        value={draft.completedTopics ?? []}
        onChange={(completedTopics) => patch({ completedTopics })}
        subjects={subjects}
        journal={journal}
        prefer={studiedSubjects}
        defaultSubjectId={lastStudySubject}
        key={topicPickerKey}
      />
      {newSyllabusTopics > 0 && (
        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-paper/70">
          <input
            type="checkbox"
            checked={editor.scheduleRevision}
            onChange={(e) => editor.setScheduleRevision(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]"
          />
          <span>
            Put {newSyllabusTopics === 1 ? "this topic" : `these ${newSyllabusTopics} topics`} on the revision queue.
          </span>
        </label>
      )}
    </Section>
  );

  const revision = (
    <Section className={outline("revision", true)} title="Revision">
      <RevisionPicker date={draft.date} sessions={draft.revisionSessions ?? []} onChange={(revisionSessions) => patch({ revisionSessions })} />
    </Section>
  );

  const feel = (
    <Section className={outline("feelings", true)} title="How the day felt">
      <FeelingSliders values={draft} onChange={patch} />
    </Section>
  );

  const notes = (
    <Section className={outline("notes", true)} title={page ? "Write about your day" : "Notes"} hint={page ? "One line that sums it up, then as much as you like." : undefined}>
      <Input
        value={draft.highlights ?? ""}
        onChange={(e) => patch({ highlights: e.target.value })}
        placeholder="One line that captures the day"
        aria-label="Highlight of the day"
        maxLength={200}
        className={cn(page && "text-[0.95rem] font-medium")}
      />
      <Textarea
        value={draft.reflection ?? ""}
        onChange={(e) => patch({ reflection: e.target.value })}
        placeholder="How did today really go?"
        aria-label="Reflection"
        className={page ? "min-h-[190px] text-[0.92rem] leading-relaxed" : "min-h-[96px]"}
      />
    </Section>
  );

  const files = (
    <Section className={outline("files", true)} title="Files" aside={draft.fileIds?.length ? `${draft.fileIds.length}` : undefined}>
      <AttachmentTray
        entryDate={draft.date}
        otherDates={isEdit && draft.date !== base.date ? [base.date] : undefined}
        fileIds={draft.fileIds ?? []}
        onChange={(fileIds) => patch({ fileIds })}
        sessionFiles={editor.sessionFiles}
        onSessionFile={editor.onSessionFile}
        onReplace={editor.onReplace}
        onBusyChange={editor.onBusyChange}
      />
    </Section>
  );

  const goalLinks = activeGoals.length > 0 && (
    <Section className={outline("goals", true)} title="Goals this day served" hint="Linked days show up on the goal, with their files.">
      <div className="flex flex-wrap gap-1.5">
        {activeGoals.map((g) => {
          const on = goalIds.includes(g.id);
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={on}
              onClick={() => setGoalIds((ids) => (on ? ids.filter((x) => x !== g.id) : [...ids, g.id]))}
              className={cn(
                "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                on ? "border-accent/40 bg-accent/[0.12] text-accent" : "border-line text-paper/60 hover:border-paper/25 hover:text-paper",
              )}
            >
              {on ? <Check className="h-3 w-3" /> : <Target className="h-3 w-3" />}
              <span className="truncate">{g.title}</span>
            </button>
          );
        })}
      </div>
    </Section>
  );

  const moreDetails = (
    <section className={cn(!page && "rounded-2xl border border-line")}>
      <button
        type="button"
        onClick={() => setMore((m) => !m)}
        aria-expanded={more}
        className={cn("flex w-full items-center justify-between gap-3 text-left", page ? "px-4 py-4 transition-colors hover:bg-paper/[0.03] sm:px-6" : "px-4 py-3")}
      >
        <span>
          <span className="block text-[0.78rem] font-semibold text-paper/80">More details</span>
          <span className="block text-[0.7rem] text-paper/45">Wins, setbacks, lessons, books, current affairs, mocks and tags</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-paper/45 transition-transform", more && "rotate-180")} />
      </button>
      {more && (
        <div className={cn("space-y-6 border-t border-line pb-4 pt-4", page ? "px-4 pb-6 pt-5 sm:px-6" : "px-4")}>
          <Section className={outline("wins", true)} title="Wins">
            <ListEditor items={draft.wins ?? []} onChange={(wins) => patch({ wins })} placeholder="What went well?" />
          </Section>
          <Section className={outline("setbacks", true)} title="Setbacks">
            <ListEditor items={draft.failures ?? []} onChange={(failures) => patch({ failures })} placeholder="What slipped?" />
          </Section>
          <Section className={outline("lessons", true)} title="Lessons">
            <ListEditor items={draft.lessons ?? []} onChange={(lessons) => patch({ lessons })} placeholder="What will you carry into tomorrow?" />
          </Section>
          <div className="grid gap-6 sm:grid-cols-2">
            <Section className={outline("books", true)} title="Books">
              <ListEditor
                variant="chips"
                items={(draft.booksStudied ?? []).map((b) => b.title)}
                onChange={(items) => patch({ booksStudied: mergeByKey(items, draft.booksStudied ?? [], "title") })}
                placeholder="Book title"
              />
            </Section>
            <Section className={outline("affairs", true)} title="Current affairs">
              <ListEditor
                variant="chips"
                items={(draft.currentAffairs ?? []).map((c) => c.title)}
                onChange={(items) => patch({ currentAffairs: mergeByKey(items, draft.currentAffairs ?? [], "title") })}
                placeholder="Headline or topic"
              />
            </Section>
            <Section className={outline("mocks", true)} title="Mocks attempted">
              <ListEditor
                variant="chips"
                items={(draft.mocksAttempted ?? []).map((m) => m.name)}
                onChange={(items) => patch({ mocksAttempted: mergeByKey(items, draft.mocksAttempted ?? [], "name") })}
                placeholder="Mock name"
              />
            </Section>
            <Section className={outline("tags", true)} title="Tags">
              <ListEditor variant="chips" items={draft.tags ?? []} onChange={(tags) => patch({ tags })} placeholder="deep-work, revision…" />
            </Section>
          </div>
        </div>
      )}
    </section>
  );

  const planning = <WeeklyTargets className={cn(page && "p-0", outline("weekly", !page))} entry={draft} changes={editor.weeklyTargets} onChange={editor.setWeeklyTargets} />;
  if (page) {
    const topicCount = draft.completedTopics?.length ?? 0;
    const revisions = draft.revisionSessions?.length ?? 0;
    const extras = [
      draft.fileIds?.length ? `${draft.fileIds.length} ${draft.fileIds.length === 1 ? "file" : "files"}` : null,
      draft.wins?.length ? `${draft.wins.length} ${draft.wins.length === 1 ? "win" : "wins"}` : null,
      draft.failures?.length ? `${draft.failures.length} ${draft.failures.length === 1 ? "setback" : "setbacks"}` : null,
      draft.lessons?.length ? `${draft.lessons.length} ${draft.lessons.length === 1 ? "lesson" : "lessons"}` : null,
      draft.booksStudied?.length ? `${draft.booksStudied.length} ${draft.booksStudied.length === 1 ? "book" : "books"}` : null,
      draft.tags?.length ? `${draft.tags.length} ${draft.tags.length === 1 ? "tag" : "tags"}` : null,
    ].filter(Boolean);
    return (
      // Project ONE: the day in the order it's thought about. What was studied first and largest,
      // then how it felt, then what it moved forward, then everything else behind one labelled door.
      <div className="space-y-4" data-testid="journal-capture">
        <Part step="Essentials" title="What you studied" hint="Subjects and time, the topics you finished and what you revised.">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <StudyCard className={outline("study")} draft={draft} patch={patch} subjects={subjects} target={profile.dailyHourTarget} onStudySubject={selectStudySubject} />
            <HeroCard
              className={outline("topics")}
              icon={BookOpenCheck}
              title="Topics completed"
              hint="Choose a subject, then find or add a topic."
              aside={
                <span className="text-right">
                  <span className="tabular block text-xl font-semibold leading-none tracking-[-0.03em] text-paper">{topicCount}</span>
                  <span className="text-[0.7rem] text-paper/55">{topicCount === 1 ? "topic" : "topics"}</span>
                </span>
              }
            >
              <TopicPicker
                value={draft.completedTopics ?? []}
                onChange={(completedTopics) => patch({ completedTopics })}
                subjects={subjects}
                journal={journal}
                prefer={studiedSubjects}
                defaultSubjectId={lastStudySubject}
                key={topicPickerKey}
              />
              {newSyllabusTopics > 0 && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-accent/[0.07] px-3.5 py-3 text-xs text-paper/75">
                  <input
                    type="checkbox"
                    checked={editor.scheduleRevision}
                    onChange={(e) => editor.setScheduleRevision(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]"
                  />
                  <span>
                    Put {newSyllabusTopics === 1 ? "this topic" : `these ${newSyllabusTopics} topics`} on the revision queue.
                  </span>
                </label>
              )}
            </HeroCard>
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <PlainCard className={outline("revision")} icon={RotateCcw} title="Revision" aside={revisions ? `${revisions} done` : undefined}>
              <RevisionPicker date={draft.date} sessions={draft.revisionSessions ?? []} onChange={(revisionSessions) => patch({ revisionSessions })} />
            </PlainCard>
          </div>
        </Part>

        <Part step="Reflection" title="How the day went" hint="How it felt, the one line that sums it up, and as much as you'd like to say.">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <PlainCard className={outline("feelings")} icon={Smile} title="How the day felt">
              <FeelingSliders values={draft} onChange={patch} />
            </PlainCard>
            <PlainCard className={outline("notes")} icon={PenLine} title="Highlight and notes">
              <div className="space-y-2.5">
                <Input
                  value={draft.highlights ?? ""}
                  onChange={(e) => patch({ highlights: e.target.value })}
                  placeholder="One line that captures the day"
                  aria-label="Highlight of the day"
                  maxLength={200}
                  className="font-medium"
                />
                <Textarea
                  value={draft.reflection ?? ""}
                  onChange={(e) => patch({ reflection: e.target.value })}
                  placeholder="How did today really go?"
                  aria-label="Reflection"
                  className="min-h-[140px] leading-relaxed"
                />
              </div>
            </PlainCard>
          </div>
        </Part>

        <Part step="Connected progress" title="What it moved forward" hint="This week's targets from your Roadmap, and the goals this day served. Tick only what you finished.">
          <div className="space-y-5">
            {planning}
            {goalLinks || (
              <p className="text-[0.78rem] text-paper/55">No active goals to link. Goals you create on Short Term Goals show up here.</p>
            )}
          </div>
        </Part>

        <section className="overflow-hidden rounded-[1.5rem] border border-line bg-card">
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-paper/[0.03] sm:px-6"
          >
            <span className="min-w-0">
              <span className="block text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/50">Additional details</span>
              <span className="mt-0.5 block text-[0.95rem] font-semibold text-paper">Files, wins, setbacks, lessons, books and more</span>
              <span className="mt-0.5 block text-[0.74rem] text-paper/55">
                {extras.length ? extras.join(" · ") : "Wins, setbacks, lessons, books, current affairs, mock tests, tags, files and the morning check-in"}
              </span>
            </span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-paper/45 transition-transform", more && "rotate-180")} aria-hidden />
          </button>
          {more && (
            <div className="space-y-6 border-t border-line px-4 pb-6 pt-5 sm:px-6">
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
                <PlainCard className={outline("files")} icon={Paperclip} title="Files" aside={draft.fileIds?.length ? `${draft.fileIds.length}` : undefined}>
                  <AttachmentTray
                    entryDate={draft.date}
                    otherDates={isEdit && draft.date !== base.date ? [base.date] : undefined}
                    fileIds={draft.fileIds ?? []}
                    onChange={(fileIds) => patch({ fileIds })}
                    sessionFiles={editor.sessionFiles}
                    onSessionFile={editor.onSessionFile}
                    onReplace={editor.onReplace}
                    onBusyChange={editor.onBusyChange}
                  />
                </PlainCard>
                <PlainCard icon={Sunrise} title="Morning check-in">
                  {sleepLine}
                  <p className="mt-2 text-[0.7rem] text-paper/45">Wake-up and bedtime are recorded in Life.</p>
                </PlainCard>
              </div>
              <div className="space-y-6">
                <Section className={outline("wins", true)} title="Wins">
                  <ListEditor items={draft.wins ?? []} onChange={(wins) => patch({ wins })} placeholder="What went well?" />
                </Section>
                <Section className={outline("setbacks", true)} title="Setbacks">
                  <ListEditor items={draft.failures ?? []} onChange={(failures) => patch({ failures })} placeholder="What slipped?" />
                </Section>
                <Section className={outline("lessons", true)} title="Lessons">
                  <ListEditor items={draft.lessons ?? []} onChange={(lessons) => patch({ lessons })} placeholder="What will you carry into tomorrow?" />
                </Section>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Section className={outline("books", true)} title="Books">
                    <ListEditor
                      variant="chips"
                      items={(draft.booksStudied ?? []).map((b) => b.title)}
                      onChange={(items) => patch({ booksStudied: mergeByKey(items, draft.booksStudied ?? [], "title") })}
                      placeholder="Book title"
                    />
                  </Section>
                  <Section className={outline("affairs", true)} title="Current affairs">
                    <ListEditor
                      variant="chips"
                      items={(draft.currentAffairs ?? []).map((c) => c.title)}
                      onChange={(items) => patch({ currentAffairs: mergeByKey(items, draft.currentAffairs ?? [], "title") })}
                      placeholder="Headline or topic"
                    />
                  </Section>
                  <Section className={outline("mocks", true)} title="Mocks attempted">
                    <ListEditor
                      variant="chips"
                      items={(draft.mocksAttempted ?? []).map((m) => m.name)}
                      onChange={(items) => patch({ mocksAttempted: mergeByKey(items, draft.mocksAttempted ?? [], "name") })}
                      placeholder="Mock name"
                    />
                  </Section>
                  <Section className={outline("tags", true)} title="Tags">
                    <ListEditor variant="chips" items={draft.tags ?? []} onChange={(tags) => patch({ tags })} placeholder="deep-work, revision…" />
                  </Section>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* The day */}
      <div className={cn("flex flex-wrap items-end gap-x-4 gap-y-2", outline("date", true))}>
        <Field label="Date" className="w-44">
          <Input
            type="date"
            value={draft.date}
            max={todayISO}
            disabled={editor.weeklyTargets.length > 0}
            onChange={(e) => {
              const picked = e.target.value;
              patch({ date: picked && picked > todayISO ? todayISO : picked });
            }}
          />
        </Field>
        <div className="pb-2.5">{sleepLine}</div>
      </div>
      {wouldReplaceAnotherDay && (
        <p className="-mt-4 flex items-start gap-2 rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-xs text-paper/80">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          {formatDate(draft.date)} already has an entry. Saving here will replace it.
        </p>
      )}
      {study}
      {topics}
      {planning}
      {revision}
      {feel}
      {notes}
      {files}
      {goalLinks}
      {moreDetails}
    </div>
  );
}
