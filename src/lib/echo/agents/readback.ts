import type { Book, Goal, Habit, JournalEntry, LifeEntry, Reflection, RoadmapPlan } from "@/lib/types";
import { readingOn } from "@/lib/daily-capture";
import { toDraft } from "@/lib/journal-draft";
import { completedTopicsOf, normName } from "@/lib/topics";
import { linkKey, recordFor, type RecordSource } from "../context";
import { hashText, hashValue, stableStringify } from "../hash";
import { lifeValue, sameRows, studyRowsOf, subjectMinutes } from "../actions/apply";
import { handlerOf, isModuleAction } from "../modules";
import type { ActionProposal, ModuleParams } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — reading a write back
   What a record must hold after an approved write, and what else the
   write may have changed. Shared by the Distribution Agent (is a
   receipt's change still there?) and the Verification Agent (did the
   write do exactly what was approved, and nothing else?). For Phase 03
   modules each handler says what it may touch, by property: a list of
   records keyed by id is compared element by element, so "a topic was
   added" and "another topic's status changed" are different findings.
   ════════════════════════════════════════════════════════════════ */

/** Anything shaped like the store: the live state, a snapshot, the cloud's copy. */
export type ReadState = RecordSource & { reflections?: Reflection[] };

/** One write that ran: the proposals in it and the records as they were before. */
export interface AppliedWrite {
  group: string;
  proposals: ActionProposal[];
  before: Map<string, unknown>;
  /** For module writes: every record of each collection it touches, by key, as a hash, before the write. */
  collections: Map<string, Map<string, string>>;
  /** The record each proposal wrote, when the store made its key (a new habit). */
  written: Map<string, string>;
  isNewDay?: boolean;
}

const close = (a: number | null | undefined, b: number, tolerance = 0.01) => typeof a === "number" && Math.abs(a - b) <= tolerance;
const num = (p: ActionProposal) => (p.proposed?.kind === "number" ? p.proposed.value : NaN);
const lines = (t: string | undefined) => (t ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);

/** The value a proposal is about, so the last proposal on it is the one to check. */
export function scopeOf(p: ActionProposal): string {
  const x = p.params!;
  switch (x.action) {
    case "journal.day.apply":
      if (x.studyMinutes) return `study:${x.studyMinutes.subjectId}`;
      if (x.correction) return `correct:${x.correction.fromSubjectId}`;
      if (x.studyRows) return `study:${x.studyRows.subjectId}`;
      if (x.topic) return `topic:${x.topic.topicId}`;
      if (x.revision) return `revision:${x.revision.revisionItemId ?? normName(x.revision.topic)}`;
      if (x.text) return `text:${x.text.field}:${x.text.values.join("|")}`;
      if (x.link) return `link:${x.link.field}`;
      return `rating:${x.rating?.key}`;
    case "life.day.apply":
      return x.night ? "night" : x.key ? `key:${x.key}` : x.note !== undefined ? "note" : "exerciseType";
    case "goal.reading.log":
      return `reading:${x.date}`;
    case "goal.milestone.complete":
      return `milestone:${x.milestoneId}`;
    default:
      // A module's change: its field. Two changes to one field of one record, the last one stands.
      return isModuleAction(x.action) ? `module:${p.fieldId}` : p.proposalId;
  }
}

