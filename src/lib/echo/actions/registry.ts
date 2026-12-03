import type { ActionType, ModuleAction, ModuleId } from "../types";
import { MODULE_HANDLERS } from "../modules";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the action allowlist
   The only things an approved proposal can do. Each action names the
   registry fields it may write, the trusted store path that writes
   them, and its place in the write order (the order Daily Capture
   saves in: the day's journal, then its readings, then the plans,
   goals, habits, books and the diary). Anything not listed here is
   refused before a single record is read.
   ════════════════════════════════════════════════════════════════ */

export interface ActionDefinition {
  type: ActionType;
  module: ModuleId;
  /** Registry fields the action may write. */
  fields: readonly string[];
  /** The store path that writes them. */
  writer: string;
  /** Lower runs first. */
  order: number;
}

export const ACTIONS: Readonly<Record<ActionType, ActionDefinition>> = {
  "journal.day.apply": {
    type: "journal.day.apply",
    module: "journal",
    fields: [
      "journal.study.minutes", "journal.study.subject", "journal.completedTopics", "journal.revisionSessions", "journal.mood", "journal.energy", "journal.motivation", "journal.focus",
      // Phase 03: the day's own words and the records it links to.
      "journal.wins", "journal.failures", "journal.lessons", "journal.highlights", "journal.reflection", "journal.tags", "journal.booksStudied", "journal.mocksAttempted", "journal.currentAffairs",
    ],
    writer: "prepareJournalDraft → saveJournalEntry (+ markAccomplished for a new day)",
    order: 1,
  },
  "life.day.apply": {
    type: "life.day.apply",
    module: "life",
    fields: [
      "life.waterLiters", "life.runKm", "life.walkKm", "life.exerciseMinutes", "life.meditationMin", "life.screenTimeMin", "life.deepWorkHours",
      "life.weightKg", "life.exerciseType", "life.sleepHours", "life.bedtime", "life.wakeTime", "life.sleepQuality",
      // Phase 03: the day's note.
      "life.note",
    ],
    writer: "entryFromDraft → upsertLifeEntry",
    order: 2,
  },
  "roadmap.target.complete": {
    type: "roadmap.target.complete",
    module: "roadmap",
    fields: ["roadmap.item.status"],
    writer: "saveJournalEntry({ weeklyTargets }) with the day's journal, else completeWeeklyTargets",
    order: 3,
  },
  "goal.reading.log": { type: "goal.reading.log", module: "goals", fields: ["goals.reading"], writer: "applyGoalDraft → logGoalProgress", order: 4 },
  "goal.milestone.complete": { type: "goal.milestone.complete", module: "goals", fields: ["goals.milestone.done"], writer: "applyGoalDraft → toggleGoalMilestone", order: 4 },
  "habit.checkin.set": { type: "habit.checkin.set", module: "habits", fields: ["habits.checkin"], writer: "applyHabitDrafts → toggleHabit", order: 5 },
  "book.progress.set": { type: "book.progress.set", module: "library", fields: ["library.book.currentPage"], writer: "updateBookProgress", order: 6 },
  "diary.entry.create": { type: "diary.entry.create", module: "diary", fields: ["diary.entry.content", "diary.entry.details"], writer: "saveDiaryEntry", order: 7 },
  // Phase 03: one action per module handler (src/lib/echo/modules), each through the store action its form saves with.
  ...(Object.fromEntries(
    Object.values(MODULE_HANDLERS).map((h) => [h.action, { type: h.action, module: h.module, fields: h.fields, writer: h.writer, order: h.order }]),
  ) as Record<ModuleAction, ActionDefinition>),
};


export function isAllowlisted(type: unknown): type is ActionType {
  return typeof type === "string" && Object.prototype.hasOwnProperty.call(ACTIONS, type);
}
