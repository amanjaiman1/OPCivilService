import type { ISODate, JournalEntry, PlanItem, RevisionItem, RoadmapPlan, Subject, Topic } from "../types";
import { bucketRevisions, daysOverdue, resolveTopicId } from "../revision";
import { completedTopicsOf, matchSyllabusTopic } from "../topics";
import { currentPlans, isCarried } from "../roadmap";
import { computeGoalProgress, type GoalData, type GoalProgress } from "../goals";
import { daysBetween, formatDate, round } from "../utils";
import type { ContextSnapshot, EvidenceRef } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — evidence selectors
   Bounded reads of the canonical records, shared by the briefing, the
   priority engine, the Learning Map and Echo's answers, so they can't
   disagree. Each works with ids (a subject's, a topic's, a revision
   item's, a plan item's), never with a title alone, and each says what
   it read. Nothing here writes, and nothing missing is counted as zero.
   ════════════════════════════════════════════════════════════════ */

/* ── small shared pieces ───────────────────────────────────── */

interface MemoNode {
  next?: WeakMap<object, MemoNode>;
  value?: unknown;
  has?: boolean;
}
const roots = new Map<string, WeakMap<object, MemoNode>>();
/**
 * One result per combination of source arrays (and the day): the store
 * replaces a collection when it changes, so unchanged sources cost nothing.
 */
export function memo<T>(name: string, keys: object[], make: () => T): T {
  let level: WeakMap<object, MemoNode> | undefined = roots.get(name);
  if (!level) {
    level = new WeakMap();
    roots.set(name, level);
  }
  for (let i = 0; i < keys.length; i++) {
    let node: MemoNode | undefined = level.get(keys[i]);
    if (!node) {
      node = {};
      level.set(keys[i], node);
    }
    if (i === keys.length - 1) {
      if (!node.has) {
        node.value = make();
        node.has = true;
      }
      return node.value as T;
    }
    if (!node.next) node.next = new WeakMap();
    level = node.next;
  }
  return make();
}

const days = new Map<string, object>();
/** A stable key object for a day, so a result for the same day and records is reused. */
export function dayKey(today: ISODate): object {
  let k = days.get(today);
  if (!k) {
    if (days.size > 8) days.clear();
    days.set(today, (k = { today }));
  }
  return k;
}

/** Words only, for comparing a plan's wording with a topic's name. */
const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

export function subjectById(ctx: ContextSnapshot, id: string | undefined): Subject | undefined {
  return id ? ctx.records.subjects.find((s) => s.id === id) : undefined;
}

export function topicById(subject: Subject | undefined, id: string | undefined): Topic | undefined {
  return subject && id ? subject.topics.find((t) => t.id === id) : undefined;
}

/**
 * The topic a journal completion or session names: its id when it has one
 * (and the topic still exists); otherwise a name that matches exactly one
 * topic, in its subject when it names one, else in the whole syllabus. That
 * is the journal's own rule for older entries (upgradeEntryTopics,
 * lib/topics.ts): a name two topics share is never guessed.
 */
function topicIdOf(subjects: Subject[], ref: { topicId?: string; subjectId?: string; name: string }): string | null {
  if (ref.topicId) {
    const s = subjects.find((x) => x.id === ref.subjectId) ?? subjects.find((x) => x.topics.some((t) => t.id === ref.topicId));
    return s?.topics.some((t) => t.id === ref.topicId) ? ref.topicId : null;
  }
  return matchSyllabusTopic(ref.name, subjects, ref.subjectId)?.topicId ?? null;
}

const hoursText = (h: number) => `${round(h, 1)} h`;

/* ── indexes over the learning record ──────────────────────── */

export interface CompletionRecord {
  date: ISODate;
  entryId: string;
}

/** The latest journal completion of each syllabus topic, by topic id. */
export function completionIndex(ctx: ContextSnapshot): Map<string, CompletionRecord> {
  const { journal, subjects } = ctx.records;
  return memo("completions", [journal, subjects, dayKey(ctx.day.today)], () => {
    const out = new Map<string, CompletionRecord>();
    for (const e of journal) {
      if (e.date > ctx.day.today) continue;
      for (const c of completedTopicsOf(e)) {
        const id = topicIdOf(subjects, c);
        if (!id) continue;
        const prev = out.get(id);
        if (!prev || prev.date < e.date) out.set(id, { date: e.date, entryId: e.id });
      }
    }
    return out;
  });
}

