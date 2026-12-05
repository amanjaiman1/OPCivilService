import type { ISODate, JournalEntry, LifeEntry, TopicCompletion } from "@/lib/types";
import { emptyEntry, prepareJournalDraft, toDraft, type PreparedJournalEntry } from "@/lib/journal-draft";
import { draftFromEntry, entryFromDraft, inputDef, type LifeDraft, type LifeDraftErrors, type LifeNumberKey } from "@/lib/life-entry";
import { normName } from "@/lib/topics";
import type { ExerciseType } from "@/lib/types";
import type { ActionParams, StudyRow } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — applying a change to a record, as a pure function
   The Reconciliation Agent previews a request on copies of the
   records, and the Distribution Agent applies approved proposals to
   the live ones. Both call these functions, so what was shown is what
   is written. They build the same drafts the journal and the Life
   Dashboard build, and the same checks run on them
   (prepareJournalDraft, entryFromDraft): Echo adds no rules of its own
   about what a day may hold.
   ════════════════════════════════════════════════════════════════ */

export type JournalDayParams = Extract<ActionParams, { action: "journal.day.apply" }>;
export type LifeDayParams = Extract<ActionParams, { action: "life.day.apply" }>;

/** A day's journal opened for editing, or a fresh day with the journal's defaults. */
export function journalDraftFor(existing: JournalEntry | undefined, date: ISODate): JournalEntry {
  if (existing) return toDraft(existing);
  // A new day starts without the editor's placeholder row.
  return { ...emptyEntry(date), blocks: [] };
}

/** Minutes a day holds for a subject, and on how many rows. */
export function subjectMinutes(entry: Pick<JournalEntry, "blocks"> | null | undefined, subjectId: string): { minutes: number; rows: number } {
  const rows = (entry?.blocks ?? []).filter((b) => b.subjectId === subjectId && Number(b.hours) > 0);
  return { minutes: rows.reduce((a, b) => a + Number(b.hours) * 60, 0), rows: rows.length };
}

/** A subject's study rows on a day (those with time), as corrections and undo compare and set them. */
export function studyRowsOf(entry: Pick<JournalEntry, "blocks"> | null | undefined, subjectId: string): StudyRow[] {
  return (entry?.blocks ?? []).filter((b) => b.subjectId === subjectId && Number(b.hours) > 0).map((b) => ({ hours: Number(b.hours), ...(b.topics?.length ? { topics: [...b.topics] } : {}) }));
}

/** Whether two lists of study rows are the same, row for row. */
export function sameRows(a: readonly StudyRow[], b: readonly StudyRow[]): boolean {
  return a.length === b.length && a.every((r, i) => Math.abs(r.hours - b[i].hours) < 1e-6 && (r.topics ?? []).join("\u0000") === (b[i].topics ?? []).join("\u0000"));
}

/** Minutes a day holds across all subjects. */
export function dayMinutes(entry: Pick<JournalEntry, "blocks"> | null | undefined): number {
  return (entry?.blocks ?? []).filter((b) => b.subjectId && Number(b.hours) > 0).reduce((a, b) => a + Number(b.hours) * 60, 0);
}

const hoursOf = (minutes: number) => minutes / 60;

/** One proposal's change, applied to a journal draft. Pure: returns a new draft. */
export function applyJournalParams(draft: JournalEntry, p: JournalDayParams): JournalEntry {
  const next: JournalEntry = {
    ...draft,
    blocks: draft.blocks.map((b) => ({ ...b })),
    completedTopics: [...(draft.completedTopics ?? [])],
    revisionSessions: [...(draft.revisionSessions ?? [])],
  };
  if (p.studyMinutes) {
    const { subjectId, minutes, mode } = p.studyMinutes;
    if (mode === "replace-row") {
      const i = next.blocks.findIndex((b) => b.subjectId === subjectId && Number(b.hours) > 0);
      if (i >= 0) next.blocks[i] = { ...next.blocks[i], hours: hoursOf(minutes) };
    } else {
      next.blocks.push({ subjectId, hours: hoursOf(minutes) });
    }
  }
  if (p.correction) {
    const { fromSubjectId, toSubjectId } = p.correction;
    next.blocks = next.blocks.map((b) => (b.subjectId === fromSubjectId ? { ...b, subjectId: toSubjectId } : b));
  }
  if (p.studyRows) {
    // ECHO CONTINUITY · ONE ECHO: the subject's rows exactly as given, where its first row was (else at the end).
    const { subjectId, rows } = p.studyRows;
    const mine = (b: { subjectId: string; hours: number }) => b.subjectId === subjectId && Number(b.hours) > 0;
    const at = next.blocks.findIndex(mine);
    const kept = next.blocks.filter((b) => !mine(b));
    const made = rows.map((r) => ({ subjectId, hours: r.hours, ...(r.topics?.length ? { topics: [...r.topics] } : {}) }));
    const index = at < 0 ? kept.length : next.blocks.slice(0, at).filter((b) => !mine(b)).length;
    next.blocks = [...kept.slice(0, index), ...made, ...kept.slice(index)];
  }
  if (p.topic) {
    const { topicId, subjectId, name, create } = p.topic;
    const same = (c: TopicCompletion) => c.topicId === topicId || (!c.topicId && c.subjectId === subjectId && normName(c.name) === normName(name));
    if (!next.completedTopics?.some(same)) {
      // PROJECT NEXUS: a new topic goes in by its subject and name, exactly as the journal form sends a
      // topic typed in: the save itself adds it to the subject (customTopicId), so both happen or neither.
      const completion: TopicCompletion = create ? { id: `tc_${topicId}`, name, subjectId } : { id: `tc_${topicId}`, name, subjectId, topicId };
      next.completedTopics = [...(next.completedTopics ?? []), completion];
    }
  }
  if (p.revision) {
    const { revisionItemId, subjectId, topic, recalled } = p.revision;
    const sessions = next.revisionSessions ?? [];
    const already = revisionItemId
      ? sessions.some((s) => s.revisionItemId === revisionItemId)
      : sessions.some((s) => !s.revisionItemId && normName(s.topic) === normName(topic) && (s.subjectId ?? null) === subjectId);
    if (!already) {
      next.revisionSessions = [
        ...sessions,
        { topic, ...(subjectId ? { subjectId } : {}), ...(revisionItemId ? { revisionItemId } : {}), ...(recalled ? {} : { recalled: false }) },
      ];
    }
  }
  if (p.rating) next[p.rating.key] = p.rating.value;
  if (p.text) {
    const { field, values } = p.text;
    if (field === "highlights" || field === "reflection") {
      // A text of the day: the words join what is there on a line of their own.
      const before = (next[field] ?? "").trim();
      const text = values.join(" ").trim();
      if (text && !before.split(/\n+/).some((line) => line.trim() === text)) next[field] = before ? `${before}\n${text}` : text;
    } else {
      // A list of the day (wins, setbacks, lessons, tags): each item once.
      const list = [...((next[field] as string[] | undefined) ?? [])];
      const same = (a: string, b: string) => (field === "tags" ? a.trim().toLowerCase() === b.trim().toLowerCase() : a.trim() === b.trim());
      for (const v of values) if (v.trim() && !list.some((x) => same(x, v))) list.push(v.trim());
      next[field] = list;
    }
  }
  if (p.link) {
    // As the journal links a book, a mock or a current-affairs item to a day: once.
    const link = p.link;
    if (link.field === "booksStudied") {
      const list = [...(next.booksStudied ?? [])];
      if (!list.some((b) => b.bookId === link.ref.bookId || normName(b.title) === normName(link.ref.title))) list.push({ ...link.ref });
      next.booksStudied = list;
    } else if (link.field === "mocksAttempted") {
      const list = [...(next.mocksAttempted ?? [])];
      if (!list.some((m) => m.mockId === link.ref.mockId || normName(m.name) === normName(link.ref.name))) list.push({ ...link.ref });
      next.mocksAttempted = list;
    } else {
      const list = [...(next.currentAffairs ?? [])];
      if (!list.some((c) => c.caId === link.ref.caId || normName(c.title) === normName(link.ref.title))) list.push({ ...link.ref });
      next.currentAffairs = list;
    }
  }
  return next;
}

