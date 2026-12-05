import type { CoachLog, Goal, Habit, JournalEntry, LifeEntry, RevisionItem, RoadmapPlan, Subject } from "../types";
import type { FocusRecord } from "../focus/types";
import { completedTopicsOf } from "../topics";
import type { ContinuityRecords, SourceVersions } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — source fingerprints
   A short, stable key for each canonical collection, built from the
   fields the intelligence reads (ids, dates, statuses, measurements:
   never free text other than names). Two keys differ exactly when
   something the intelligence could use has changed, so a briefing or a
   recommendation is worked out again only when it has to be, and a
   decision about a recommendation holds while its evidence stands.

   Keys are cached per array: the store replaces a collection when it
   changes, so an unchanged collection costs nothing to key again.
   ════════════════════════════════════════════════════════════════ */

/** FNV-1a, 32 bits, as base 36: short, fast, and the same everywhere. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const cache = new WeakMap<object, string>();

/** The key of one collection, from the fields `pick` reads of each record. */
export function versionOf<T>(items: readonly T[] | undefined, pick: (item: T) => string): string {
  if (!items) return "0";
  const hit = cache.get(items);
  if (hit !== undefined) return hit;
  let text = `${items.length}`;
  for (const item of items) text += `\u0001${pick(item)}`;
  const key = hashText(text);
  cache.set(items, key);
  return key;
}

const journalKey = (e: JournalEntry) =>
  [
    e.date,
    e.totalHours,
    (e.blocks ?? []).map((b) => `${b?.subjectId}:${b?.hours}`).join(","),
    completedTopicsOf(e).map((c) => `${c.topicId ?? ""}:${c.subjectId ?? ""}:${c.name}`).join(","),
    (e.revisionSessions ?? []).map((s) => `${s.revisionItemId ?? ""}:${s.subjectId ?? ""}:${s.topic}:${s.recalled === false ? 0 : 1}`).join(","),
    (e.focusCredits ?? []).map((c) => c.id).join(","),
  ].join("|");

const subjectKey = (s: Subject) =>
  `${s.id}|${s.name}|${s.paper}|${s.topics.map((t) => `${t.id}:${t.name}:${t.status}:${t.confidence}:${t.revisionCount}:${t.lastTouched ?? ""}`).join(",")}`;

const revisionKey = (r: RevisionItem) =>
  `${r.id}|${r.subjectId}|${r.topicId ?? ""}|${r.topic}|${r.nextDue}|${r.lastRevised ?? ""}|${r.repetitions}|${(r.passes ?? []).join(",")}`;

const planKey = (p: RoadmapPlan) =>
  `${p.id}|${p.level}|${p.start}|${p.end}|${p.archivedAt ?? ""}|${(p.items ?? [])
    .map((i) => `${i.id}:${i.kind}:${i.status}:${i.targetDate ?? ""}:${i.completedOn ?? ""}:${i.priority ?? ""}:${i.subjectId ?? ""}:${i.carriedTo ? `${i.carriedTo.planId}/${i.carriedTo.itemId}` : ""}:${i.title}`)
    .join(",")}`;

const goalKey = (g: Goal) =>
  `${g.id}|${g.title}|${g.status}|${g.metric ?? ""}|${g.target ?? ""}|${g.deadline ?? ""}|${g.horizon}|${g.current ?? ""}|${(g.progressLog ?? []).length}|${g.linkedSubjectId ?? ""}`;

const habitKey = (h: Habit) => `${h.id}|${h.name}|${h.archived ? 1 : 0}|${Object.keys(h.log ?? {}).length}`;

const focusKey = (r: FocusRecord) => `${r.id}|${r.outcome}|${r.credit?.status ?? ""}|${r.subjectId ?? ""}|${r.topicId ?? ""}`;

const lifeKey = (e: LifeEntry) => JSON.stringify(e);

/** Every source's key, and one key for all of it with the account, the day, the permissions and the features. */
export function sourceVersions(records: ContinuityRecords, scope: { accountId: string | null; today: string; permissions: string; features: string }): SourceVersions {
  const journal = versionOf(records.journal, journalKey);
  const subjects = versionOf(records.subjects, subjectKey);
  const revisions = versionOf(records.revisions, revisionKey);
  const plans = versionOf(records.plans, planKey);
  const goals = versionOf(records.goals, goalKey);
  const habits = versionOf(records.habits, habitKey);
  const focus = versionOf(records.focus, focusKey);
  const decisions = versionOf(decisionsOf(records.decisions), (d) => `${d.id}|${d.recId}|${d.status}|${d.fingerprint}`);
  const lifeLog = versionOf(records.lifeLog, lifeKey);
  const p = records.profile;
  const profile = hashText(`${p.weekStart ?? ""}|${p.dailyHourTarget ?? ""}|${p.examDate ?? ""}|${p.timezone ?? ""}|${p.optionalSubject ?? ""}`);
  const key = hashText([scope.accountId ?? "", scope.today, scope.permissions, scope.features, journal, subjects, revisions, plans, goals, habits, focus, decisions, lifeLog, profile].join("|"));
  return { journal, subjects, revisions, plans, goals, habits, focus, decisions, lifeLog, profile, key };
}

function decisionsOf(log: CoachLog | undefined) {
  return log?.decisions ?? EMPTY;
}
const EMPTY: CoachLog["decisions"] = [];