/** Whether `state` holds what `p` proposed. `written` is the record the write made, when the store chose its key. */
export function holds(p: ActionProposal, state: ReadState, written?: string): boolean {
  const x = p.params!;
  switch (x.action) {
    case "journal.day.apply": {
      const e = recordFor(state, `journal:${x.date}`) as JournalEntry | undefined;
      if (!e) return false;
      if (x.studyMinutes) return close(subjectMinutes(e, x.studyMinutes.subjectId).minutes, num(p));
      if (x.correction) return !subjectMinutes(e, x.correction.fromSubjectId).rows && subjectMinutes(e, x.correction.toSubjectId).rows > 0;
      if (x.studyRows) return sameRows(studyRowsOf(e, x.studyRows.subjectId), x.studyRows.rows);
      if (x.topic) return completedTopicsOf(e).some((c) => c.topicId === x.topic!.topicId);
      if (x.revision) {
        const r = x.revision;
        return (e.revisionSessions ?? []).some((s) => (r.revisionItemId ? s.revisionItemId === r.revisionItemId : normName(s.topic) === normName(r.topic)) && (s.recalled !== false) === r.recalled);
      }
      if (x.text) {
        const { field, values } = x.text;
        if (field === "highlights" || field === "reflection") return lines(e[field]).includes(values.join(" ").trim());
        const list = (e[field] as string[] | undefined) ?? [];
        return values.every((v) => list.some((y) => (field === "tags" ? y.trim().toLowerCase() === v.trim().toLowerCase() : y.trim() === v.trim())));
      }
      if (x.link) {
        const l = x.link;
        if (l.field === "booksStudied") return (e.booksStudied ?? []).some((b) => b.bookId === l.ref.bookId);
        if (l.field === "mocksAttempted") return (e.mocksAttempted ?? []).some((m) => m.mockId === l.ref.mockId);
        return (e.currentAffairs ?? []).some((c) => c.caId === l.ref.caId);
      }
      if (x.rating) return e[x.rating.key] === x.rating.value;
      return false;
    }
    case "life.day.apply": {
      const e = recordFor(state, `life:${x.date}`) as LifeEntry | undefined;
      if (!e) return false;
      if (x.key && x.value !== undefined && !close(lifeValue(e, x.key), x.value)) return false;
      if (x.exerciseType && e.exerciseType !== x.exerciseType) return false;
      if (x.night) {
        const n = x.night;
        if (n.bedtime && e.bedtime !== n.bedtime) return false;
        if (n.wakeTime && e.wakeTime !== n.wakeTime) return false;
        if (n.hoursMinutes !== null && !close((e.sleepHours ?? NaN) * 60, n.hoursMinutes, 0.6)) return false;
        if (n.quality !== null && e.sleepQuality !== n.quality) return false;
      }
      if (x.note !== undefined && (e.note ?? "") !== x.note) return false;
      return true;
    }
    case "roadmap.target.complete": {
      const plan = recordFor(state, `plan:${x.intent.planId}`) as RoadmapPlan | undefined;
      const item = plan?.items?.find((i) => i.id === x.intent.itemId);
      return item?.status === "completed" && item.completedOn === x.date;
    }
    case "goal.reading.log": {
      const g = recordFor(state, `goal:${x.goalId}`) as Goal | undefined;
      if (!g) return false;
      const r = readingOn(g, x.date);
      return r.onDay && close(r.value, x.value, 0.001);
    }
    case "goal.milestone.complete": {
      const g = recordFor(state, `goal:${x.goalId}`) as Goal | undefined;
      return Boolean(g?.milestones?.find((m) => m.id === x.milestoneId)?.doneOn);
    }
    case "habit.checkin.set": {
      const h = recordFor(state, `habit:${x.habitId}`) as Habit | undefined;
      return h?.log?.[x.date] === true;
    }
    case "book.progress.set": {
      const b = recordFor(state, `book:${x.bookId}`) as Book | undefined;
      return b?.currentPage === x.page;
    }
    case "diary.entry.create": {
      // Ids, a digest and the title: the entry's words are never read back as text.
      const r = state.reflections?.find((e) => e.id === x.entryId);
      return Boolean(r && p.proposed?.kind === "text" && hashText(r.content) === p.proposed.digest && (x.title === undefined || r.title === x.title));
    }
    default:
      return isModuleAction(x.action) ? handlerOf(x.action).holds(x as ModuleParams, state, written) : false;
  }
}

/* ── what a write may change ───────────────────────────────── */

/** Blank text and empty lists are "not recorded", however a save spells them. */
const blank = (v: unknown) => (v === "" || (Array.isArray(v) && v.length === 0) ? undefined : v);
export const differs = (a: unknown, b: unknown) => stableStringify(blank(a)) !== stableStringify(blank(b));