/** Every day each syllabus topic was revised, from the queue's pass history and the journal's sessions: one pass per topic per day. */
export function passIndex(ctx: ContextSnapshot): Map<string, Set<ISODate>> {
  const { revisions, subjects, journal } = ctx.records;
  return memo("passes", [revisions, journal, subjects, dayKey(ctx.day.today)], () => {
    const out = new Map<string, Set<ISODate>>();
    const add = (id: string | null, date: ISODate) => {
      if (!id || date > ctx.day.today) return;
      let set = out.get(id);
      if (!set) out.set(id, (set = new Set()));
      set.add(date);
    };
    const itemTopic = new Map<string, string | null>();
    for (const item of revisions) {
      const id = resolveTopicId(item, subjects);
      itemTopic.set(item.id, id);
      for (const d of item.passes?.length ? item.passes : item.lastRevised ? [item.lastRevised] : []) add(id, d);
    }
    for (const e of journal) {
      for (const s of e.revisionSessions ?? []) {
        const id = s.revisionItemId && itemTopic.has(s.revisionItemId) ? itemTopic.get(s.revisionItemId)! : topicIdOf(subjects, { subjectId: s.subjectId, name: s.topic });
        add(id, e.date);
      }
    }
    return out;
  });
}

export interface RecallRecord {
  date: ISODate;
  recalled: boolean;
  entryId: string;
}

/**
 * Recall as the journal recorded it, by topic, read the way the revision
 * schedule reads it (lib/types.ts, RevisionSession.recalled): a session is
 * recalled unless it was recorded as not recalled. So the journal's form and
 * Echo ("I revised Parliament but forgot the articles") give the same result.
 * Never inferred from time spent.
 */
export function recallIndex(ctx: ContextSnapshot): Map<string, RecallRecord[]> {
  const { revisions, subjects, journal } = ctx.records;
  return memo("recall", [journal, revisions, subjects, dayKey(ctx.day.today)], () => {
    const out = new Map<string, RecallRecord[]>();
    for (const e of journal) {
      if (e.date > ctx.day.today) continue;
      for (const s of e.revisionSessions ?? []) {
        const item = s.revisionItemId ? revisions.find((r) => r.id === s.revisionItemId) : undefined;
        const id = item ? resolveTopicId(item, subjects) : topicIdOf(subjects, { subjectId: s.subjectId, name: s.topic });
        if (!id) continue;
        const list = out.get(id) ?? [];
        list.push({ date: e.date, recalled: s.recalled !== false, entryId: e.id });
        out.set(id, list);
      }
    }
    for (const list of out.values()) list.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  });
}

/* ── what was last recorded ────────────────────────────────── */

export interface DayRecord {
  date: ISODate;
  relation: "today" | "yesterday" | "earlier";
  daysAgo: number;
  /** The journal's total for the day; null when the day has no journal entry. */
  hours: number | null;
  subjects: { id: string; name: string; hours: number }[];
  completed: { name: string; topicId?: string; subjectId?: string }[];
  revised: { topic: string; subjectId?: string; recalled: boolean | null }[];
  /** Roadmap work marked complete that day. */
  commitments: { title: string; planId: string; itemId: string }[];
  evidence: EvidenceRef[];
}

function journalDay(ctx: ContextSnapshot, e: JournalEntry) {
  const name = (id: string) => ctx.records.subjects.find((s) => s.id === id)?.name ?? "A removed subject";
  const bySubject = new Map<string, number>();
  for (const b of e.blocks ?? []) if (b?.subjectId && Number(b.hours) > 0) bySubject.set(b.subjectId, (bySubject.get(b.subjectId) ?? 0) + Number(b.hours));
  return {
    hours: Number(e.totalHours) > 0 ? round(Number(e.totalHours), 2) : 0,
    subjects: [...bySubject.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, hours]) => ({ id, name: name(id), hours: round(hours, 2) })),
    completed: completedTopicsOf(e).map((c) => {
      const id = topicIdOf(ctx.records.subjects, c);
      const owner = id ? ctx.records.subjects.find((s) => s.topics.some((t) => t.id === id)) : undefined;
      const current = owner?.topics.find((t) => t.id === id)?.name;
      return { name: current ?? c.name, topicId: id ?? undefined, subjectId: c.subjectId ?? owner?.id };
    }),
    revised: (e.revisionSessions ?? []).map((s) => ({ topic: s.topic, subjectId: s.subjectId, recalled: s.recalled !== false })),
  };
}