/** The entry a draft saves as, through the journal's own checks. */
export function prepareJournal(draft: JournalEntry, today: ISODate, records: { journal: JournalEntry[]; lifeLog: LifeEntry[] }): PreparedJournalEntry {
  return prepareJournalDraft(draft, today, records);
}

/* ── the Life Dashboard ───────────────────────────────────── */

/** Storage scale for a reading: deep work is kept in hours, the rest as said. */
export function storageScale(key: LifeNumberKey): number {
  return key === "deepWorkHours" || key === "sleepHours" ? 60 : 1;
}

/** A reading in Echo's canonical unit (minutes for time), or null when not recorded. */
export function lifeValue(entry: Partial<LifeEntry> | null | undefined, key: LifeNumberKey): number | null {
  const v = entry?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v * storageScale(key) : null;
}

export function lifeDraftFor(existing: LifeEntry | undefined, date: ISODate): LifeDraft {
  return draftFromEntry(date, existing);
}

/** Whether a canonical value can be stored exactly, as the form would store it. */
export function representable(key: LifeNumberKey, canonical: number): boolean {
  const def = inputDef(key);
  const stored = canonical / storageScale(key);
  if (def.integer) return Number.isInteger(stored);
  return Math.abs(Math.round(stored * 100) / 100 - stored) < 1e-9;
}

const asString = (n: number) => String(Math.round(n * 1e6) / 1e6);

/** One proposal's change, applied to a Life Dashboard draft. Pure. */
export function applyLifeParams(draft: LifeDraft, p: LifeDayParams): LifeDraft {
  const next: LifeDraft = { ...draft, numbers: { ...draft.numbers } };
  if (p.key && p.value !== undefined) next.numbers[p.key] = asString(p.value / storageScale(p.key));
  if (p.exerciseType) next.exerciseType = p.exerciseType as ExerciseType;
  if (p.night) {
    if (p.night.bedtime) next.bedtime = p.night.bedtime;
    if (p.night.wakeTime) next.wakeTime = p.night.wakeTime;
    if (p.night.hoursMinutes !== null) next.numbers.sleepHours = asString(p.night.hoursMinutes / 60);
    if (p.night.quality !== null) next.sleepQuality = p.night.quality;
  }
  // Phase 03: the day's note, as the reconciliation worked it out (what was there, and the new words).
  if (p.note !== undefined) next.note = p.note;
  return next;
}

/**
 * The entry a draft saves as, through the Life Dashboard's own checks. A
 * night Echo sets is stamped with the request's time zone, the zone it
 * read "last night" in; the form stamps the device's (the same on a phone).
 */
export function prepareLife(draft: LifeDraft, today: ISODate, existing: LifeEntry | undefined, timeZone: string): { entry: LifeEntry | null; errors: LifeDraftErrors } {
  const timesChanged = (draft.bedtime || undefined) !== existing?.bedtime || (draft.wakeTime || undefined) !== existing?.wakeTime;
  const stamp = timesChanged && Boolean(draft.bedtime || draft.wakeTime) && !existing?.sleepTimezone;
  const base = stamp ? ({ ...(existing ?? { id: `life-${draft.date}`, date: draft.date }), sleepTimezone: timeZone } as LifeEntry) : existing;
  return entryFromDraft(draft, today, base);
}
