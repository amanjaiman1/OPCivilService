/* ════════════════════════════════════════════════════════════════
   THE JOURNAL EDITOR'S STATE
   A draft of one day's journal entry, what it changes, and saving it. The
   web's entry dialog and Daily Capture (components/journal/journal-editor.tsx
   re-exports all of this) and the native Daily Capture use the same editor,
   so a day is checked and saved by one set of rules. Nothing reaches the
   store until `commitJournalEntry` runs, which saves through the store's
   `saveJournalEntry` either way.
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { FileRecord, Goal, ISODate, JournalEntry, LifeEntry, TopicCompletion } from "./types";
import type { WeeklyTargetIntent } from "./roadmap";
import { useChronicle, type JournalSaveResult } from "./store";
import { toDraft } from "./journal-draft";
import { accomplishedStreak } from "./selectors";
import { formatHours, round } from "./utils";

/** A file uploaded during this edit. */
export interface SessionFile {
  record: FileRecord;
  /** True when this upload created the stored object (so cancelling may delete it). */
  created: boolean;
}

/**
 * Wake-up and bedtime come from the morning check-in (kept on the Life
 * Dashboard). The form shows them for whichever day it points at and saves
 * those values, so it can neither change nor drop them.
 */
export function recordedSleepFor(date: ISODate, journal: JournalEntry[], lifeLog: LifeEntry[]) {
  const day = journal.find((j) => j.date === date);
  const life = lifeLog.find((l) => l.date === date);
  return {
    wakeTime: life?.wakeTime || day?.wakeTime || undefined,
    sleepTime: life?.bedtime || day?.sleepTime || undefined,
  };
}

export function linkedGoalIds(goals: Goal[], date: ISODate): string[] {
  return goals.filter((g) => g.journalDates?.includes(date)).map((g) => g.id);
}

/** Whether the entry has anything in "More details", which then opens by itself. */
export function hasMore(d: JournalEntry): boolean {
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
  setGoalIds: Dispatch<SetStateAction<string[]>>;
  scheduleRevision: boolean;
  setScheduleRevision: (v: boolean) => void;
  weeklyTargets: WeeklyTargetIntent[];
  setWeeklyTargets: (changes: WeeklyTargetIntent[]) => void;
  entryDirty: boolean;
  more: boolean;
  setMore: Dispatch<SetStateAction<boolean>>;
  error: string | null;
  setError: (e: string | null) => void;
  /** The entry itself changed (goal links are reported separately). */
  dirty: boolean;
  reset: (initial: JournalEntry, restore?: JournalDraftSnapshot) => void;
  snapshot: () => JournalDraftSnapshot;
  onBusyChange: (busy: boolean) => void;
  onSessionFile: (f: SessionFile) => void;
  onReplace: (from: string, to: string) => void;
  /** Deletes what this edit uploaded and isn't keeping. */
  discardUploads: (keep: Set<string>) => void;
}

export interface JournalEditorOptions {
  /** Deletes stored files by path: how this platform removes uploads the edit won't keep. */
  removeStoredPaths?: (paths: string[]) => unknown;
}

export function useJournalEditor(initial: JournalEntry, options: JournalEditorOptions = {}): JournalEditor {
  const { removeStoredPaths } = options;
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
      if (paths.length) void removeStoredPaths?.(paths);
    },
    [sessionFiles, removeStoredPaths],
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
      snapshot,
      onBusyChange,
      onSessionFile,
      onReplace,
      discardUploads,
    }),
    [base, draft, patch, sessionFiles, replaced, uploading, goalIds, scheduleRevision, weeklyTargets, entryDirty, more, error, dirty, reset, snapshot, onBusyChange, onSessionFile, onReplace, discardUploads],
  );
}

/** Checks the draft and builds the entry to save, or says what to fix. */
export function prepareJournalEntry(
  draft: JournalEntry,
  today: ISODate,
): { entry: JournalEntry; error?: undefined } | { entry?: undefined; error: string } {
  const blocks = draft.blocks
    .map((b) => ({ ...b, hours: Math.max(0, Number(b.hours) || 0) }))
    .filter((b) => b.subjectId && b.hours > 0);
  const totalHours = round(blocks.reduce((a, b) => a + b.hours, 0), 1);
  if (totalHours > 24) return { error: `That adds up to ${formatHours(totalHours)}. A day can't hold more than 24 hours.` };
  if (!draft.date || draft.date > today) return { error: "Pick today or an earlier day." };
  const s = useChronicle.getState();
  // Read at save time, so a check-in saved a moment ago is the one kept.
  const sleep = recordedSleepFor(draft.date, s.journal, s.lifeLog);
  const topics: TopicCompletion[] = (draft.completedTopics ?? []).filter((c) => c.name.trim());
  return {
    entry: {
      ...draft,
      blocks,
      totalHours,
      completedTopics: topics,
      wakeTime: sleep.wakeTime,
      sleepTime: sleep.sleepTime,
      highlights: draft.highlights?.trim() || undefined,
      reflection: draft.reflection?.trim() || undefined,
    },
  };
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