/** The days with something recorded, newest first: journal days with study, completions or revisions; queue passes; Roadmap completions. */
function activeDays(ctx: ContextSnapshot): ISODate[] {
  const { journal, revisions, plans } = ctx.records;
  return memo("days", [journal, revisions, plans], () => {
    const days = new Set<ISODate>();
    for (const e of journal) {
      const active = Number(e.totalHours) > 0 || completedTopicsOf(e).length > 0 || (e.revisionSessions ?? []).length > 0;
      if (active) days.add(e.date);
    }
    for (const r of revisions) for (const d of r.passes ?? []) days.add(d);
    for (const p of plans) for (const i of p.items ?? []) if (i.status === "completed" && i.completedOn) days.add(i.completedOn);
    return [...days].sort().reverse();
  }).filter((d) => d <= ctx.day.today);
}

export function dayRecord(ctx: ContextSnapshot, date: ISODate): DayRecord | null {
  const e = ctx.records.journal.find((x) => x.date === date);
  const j = e ? journalDay(ctx, e) : null;
  const passes = ctx.records.revisions.filter((r) => (r.passes ?? []).includes(date));
  const journalTopics = new Set((e?.revisionSessions ?? []).map((s) => s.revisionItemId).filter(Boolean));
  const queueOnly = passes.filter((r) => !journalTopics.has(r.id));
  const commitments = ctx.records.plans.flatMap((p) => (p.items ?? []).filter((i) => i.status === "completed" && i.completedOn === date).map((i) => ({ title: i.title, planId: p.id, itemId: i.id })));
  const revised = [...(j?.revised ?? []), ...queueOnly.map((r) => ({ topic: topicName(ctx, r), subjectId: r.subjectId, recalled: null }))];
  const hasJournal = Boolean(j && (j.hours > 0 || j.completed.length || j.revised.length));
  if (!hasJournal && !queueOnly.length && !commitments.length) return null;
  const daysAgo = daysBetween(date, ctx.day.today);
  const evidence: EvidenceRef[] = [];
  if (e && hasJournal) {
    evidence.push({
      source: { collection: "journal", id: e.id },
      entity: { kind: "day", id: date, label: formatDate(date) },
      ...(j!.hours > 0 ? { measure: { value: j!.hours, unit: "hours" } } : {}),
      date,
      basis: "Daily Journal: the day's study rows, completed topics and revision sessions",
      provenance: ctx.sync.provenance,
      current: true,
      href: `/journal/${date}`,
    });
  }
  for (const r of queueOnly) evidence.push({ source: { collection: "revisions", id: r.id }, entity: { kind: "revision", id: r.id, label: topicName(ctx, r) }, date, basis: "Revision Tracker: a pass recorded that day", provenance: ctx.sync.provenance, current: true, href: "/revision" });
  for (const c of commitments) evidence.push({ source: { collection: "plans", id: c.planId }, entity: { kind: "planItem", id: c.itemId, label: c.title }, date, basis: "Roadmap: marked complete that day", provenance: ctx.sync.provenance, current: true, href: `/roadmap?plan=${c.planId}&item=${c.itemId}` });
  return {
    date,
    relation: date === ctx.day.today ? "today" : date === ctx.day.yesterday ? "yesterday" : "earlier",
    daysAgo,
    hours: e ? j!.hours : null,
    subjects: j?.subjects ?? [],
    completed: j?.completed ?? [],
    revised,
    commitments,
    evidence,
  };
}

/** Today's record so far, and the last day before today with something recorded: yesterday only when it really was yesterday. */
export function lastRecorded(ctx: ContextSnapshot): { today: DayRecord | null; last: DayRecord | null } {
  const days = activeDays(ctx);
  const today = days[0] === ctx.day.today ? dayRecord(ctx, ctx.day.today) : null;
  const before = days.find((d) => d < ctx.day.today);
  return { today, last: before ? dayRecord(ctx, before) : null };
}

/** "Yesterday", "Today", or the day itself, for a day the records name. */
export function dayWords(d: Pick<DayRecord, "relation" | "date">): string {
  return d.relation === "today" ? "Today" : d.relation === "yesterday" ? "Yesterday" : `On ${formatDate(d.date)}`;
}

