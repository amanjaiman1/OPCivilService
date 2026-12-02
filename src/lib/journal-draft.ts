import type { ISODate, JournalEntry, LifeEntry, TopicCompletion } from "./types";
import { completedTopicsOf } from "./topics";
import { formatHours, round, toISODate, uid } from "./utils";

/* ════════════════════════════════════════════════════════════════
   A JOURNAL DAY, AS A DRAFT
   The rules for turning what someone typed into a journal entry the
   store will keep: a fresh day's defaults, a stored day opened for
   editing, and the checks a day must pass before it's saved (no more
   than 24 hours, nothing in the future, sleep times read from the
   morning check-in). The journal editor, Daily Capture and Project
   Echo all use these, so a day is built the same way whoever builds it.
   Pure: the records it reads are passed in.
   ════════════════════════════════════════════════════════════════ */

/** The most study one day can hold. */
export const MAX_DAY_STUDY_HOURS = 24;

/** A fresh entry for a given date (defaults to today). */
export function emptyEntry(date = toISODate(new Date())): JournalEntry {
  return {
    id: uid("j"),
    date,
    wakeTime: "",
    sleepTime: "",
    blocks: [{ subjectId: "", hours: 2 }],
    totalHours: 0,
    completedTopics: [],
    booksStudied: [],
    revisionSessions: [],
    mocksAttempted: [],
    currentAffairs: [],
    mood: 3,
    energy: 3,
    motivation: 3,
    focus: 3,
    wins: [],
    failures: [],
    lessons: [],
    highlights: "",
    reflection: "",
    tags: [],
  };
}

/** Normalise a stored entry into a fully-populated draft for editing. */
export function toDraft(entry: JournalEntry): JournalEntry {
  const draft: JournalEntry = {
    ...emptyEntry(entry.date),
    ...entry,
    blocks: entry.blocks.map((b) => ({ ...b })),
    completedTopics: completedTopicsOf(entry).map((c) => ({ ...c })),
    booksStudied: (entry.booksStudied ?? []).map((b) => ({ ...b })),
    revisionSessions: (entry.revisionSessions ?? []).map((r) => ({ ...r })),
    mocksAttempted: (entry.mocksAttempted ?? []).map((m) => ({ ...m })),
    currentAffairs: (entry.currentAffairs ?? []).map((c) => ({ ...c })),
    wins: [...(entry.wins ?? [])],
    failures: [...(entry.failures ?? [])],
    lessons: [...(entry.lessons ?? [])],
    tags: [...(entry.tags ?? [])],
    fileIds: [...(entry.fileIds ?? [])],
    motivation: entry.motivation ?? entry.focus ?? 3,
  };
  delete draft.topicsCompleted;
  return draft;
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

export type PreparedJournalEntry = { entry: JournalEntry; error?: undefined } | { entry?: undefined; error: string };

/**
 * Checks a draft and builds the entry to save, or says what to fix. Rows
 * without a subject or hours are dropped, the day may hold at most
 * `MAX_DAY_STUDY_HOURS`, and it can't be after `today`. `records` are the
 * account's journal and Life Dashboard as they are at save time, for the
 * night's times.
 */
export function prepareJournalDraft(
  draft: JournalEntry,
  today: ISODate,
  records: { journal: JournalEntry[]; lifeLog: LifeEntry[] },
): PreparedJournalEntry {
  const blocks = draft.blocks
    .map((b) => ({ ...b, hours: Math.max(0, Number(b.hours) || 0) }))
    .filter((b) => b.subjectId && b.hours > 0);
  const totalHours = round(blocks.reduce((a, b) => a + b.hours, 0), 1);
  if (totalHours > MAX_DAY_STUDY_HOURS) return { error: `That adds up to ${formatHours(totalHours)}. A day can't hold more than 24 hours.` };
  if (!draft.date || draft.date > today) return { error: "Pick today or an earlier day." };
  // Read at save time, so a check-in saved a moment ago is the one kept.
  const sleep = recordedSleepFor(draft.date, records.journal, records.lifeLog);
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