export function changedKeys(a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined): string[] {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  return [...keys].filter((k) => differs(a?.[k], b?.[k]));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The properties that differ between two versions of a record. A list of
 * records with ids is compared by id: `topics+<id>` (added), `topics-<id>`
 * (removed), `topics.<id>.status` (changed). Anything else by its key.
 */
export function changedPaths(a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined): string[] {
  const out: string[] = [];
  for (const k of changedKeys(a, b)) {
    const x = a?.[k];
    const y = b?.[k];
    const xs = Array.isArray(x) ? x : x === undefined ? [] : null;
    const ys = Array.isArray(y) ? y : y === undefined ? [] : null;
    if (xs && ys && [...xs, ...ys].length && [...xs, ...ys].every((e) => isRecord(e) && typeof e.id === "string")) {
      const before = new Map(xs.map((e) => [(e as { id: string }).id, e as Record<string, unknown>]));
      const after = new Map(ys.map((e) => [(e as { id: string }).id, e as Record<string, unknown>]));
      for (const [id, e] of after) {
        const old = before.get(id);
        if (!old) out.push(`${k}+${id}`);
        else for (const sub of changedKeys(old, e)) out.push(`${k}.${id}.${sub}`);
      }
      for (const id of before.keys()) if (!after.has(id)) out.push(`${k}-${id}`);
      continue;
    }
    out.push(k);
  }
  return out;
}

/** Whether a changed path is one the write may change. */
export function pathAllowed(path: string, keys: ReadonlySet<string>): boolean {
  if (keys.has(path)) return true;
  const added = /^([^.+-]+)\+(.+)$/.exec(path);
  if (added) return keys.has(`${added[1]}+*`);
  const element = /^([^.+-]+)\.([^.]+)\.(.+)$/.exec(path);
  if (element) return keys.has(`${element[1]}.${element[2]}.*`) || keys.has(`${element[1]}.*.${element[3]}`);
  return false;
}

/** The collection a record key's record lives in, for "nothing else in it changed". */
export function collectionOf(recordKey: string): string | null {
  const kind = recordKey.slice(0, recordKey.indexOf(":"));
  const map: Record<string, string> = {
    subject: "subjects",
    revision: "revisions",
    plan: "plans",
    goal: "goals",
    habit: "habits",
    "habit-name": "habits",
    book: "books",
    mock: "mocks",
    mistake: "mistakes",
    ca: "currentAffairs",
    review: "reviews",
    link: "topicLinks",
    alias: "aliases",
  };
  return map[kind] ?? null;
}

/** Every record of a collection, by its record key, as a hash. */
export function recordsIn(state: ReadState, collection: string): Map<string, string> {
  const out = new Map<string, string>();
  const put = (key: string, v: unknown) => out.set(key, hashValue(v));
  switch (collection) {
    case "subjects":
      for (const s of state.subjects ?? []) put(`subject:${s.id}`, s);
      break;
    case "revisions":
      for (const r of state.revisions ?? []) put(`revision:${r.id}`, r);
      break;
    case "plans":
      for (const p of state.plans ?? []) put(`plan:${p.id}`, p);
      break;
    case "goals":
      for (const g of state.goals ?? []) put(`goal:${g.id}`, g);
      break;
    case "habits":
      for (const h of state.habits ?? []) put(`habit:${h.id}`, h);
      break;
    case "books":
      for (const b of state.books ?? []) put(`book:${b.id}`, b);
      break;
    case "mocks":
      for (const m of state.mocks ?? []) put(`mock:${m.id}`, m);
      break;
    case "mistakes":
      for (const m of state.mistakes ?? []) put(`mistake:${m.id}`, m);
      break;
    case "currentAffairs":
      for (const c of state.currentAffairs ?? []) put(`ca:${c.id}`, c);
      break;
    case "reviews":
      for (const r of state.reviews ?? []) put(`review:${r.id}`, r);
      break;
    case "topicLinks":
      for (const l of state.topicLinks ?? []) put(`link:${linkKey(l.source, l.target)}`, l);
      break;
    case "aliases":
      for (const a of state.profile?.echo?.aliases ?? []) put(`alias:${a.id}`, a);
      break;
  }
  return out;
}

/** What module writes may touch: by record key, the properties they may change, or "new". */
function moduleTouches(writes: readonly AppliedWrite[]): Map<string, Set<string> | "new"> {
  const allowed = new Map<string, Set<string> | "new">();
  for (const write of writes) for (const p of write.proposals) {
    if (!p.params || !isModuleAction(p.params.action)) continue;
    const x = p.params as ModuleParams;
    for (const t of handlerOf(x.action).touches(x, write.written.get(p.proposalId))) {
      const had = allowed.get(t.recordKey);
      if (t.keys === "new" || had === "new") allowed.set(t.recordKey, "new");
      else allowed.set(t.recordKey, new Set([...(had ?? []), ...t.keys]));
    }
  }
  return allowed;
}

/** Records a module write's proposals name, before the write: for capturing `before` and the collections. */
export function moduleRecordKeys(proposals: ActionProposal[]): string[] {
  const keys = new Set<string>();
  for (const p of proposals) {
    if (p.recordKey) keys.add(p.recordKey);
    const x = p.params as ModuleParams;
    for (const t of handlerOf(x.action).touches(x)) keys.add(t.recordKey);
  }
  return [...keys];
}

function moduleWriteClean(write: AppliedWrite, state: ReadState, run: readonly AppliedWrite[]): boolean {
  const own = moduleTouches([write]);
  // What the same run's other approved module writes may change too: two changes to one plan
  // (an activity added, another moved) each read the record after both, and neither is a stray.
  const allowed = moduleTouches(run.includes(write) ? run : [write, ...run]);
  for (const [key, ownKeys] of own) {
    const keys = allowed.get(key) ?? ownKeys;
    const before = write.before.get(key);
    const after = recordFor(state, key);
    if (after === undefined) return false;
    // A record the write creates must not have been there; one it changes, only where it may.
    if (keys === "new") {
      if (before !== undefined) return false;
      continue;
    }
    if (before === undefined) continue;
    if (changedPaths(before as Record<string, unknown>, after as Record<string, unknown>).some((path) => !pathAllowed(path, keys))) return false;
  }
  // Nothing else in the collections it wrote to changed, appeared or went.
  for (const [collection, hashes] of write.collections) {
    const now = recordsIn(state, collection);
    for (const [key, h] of hashes) if (!allowed.has(key) && now.get(key) !== h) return false;
    for (const key of now.keys()) if (!hashes.has(key) && !allowed.has(key)) return false;
  }
  return true;
}

/** Whether a write changed nothing it shouldn't have. */
export function writeIsClean(write: AppliedWrite, state: ReadState, run: readonly AppliedWrite[] = [write]): boolean {
  if (write.proposals.some((p) => p.params && isModuleAction(p.params.action))) return moduleWriteClean(write, state, run);
  for (const [key, beforeRaw] of write.before) {
    if (beforeRaw === undefined) continue; // a record this write created
    const after = recordFor(state, key);
    if (after === undefined) return false;
    const params = write.proposals.filter((p) => p.recordKey === key).map((p) => p.params!);
    if (key.startsWith("journal:")) {
      const b = toDraft(beforeRaw as JournalEntry) as unknown as Record<string, unknown>;
      const a = toDraft(after as JournalEntry) as unknown as Record<string, unknown>;
      const allowed = new Set(["blocks", "totalHours", "completedTopics", "revisionSessions", "sleepTime", "wakeTime"]);
      for (const x of params) {
        if (x.action !== "journal.day.apply") continue;
        if (x.rating) allowed.add(x.rating.key);
        if (x.text) allowed.add(x.text.field);
        if (x.link) allowed.add(x.link.field);
      }
      if (changedKeys(b, a).some((k) => !allowed.has(k))) return false;
      // Rows of subjects nobody asked about are as they were.
      const touched = new Set(params.flatMap((x) => (x.action === "journal.day.apply" ? [x.studyMinutes?.subjectId, x.correction?.fromSubjectId, x.correction?.toSubjectId, x.studyRows?.subjectId] : [])).filter(Boolean));
      const rows = (e: JournalEntry) => e.blocks.filter((r) => !touched.has(r.subjectId)).map((r) => [r.subjectId, r.hours]);
      if (differs(rows(beforeRaw as JournalEntry), rows(after as JournalEntry))) return false;
      // Nothing was removed from the day's lists, and its texts only grew.
      const keep = (list: unknown[] | undefined, next: unknown[] | undefined) => (list ?? []).every((x) => (next ?? []).some((y) => !differs(x, y)));
      const bj = beforeRaw as JournalEntry;
      const aj = after as JournalEntry;
      if (!keep(bj.revisionSessions, aj.revisionSessions)) return false;
      for (const k of ["wins", "failures", "lessons", "tags", "booksStudied", "mocksAttempted", "currentAffairs"] as const) if (!keep(bj[k], aj[k])) return false;
      for (const k of ["highlights", "reflection"] as const) if ((bj[k] ?? "").trim() && !(aj[k] ?? "").startsWith((bj[k] ?? "").trim())) return false;
      if (!(completedTopicsOf(bj) ?? []).every((c) => completedTopicsOf(aj).some((d) => (c.topicId ? d.topicId === c.topicId : normName(d.name) === normName(c.name))))) return false;
    } else if (key.startsWith("life:")) {
      const allowed = new Set<string>();
      for (const x of params) {
        if (x.action !== "life.day.apply") continue;
        if (x.key) allowed.add(x.key);
        if (x.exerciseType) allowed.add("exerciseType");
        if (x.night) ["bedtime", "wakeTime", "sleepHours", "sleepHoursSource", "sleepTimezone", "sleepQuality"].forEach((k) => allowed.add(k));
        if (x.note !== undefined) allowed.add("note");
      }
      // What the app's own day writer settles on every save of a day, whatever was asked
      // (store.ts upsertLifeEntry, life-entry.ts): the day's canonical id, and, for hours kept
      // without a source (records older than the field), that they were reported. A day saved
      // by the app already holds both, so for it these never differ.
      const b = beforeRaw as LifeEntry;
      const a = after as LifeEntry;
      const settled = (k: string) =>
        (k === "id" && a.id === `life-${a.date}`) ||
        (k === "sleepHoursSource" && b.sleepHoursSource === undefined && a.sleepHoursSource === "reported" && typeof b.sleepHours === "number" && a.sleepHours === b.sleepHours);
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => !allowed.has(k) && !settled(k))) return false;
    } else if (key.startsWith("plan:")) {
      const b = beforeRaw as RoadmapPlan;
      const a = after as RoadmapPlan;
      const ids = new Set(params.flatMap((x) => (x.action === "roadmap.target.complete" ? [x.intent.itemId] : [])));
      if (changedKeys(b as unknown as Record<string, unknown>, a as unknown as Record<string, unknown>).some((k) => k !== "items" && k !== "updatedAt")) return false;
      const others = (p: RoadmapPlan) => (p.items ?? []).filter((i) => !ids.has(i.id));
      if (differs(others(b), others(a))) return false;
    } else if (key.startsWith("goal:")) {
      const allowed = new Set(["current", "progressLog", "milestones"]);
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => !allowed.has(k))) return false;
    } else if (key.startsWith("habit:")) {
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => k !== "log")) return false;
    } else if (key.startsWith("book:")) {
      const allowed = new Set(["currentPage", "status", "finishedOn"]);
      if (changedKeys(beforeRaw as Record<string, unknown>, after as Record<string, unknown>).some((k) => !allowed.has(k))) return false;
    }
  }
  return true;
}