/** One short line: "4.5 h of Modern History and 4 h of Ethics; completed Revolutionaries". */
export function daySummary(d: DayRecord): string {
  const parts: string[] = [];
  if (d.subjects.length) {
    const shown = d.subjects.slice(0, 2).map((s) => `${hoursText(s.hours)} of ${s.name}`);
    parts.push(d.subjects.length > 2 ? `${shown.join(", ")} and ${d.subjects.length - 2} more` : shown.join(" and "));
  } else if (d.hours && d.hours > 0) parts.push(`${hoursText(d.hours)} of study`);
  if (d.completed.length) parts.push(`completed ${listNames(d.completed.map((c) => c.name))}`);
  if (d.revised.length) parts.push(`revised ${listNames(d.revised.map((r) => r.topic))}`);
  if (d.commitments.length) parts.push(`finished ${listNames(d.commitments.map((c) => `“${c.title}”`))} on the Roadmap`);
  const text = parts.join("; ");
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

function listNames(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 2) return unique.join(" and ");
  return `${unique.slice(0, 2).join(", ")} and ${unique.length - 2} more`;
}

/* ── revision ──────────────────────────────────────────────── */

export interface DueRevision {
  item: RevisionItem;
  /** The syllabus topic, when the item is linked to one. */
  topicId: string | null;
  /** The topic's current name in the syllabus (so a rename shows), else the queue's own. */
  topic: string;
  subjectId: string;
  subjectName: string;
  bucket: "overdue" | "dueToday";
  overdueDays: number;
}

export interface RevisionWorkload {
  /** Overdue first, longest-waiting first; then today's. */
  due: DueRevision[];
  overdue: number;
  dueToday: number;
  upcoming: { item: RevisionItem; topic: string; subjectName: string }[];
  /** Queue items whose topic or subject is no longer in the syllabus. The queue keeps them; nothing recommends them. */
  unlinked: RevisionItem[];
}

export function topicName(ctx: ContextSnapshot, item: Pick<RevisionItem, "subjectId" | "topicId" | "topic">): string {
  const subject = subjectById(ctx, item.subjectId);
  const id = item.topicId ?? (subject ? resolveTopicId(item, ctx.records.subjects) : null);
  return topicById(subject, id ?? undefined)?.name ?? item.topic;
}

/** The revision queue as the canonical schedule has it, limited to topics still in the syllabus. */
export function revisionWorkload(ctx: ContextSnapshot): RevisionWorkload {
  const { revisions, subjects } = ctx.records;
  return memo("workload", [revisions, subjects, dayKey(ctx.day.today)], () => {
    const linked: { item: RevisionItem; topicId: string | null; subject: Subject }[] = [];
    const unlinked: RevisionItem[] = [];
    for (const item of revisions) {
      const subject = subjects.find((s) => s.id === item.subjectId);
      if (!subject) {
        unlinked.push(item);
        continue;
      }
      if (item.topicId && !subject.topics.some((t) => t.id === item.topicId)) {
        unlinked.push(item);
        continue;
      }
      linked.push({ item, topicId: item.topicId ?? resolveTopicId(item, subjects), subject });
    }
    const b = bucketRevisions(
      linked.map((l) => l.item),
      ctx.day.today,
    );
    const info = new Map(linked.map((l) => [l.item.id, l]));
    const toDue = (item: RevisionItem, bucket: "overdue" | "dueToday"): DueRevision => {
      const l = info.get(item.id)!;
      return {
        item,
        topicId: l.topicId,
        topic: topicById(l.subject, l.topicId ?? undefined)?.name ?? item.topic,
        subjectId: l.subject.id,
        subjectName: l.subject.name,
        bucket,
        overdueDays: bucket === "overdue" ? daysOverdue(item, ctx.day.today) : 0,
      };
    };
    const due = [...b.overdue.map((i) => toDue(i, "overdue")), ...b.dueToday.map((i) => toDue(i, "dueToday"))];
    return {
      due,
      overdue: b.overdue.length,
      dueToday: b.dueToday.length,
      upcoming: b.upcoming.map((item) => {
        const l = info.get(item.id)!;
        return { item, topic: topicById(l.subject, l.topicId ?? undefined)?.name ?? item.topic, subjectName: l.subject.name };
      }),
      unlinked,
    };
  });
}

