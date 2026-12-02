import type { ISODate } from "@/lib/types";
import type { useChronicle } from "@/lib/store";
import { applyGoalDraft, applyHabitDrafts, type GoalDraft } from "@/lib/daily-capture";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import { applyJournalParams, applyLifeParams, journalDraftFor, lifeDraftFor, prepareJournal, prepareLife, type JournalDayParams, type LifeDayParams } from "./apply";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — adapters to the trusted writers
   Each adapter does what the app's own form does when it saves, with
   the store action that form calls: the journal through
   prepareJournalDraft and saveJournalEntry (marking a new day
   accomplished, as the composer does), the Life Dashboard through
   entryFromDraft and upsertLifeEntry, goals and habits through Daily
   Capture's idempotent appliers. Echo has no write path of its own and
   reads the store only through this port, so it works on whatever
   store the caller hands it: in Phase 01, a synthetic account's.
   ════════════════════════════════════════════════════════════════ */

type ChronicleStore = ReturnType<typeof useChronicle.getState>;

/** The part of the store Echo reads and the trusted actions it may call. */
export type EchoStoreState = Pick<
  ChronicleStore,
  | "journal"
  | "lifeLog"
  | "plans"
  | "goals"
  | "habits"
  | "books"
  | "subjects"
  | "revisions"
  | "reflections"
  | "saveJournalEntry"
  | "markAccomplished"
  | "upsertLifeEntry"
  | "completeWeeklyTargets"
  | "logGoalProgress"
  | "toggleGoalMilestone"
  | "addGoalNote"
  | "setGoalStatus"
  | "setGoalJournalDates"
  | "toggleHabit"
  | "updateBookProgress"
  | "saveDiaryEntry"
  // Phase 03: the records and the trusted actions the new modules write through.
  | "mocks"
  | "mistakes"
  | "currentAffairs"
  | "reviews"
  | "topicLinks"
  | "profile"
  | "accomplished"
  | "upsertMock"
  | "upsertMistake"
  | "setMistakeStatus"
  | "upsertCurrentAffair"
  | "toggleBookmark"
  | "upsertBook"
  | "upsertReview"
  | "addTopicLink"
  | "addTopic"
  | "upsertSubject"
  | "setTopicProgress"
  | "upsertRevision"
  | "savePlan"
  | "savePlanItem"
  | "setPlanItemStatus"
  | "upsertGoal"
  | "addHabit"
  | "updateHabit"
  | "setHabitOverride"
  | "confirmEchoAlias"
  | "removeEchoAliases"
  | "recordEchoReceipts"
>;

export interface EchoStorePort {
  getState(): EchoStoreState;
}

export interface AdapterContext {
  store: EchoStorePort;
  /** The day the proposals were validated against, in the person's zone. */
  today: ISODate;
  timeZone: string;
  /** ISO time of the execution, from the host's clock: stamps what the app stamps (an alias's confirmation, a draft's figures). */
  now: string;
}

export class AdapterError extends Error {
  constructor(readonly code: "rejected_by_rules" | "nothing_to_save" | "writer_threw", message: string) {
    super(message);
  }
}

export function applyJournalDay(ac: AdapterContext, date: ISODate, params: JournalDayParams[], weeklyTargets: WeeklyTargetIntent[]): { isNewDay: boolean } {
  const s = ac.store.getState();
  let draft = journalDraftFor(s.journal.find((j) => j.date === date), date);
  for (const p of params) draft = applyJournalParams(draft, p);
  const prepared = prepareJournal(draft, ac.today, { journal: s.journal, lifeLog: s.lifeLog });
  if (prepared.error !== undefined) throw new AdapterError("rejected_by_rules", prepared.error);
  const result = s.saveJournalEntry({ entry: prepared.entry, scheduleRevision: true, weeklyTargets });
  // As the composer does: a day's first entry marks it accomplished.
  if (result.isNewDay) ac.store.getState().markAccomplished(date);
  return { isNewDay: result.isNewDay };
}

export function applyLifeDay(ac: AdapterContext, date: ISODate, params: LifeDayParams[]): void {
  const s = ac.store.getState();
  const existing = s.lifeLog.find((l) => l.date === date);
  let draft = lifeDraftFor(existing, date);
  for (const p of params) draft = applyLifeParams(draft, p);
  const { entry, errors } = prepareLife(draft, ac.today, existing, ac.timeZone);
  if (Object.keys(errors).length) throw new AdapterError("rejected_by_rules", Object.values(errors).join(" "));
  if (!entry) throw new AdapterError("nothing_to_save", "The day would carry nothing.");
  s.upsertLifeEntry(entry);
}

export function applyWeeklyTargets(ac: AdapterContext, date: ISODate, intents: WeeklyTargetIntent[]): void {
  ac.store.getState().completeWeeklyTargets(date, intents);
}

export function applyGoal(ac: AdapterContext, goalId: string, date: ISODate, draft: GoalDraft): void {
  applyGoalDraft(() => ac.store.getState(), goalId, draft, date);
}

export function applyHabits(ac: AdapterContext, date: ISODate, habitIds: string[]): void {
  applyHabitDrafts(() => ac.store.getState(), Object.fromEntries(habitIds.map((id) => [id, true])), date);
}

export function applyBookPage(ac: AdapterContext, bookId: string, page: number): void {
  const s = ac.store.getState();
  const book = s.books.find((b) => b.id === bookId);
  if (!book) throw new AdapterError("rejected_by_rules", "This book no longer exists.");
  // updateBookProgress clamps to the page count; refuse instead of letting it.
  if (!Number.isInteger(page) || page < 0 || page > book.totalPages) throw new AdapterError("rejected_by_rules", "Page out of range.");
  s.updateBookProgress(bookId, page);
}

/** True when written now, false when an entry with this id was already there. */
export function applyDiaryEntry(ac: AdapterContext, entryId: string, date: ISODate, content: string, title?: string): boolean {
  const s = ac.store.getState();
  // Ids only: Echo never reads what other entries say.
  if (s.reflections.some((r) => r.id === entryId)) return false;
  s.saveDiaryEntry({ entry: { id: entryId, date, content, ...(title ? { title } : {}) } });
  return true;
}