/* ── the Roadmap ───────────────────────────────────────────── */

export interface Commitment {
  plan: RoadmapPlan;
  item: PlanItem;
  position: number;
  due: "overdue" | "today" | "undated" | "later";
}

const OPEN = new Set(["notStarted", "inProgress"]);

/** Planned work that is still open: dated items on or before today from the current plans, and this week's undated ones. */
export function roadmapCommitments(ctx: ContextSnapshot): { week?: RoadmapPlan; dated: Commitment[]; open: Commitment[] } {
  const plans = ctx.records.plans;
  const now = currentPlans(plans, ctx.day.today);
  const open: Commitment[] = [];
  for (const plan of [now.week, now.month, now.year]) {
    if (!plan) continue;
    (plan.items ?? []).forEach((item, position) => {
      if (!OPEN.has(item.status) || isCarried(plans, item) || item.kind === "objective") return;
      const due = !item.targetDate ? "undated" : item.targetDate < ctx.day.today ? "overdue" : item.targetDate === ctx.day.today ? "today" : "later";
      // Undated work counts only on the week's plan: a month's or year's undated items aren't today's commitments.
      if (due === "undated" && plan !== now.week) return;
      open.push({ plan, item, position, due });
    });
  }
  return {
    week: now.week,
    dated: open.filter((c) => c.due === "overdue" || c.due === "today"),
    open,
  };
}

const REVISE_WORDS = /\brevis(?:e|ed|es|ion|ions|ing)\b/;

/**
 * The due revision a planned item stands for, when the plan says so in so
 * many words: "Revise Parliament" in Polity's plan and Parliament due in the
 * queue. Used only to show the two as one; it never completes anything.
 */
export function revisionPlannedAs(item: PlanItem, due: DueRevision[]): DueRevision | null {
  const title = words(item.title);
  if (!REVISE_WORDS.test(title)) return null;
  const hits = due.filter((d) => (!item.subjectId || item.subjectId === d.subjectId) && words(d.topic).trim().length > 2 && title.includes(words(d.topic)));
  return hits.sort((a, b) => b.topic.length - a.topic.length)[0] ?? null;
}

/* ── goals ─────────────────────────────────────────────────── */

export function goalData(ctx: ContextSnapshot): GoalData {
  const r = ctx.records;
  return { journal: r.journal, subjects: r.subjects, mocks: r.mocks, revisions: r.revisions, books: r.books, currentAffairs: r.currentAffairs, reflections: [], mistakes: r.mistakes, lifeLog: r.lifeLog, plans: r.plans };
}

/** Each visible active goal, measured by the Goals Engine. */
export function goalProgress(ctx: ContextSnapshot): GoalProgress[] {
  const gd = goalData(ctx);
  const r = ctx.records;
  return memo("goals", [r.goals, r.journal, r.revisions, r.plans, r.lifeLog, r.subjects, r.mocks, r.books, r.currentAffairs, r.mistakes, dayKey(ctx.day.today)], () =>
    ctx.records.goals.map((g) => computeGoalProgress(g, gd, ctx.day.today)),
  );
}

/* ── continuing what was being learnt ──────────────────────── */

export interface Continuation {
  subjectId: string;
  subjectName: string;
  day: DayRecord;
  /** The topic to pick up: one in progress, else the next not started in the syllabus list. */
  topic: { id: string; name: string; why: "inProgress" | "nextInList" } | null;
}

export function continuation(ctx: ContextSnapshot, day: DayRecord | null): Continuation | null {
  if (!day) return null;
  const top = day.subjects.find((s) => subjectById(ctx, s.id));
  const subject = subjectById(ctx, top?.id ?? day.completed.find((c) => subjectById(ctx, c.subjectId))?.subjectId);
  if (!subject) return null;
  const done = completionIndex(ctx);
  const inProgress = subject.topics
    .filter((t) => t.status === "learning" && !done.has(t.id))
    .sort((a, b) => (b.lastTouched ?? "").localeCompare(a.lastTouched ?? ""))[0];
  const next = subject.topics.find((t) => t.status === "untouched" && !done.has(t.id));
  const topic = inProgress ? { id: inProgress.id, name: inProgress.name, why: "inProgress" as const } : next ? { id: next.id, name: next.name, why: "nextInList" as const } : null;
  return { subjectId: subject.id, subjectName: subject.name, day, topic };
}
