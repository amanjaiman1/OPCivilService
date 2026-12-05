import type { ChronicleData, ISODate, JournalEntry, Profile, Subject } from "../types";
import { computeGoalProgress, revisionPassesIn, type GoalData, type GoalProgress } from "../goals";
import { bucketRevisions } from "../revision";
import { completedTopicsOf } from "../topics";
import { addDays, normalizeWeekStart, weekStartOf, weeklyTargets } from "../roadmap";
import { matchSubject } from "../intent/subjects";
import { lifeReading, type LifeActivity } from "./readings";
import { daysBetween, formatDate, fromISODate, round, toISODate } from "../utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — Echo's awareness: questions about your own records
   "How much have I studied this week?", "Which topics are due for
   revision?", "Which goals are falling behind?", "What should I focus
   on next?". Each answer is worked out here, deterministically, from
   the account's own records with the engines that already own the
   numbers (the Goals Engine, the revision queue, the pass history), and
   says where its figures come from. Nothing here writes anything, and
   nothing is guessed: a question it can't answer from the records is
   said so, with the nearest one it can.

   Health readings are read only with the health permission Echo asks
   for; the diary's words are never read at all.
   ════════════════════════════════════════════════════════════════ */

export type AwarenessData = Pick<ChronicleData, "journal" | "subjects" | "revisions" | "goals" | "habits" | "plans" | "mocks" | "mistakes" | "lifeLog" | "books" | "currentAffairs" | "reflections"> & {
  profile: Pick<Profile, "weekStart" | "dailyHourTarget">;
};

export interface AwarenessPermissions {
  health: boolean;
}

export type AnswerKind = "study" | "topics" | "revisionDue" | "revisionsDone" | "goals" | "mocks" | "health" | "yesterday" | "next" | "unsupported";

export interface AnswerItem {
  label: string;
  detail?: string;
  href?: string;
}

/** Something to do from an answer: words for the composer, a page, or a Focus session to start. */
export interface EchoAction {
  id: string;
  label: string;
  kind: "compose" | "link" | "focus";
  text?: string;
  href?: string;
  focus?: { subjectId: string | null; topicId: string | null; minutes: number; objective: string };
}

export interface Answer {
  kind: AnswerKind;
  /** The question as Echo read it, so a misreading shows. */
  understood: string;
  headline: string;
  figure?: { value: string; unit: string };
  items: AnswerItem[];
  period?: Period;
  sources: { label: string; href: string }[];
  actions: EchoAction[];
  note?: string;
  /** Set when the answer needs health readings Echo hasn't been allowed to read. */
  needsPermission?: "health";
}

export interface Period {
  start: ISODate;
  end: ISODate;
  /** "this week", "yesterday". */
  label: string;
  /** "Mon 23 Nov – Sun 29 Nov". */
  range: string;
}

/* ── reading the question ──────────────────────────────────── */

const norm = (text: string) => text.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}%.\s-]/gu, " ").replace(/\s+/g, " ").trim();

/** Words that open a question about one's own records. */
const ASKS = /^(?:how|what|which|whats|when|did|have|has|am|do|does|is|are|show|tell|list|give|any|kitna|kitne|kya|kaun)\b|\?\s*$/;

/** Whether the words ask something rather than say something. */
export function isAccountQuestion(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  return ASKS.test(norm(t)) || /\?\s*$/.test(t);
}

function dayLabel(iso: ISODate): string {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
}

/** The period the words name; `fallback` when they name none. */
export function periodOf(n: string, today: ISODate, weekStart: number | undefined, fallback: "today" | "week" | "all" = "today"): Period {
  const make = (start: ISODate, end: ISODate, label: string): Period => ({ start, end, label, range: start === end ? dayLabel(start) : `${dayLabel(start)} – ${dayLabel(end)}` });
  const ws = normalizeWeekStart(weekStart);
  const week = weekStartOf(today, ws);
  const d = fromISODate(today);
  if (/\byesterday\b|\bkal\b/.test(n)) return make(addDays(today, -1), addDays(today, -1), "yesterday");
  if (/\blast week\b|\bprevious week\b|\bpichle hafte\b/.test(n)) return make(addDays(week, -7), addDays(week, -1), "last week");
  if (/\bthis week\b|\bweek\b|\bis hafte\b|\bhafte\b/.test(n)) return make(week, addDays(week, 6), "this week");
  if (/\blast month\b|\bprevious month\b/.test(n)) {
    const start = toISODate(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    return make(start, toISODate(new Date(d.getFullYear(), d.getMonth(), 0)), "last month");
  }
  if (/\bthis month\b|\bmonth\b|\bis mahine\b/.test(n)) return make(toISODate(new Date(d.getFullYear(), d.getMonth(), 1)), toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0)), "this month");
  if (/\btoday\b|\baaj\b|\bso far today\b/.test(n)) return make(today, today, "today");
  if (/\bin total\b|\boverall\b|\ball time\b|\bso far\b|\bever\b|\btill now\b|\bsince i started\b/.test(n)) return make("0000-01-01", today, "so far");
  if (fallback === "week") return make(week, addDays(week, 6), "this week");
  if (fallback === "all") return make("0000-01-01", today, "so far");
  return make(today, today, "today");
}

const inside = (date: ISODate, p: Period, today: ISODate) => date >= p.start && date <= (p.end > today ? today : p.end);
const hrs = (h: number) => `${round(h, 1)} ${round(h, 1) === 1 ? "hour" : "hours"}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function subjectIn(n: string, subjects: Subject[]): Subject | null {
  const m = matchSubject(n, subjects.map((s) => ({ id: s.id, name: s.name })));
  return m && m.kind === "one" ? (subjects.find((s) => s.id === m.subject.id) ?? null) : null;
}

/* ── the answers ───────────────────────────────────────────── */

function studyAnswer(n: string, data: AwarenessData, today: ISODate): Answer {
  const period = periodOf(n, today, data.profile.weekStart, "today");
  const subject = subjectIn(n, data.subjects);
  const days = data.journal.filter((e) => inside(e.date, period, today));
  let total = 0;
  const bySubject = new Map<string, number>();
  for (const e of days) {
    const blocks = (e.blocks ?? []).filter((b) => b && Number(b.hours) > 0);
    if (!blocks.length && e.totalHours > 0) bySubject.set("", (bySubject.get("") ?? 0) + e.totalHours);
    for (const b of blocks) bySubject.set(b.subjectId || "", (bySubject.get(b.subjectId || "") ?? 0) + b.hours);
  }
  for (const h of bySubject.values()) total += h;
  const name = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? (id ? "A removed subject" : "No subject");
  const sources = [{ label: "Daily Journal", href: "/journal" }];
  if (subject) {
    const h = round(bySubject.get(subject.id) ?? 0, 2);
    return {
      kind: "study",
      understood: `How much ${subject.name} you studied ${period.label}`,
      headline: h > 0 ? `You've studied ${subject.name} for ${hrs(h)} ${period.label}.` : `No ${subject.name} study is recorded ${period.label}.`,
      figure: { value: String(round(h, 1)), unit: "hours" },
      items: [],
      period,
      sources,
      actions: h > 0 ? [] : [{ id: "log-subject", label: `Record ${subject.name} study`, kind: "compose", text: `I studied ${subject.name} for an hour today` }],
    };
  }
  const items = [...bySubject.entries()].sort((a, b) => b[1] - a[1]).map(([id, h]) => ({ label: name(id), detail: hrs(h) }));
  const target = data.profile.dailyHourTarget;
  return {
    kind: "study",
    understood: `How much you studied ${period.label}`,
    headline: total > 0 ? `You've studied ${hrs(total)} ${period.label}.` : `No study time is recorded ${period.label}.`,
    figure: { value: String(round(total, 1)), unit: "hours" },
    items,
    period,
    sources,
    note: period.label === "today" && target ? `Your daily target is ${hrs(target)}.` : undefined,
    actions: total > 0 ? [] : [{ id: "log-study", label: "Record today's study", kind: "compose", text: "Today I studied Polity for two hours" }],
  };
}

function topicsAnswer(n: string, data: AwarenessData, today: ISODate): Answer {
  const period = periodOf(n, today, data.profile.weekStart, "week");
  const subject = subjectIn(n, data.subjects);
  const seen = new Map<string, { name: string; date: ISODate; subjectId?: string }>();
  for (const e of data.journal) {
    if (!inside(e.date, period, today)) continue;
    for (const c of completedTopicsOf(e)) {
      if (subject && c.subjectId !== subject.id) continue;
      const key = c.topicId ?? `${c.subjectId ?? ""}|${c.name.toLowerCase()}`;
      if (!seen.has(key)) seen.set(key, { name: c.name, date: e.date, subjectId: c.subjectId });
    }
  }
  const list = [...seen.values()].sort((a, b) => b.date.localeCompare(a.date));
  const what = subject ? `${subject.name} topics` : "topics";
  return {
    kind: "topics",
    understood: `How many ${what} you completed ${period.label}`,
    headline: list.length ? `You've completed ${plural(list.length, subject ? `${subject.name} topic` : "topic")} ${period.label}.` : `No ${what} are recorded as completed ${period.label}.`,
    figure: { value: String(list.length), unit: list.length === 1 ? "topic" : "topics" },
    items: list.slice(0, 8).map((t) => ({ label: t.name, detail: `${formatDate(t.date)}${!subject && t.subjectId ? ` · ${data.subjects.find((s) => s.id === t.subjectId)?.name ?? ""}` : ""}`, href: `/journal/${t.date}` })),
    period,
    sources: [{ label: "Daily Journal", href: "/journal" }, { label: "Subject Progress", href: "/subjects" }],
    actions: [],
  };
}

function revisionDueAnswer(data: AwarenessData, today: ISODate): Answer {
  const b = bucketRevisions(data.revisions, today);
  const due = [...b.overdue, ...b.dueToday];
  const name = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? "";
  const first = due[0];
  return {
    kind: "revisionDue",
    understood: "Which topics are due for revision",
    headline: due.length
      ? `${plural(due.length, "topic")} ${due.length === 1 ? "is" : "are"} due for revision${b.overdue.length ? `, ${b.overdue.length} of them overdue` : ""}.`
      : b.upcoming.length
        ? `Nothing is due today. The next revision is ${b.upcoming[0].topic}, on ${formatDate(b.upcoming[0].nextDue)}.`
        : "Your revision queue is empty.",
    figure: { value: String(due.length), unit: due.length === 1 ? "topic" : "topics" },
    items: due.slice(0, 8).map((r) => ({ label: r.topic, detail: `${name(r.subjectId)}${r.nextDue < today ? ` · overdue since ${formatDate(r.nextDue)}` : " · due today"}`, href: "/revision" })),
    sources: [{ label: "Revision Tracker", href: "/revision" }],
    actions: first
      ? [
          { id: "revise-first", label: `Record a revision of ${first.topic}`, kind: "compose", text: `I revised ${first.topic} today` },
          { id: "focus-first", label: `Focus on ${first.topic} for 25 minutes`, kind: "focus", focus: { subjectId: first.subjectId, topicId: first.topicId ?? null, minutes: 25, objective: `Revise ${first.topic}` } },
          { id: "queue", label: "Open the revision queue", kind: "link", href: "/revision" },
        ]
      : [{ id: "queue", label: "Open the revision queue", kind: "link", href: "/revision" }],
  };
}

function revisionsDoneAnswer(n: string, data: AwarenessData, today: ISODate): Answer {
  const period = periodOf(n, today, data.profile.weekStart, "week");
  const subject = subjectIn(n, data.subjects);
  const passes = revisionPassesIn(data, { start: period.start, end: period.end }, today).filter((p) => !subject || p.subjectId === subject.id);
  const topics = new Set(passes.map((p) => p.topic));
  const what = subject ? `${subject.name} topics` : "topics";
  return {
    kind: "revisionsDone",
    understood: `How many ${what} you revised ${period.label}`,
    headline: topics.size ? `You've revised ${plural(topics.size, subject ? `${subject.name} topic` : "topic")} ${period.label}, in ${plural(passes.length, "revision pass", "revision passes")}.` : `No revisions of ${what} are recorded ${period.label}.`,
    figure: { value: String(topics.size), unit: topics.size === 1 ? "topic" : "topics" },
    items: [],
    period,
    sources: [{ label: "Revision Tracker", href: "/revision" }, { label: "Daily Journal", href: "/journal" }],
    note: "A topic revised on two days is one topic and two passes.",
    actions: [],
  };
}

function goalData(data: AwarenessData): GoalData {
  return { journal: data.journal, subjects: data.subjects, mocks: data.mocks, revisions: data.revisions, books: data.books, currentAffairs: data.currentAffairs, reflections: data.reflections, mistakes: data.mistakes, lifeLog: data.lifeLog, plans: data.plans };
}

/** Active goals as the Goals Engine reads them. Goals read from My Health need the health permission to be shown. */
export function activeGoalProgress(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): GoalProgress[] {
  const gd = goalData(data);
  return data.goals
    .filter((g) => g.status === "Active")
    .map((g) => computeGoalProgress(g, gd, today))
    .filter((p) => permissions.health || p.metric.privacy !== "health");
}

function goalsAnswer(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): Answer {
  const all = activeGoalProgress(data, today, permissions);
  const slipping = all.filter((p) => p.health === "behind" || p.health === "atRisk" || p.health === "missed").sort((a, b) => (a.daysToDeadline ?? 999) - (b.daysToDeadline ?? 999));
  const figure = (p: GoalProgress) => (p.current == null ? "nothing recorded" : `${round(p.current, 1)}${p.target != null ? ` of ${round(p.target, 1)}` : ""} ${p.goal.unit || p.metric.unit}`.trim());
  const hidden = data.goals.filter((g) => g.status === "Active").length - all.length;
  return {
    kind: "goals",
    understood: "Which goals are falling behind",
    headline: !all.length
      ? "You have no active goals."
      : slipping.length
        ? `${plural(slipping.length, "goal")} ${slipping.length === 1 ? "is" : "are"} behind the pace ${slipping.length === 1 ? "it needs" : "they need"}.`
        : `All ${plural(all.length, "active goal")} ${all.length === 1 ? "is" : "are"} on track.`,
    items: (slipping.length ? slipping : all).slice(0, 6).map((p) => ({
      label: p.goal.title,
      detail: `${figure(p)}${p.requiredPerDay != null && p.window.daysLeft > 0 && p.health !== "missed" ? ` · ${round(p.requiredPerDay, 1)} a day for ${plural(p.window.daysLeft, "day")} would reach it` : p.health === "missed" ? " · its period ended short" : ""}`,
      href: `/goals?goal=${p.goal.id}`,
    })),
    sources: [{ label: "Short Term Goals", href: "/goals" }],
    note: hidden > 0 ? `${plural(hidden, "goal")} read from My Health ${hidden === 1 ? "isn't" : "aren't"} shown without your permission to read health readings.` : undefined,
    actions: [{ id: "goals", label: "Open Short Term Goals", kind: "link", href: "/goals" }],
  };
}

function mocksAnswer(n: string, data: AwarenessData, today: ISODate): Answer {
  const period = periodOf(n, today, data.profile.weekStart, "all");
  const list = data.mocks.filter((m) => inside(m.date, period, today)).sort((a, b) => b.date.localeCompare(a.date));
  const pcts = list.filter((m) => m.max > 0).map((m) => (m.score / m.max) * 100);
  const average = pcts.length ? round(pcts.reduce((a, b) => a + b, 0) / pcts.length, 1) : null;
  return {
    kind: "mocks",
    understood: `How many mocks you attempted ${period.label}`,
    headline: list.length ? `You've attempted ${plural(list.length, "mock")} ${period.label}${average != null ? `, averaging ${average}%` : ""}.` : `No mocks are recorded ${period.label}.`,
    figure: { value: String(list.length), unit: list.length === 1 ? "mock" : "mocks" },
    items: list.slice(0, 5).map((m) => ({ label: m.name, detail: `${formatDate(m.date)} · ${m.score} of ${m.max}${m.max > 0 ? ` (${round((m.score / m.max) * 100, 1)}%)` : ""}`, href: "/mocks" })),
    period,
    sources: [{ label: "Mock Tests", href: "/mocks" }],
    note: "Each mock counts as its score out of its own maximum.",
    actions: list.length ? [] : [{ id: "mock", label: "Record a mock", kind: "compose", text: "I took a Prelims GS mock today and scored 92 out of 200" }],
  };
}

const HEALTH: { test: RegExp; kind: LifeActivity; what: string; unit: string; sum: boolean }[] = [
  { test: /\bran\b|\brun(?:ning)?\b|\bjog/, kind: "run", what: "run", unit: "km", sum: true },
  { test: /\bwalk/, kind: "walk", what: "walked", unit: "km", sum: true },
  { test: /\bexercis|\bwork(?:ed)? ?out|\bgym\b/, kind: "exercise", what: "exercised", unit: "minutes", sum: true },
  { test: /\bmeditat/, kind: "meditation", what: "meditated", unit: "minutes", sum: true },
  { test: /\bwater\b|\bdrunk\b|\bdrank\b/, kind: "water", what: "water a day, on average", unit: "litres", sum: false },
  { test: /\bslept\b|\bsleep/, kind: "sleep", what: "sleep a night, on average", unit: "hours", sum: false },
  { test: /\bscreen/, kind: "screen", what: "screen time a day, on average", unit: "minutes", sum: false },
];

function healthAnswer(n: string, data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): Answer | null {
  const h = HEALTH.find((x) => x.test.test(n));
  if (!h) return null;
  const period = periodOf(n, today, data.profile.weekStart, "week");
  if (!permissions.health) {
    return {
      kind: "health",
      understood: `Your ${h.kind === "run" ? "running" : h.kind} ${period.label}`,
      headline: "That's a health reading. Allow Echo to read health readings for this sitting, and ask again.",
      items: [],
      period,
      sources: [{ label: "My Health", href: "/wellbeing" }],
      actions: [{ id: "health", label: "Open My Health", kind: "link", href: "/wellbeing" }],
      needsPermission: "health",
    };
  }
  const readings = data.lifeLog.filter((e) => inside(e.date, period, today)).map((e) => lifeReading(e, h.kind)).filter((v): v is number => v !== null);
  const value = readings.length ? (h.sum ? readings.reduce((a, b) => a + b, 0) : readings.reduce((a, b) => a + b, 0) / readings.length) : null;
  const shown = value == null ? null : round(value, h.unit === "km" || h.unit === "litres" ? 2 : 1);
  return {
    kind: "health",
    understood: `Your ${h.kind === "run" ? "running" : h.kind} ${period.label}`,
    headline:
      shown == null
        ? `Nothing is recorded for that ${period.label}.`
        : h.sum
          ? `You've ${h.what} ${shown} ${h.unit} ${period.label}, over ${plural(readings.length, "day")}.`
          : `${shown} ${h.unit} of ${h.what} ${period.label}, from ${plural(readings.length, "day")} recorded.`,
    figure: shown == null ? undefined : { value: String(shown), unit: h.unit },
    items: [],
    period,
    sources: [{ label: "My Health", href: "/wellbeing" }],
    note: h.sum ? undefined : "Days left blank are unknown, so they aren't in the average.",
    actions: [],
  };
}

/* ── memory: what the records say happened, and what comes next ── */

export interface LearningMemory {
  today: ISODate;
  yesterday: { date: ISODate; hours: number; subjects: { id: string; name: string; hours: number }[]; topics: { name: string; topicId?: string; subjectId?: string }[] } | null;
  /** Topics finished yesterday whose first revision is due today. */
  revisitToday: string[];
  dueToday: number;
  overdue: number;
  firstDue: { topic: string; subjectId: string; topicId: string | null } | null;
  /** This week's Roadmap targets still open, soonest first. */
  planned: { title: string; subjectId?: string; targetDate?: ISODate; overdue: boolean }[];
  slippingGoals: GoalProgress[];
  /** The most recent journal day before today, if there is one. */
  lastStudied: { date: ISODate; subjectNames: string[] } | null;
  hasAnyRecord: boolean;
}

function dayOf(data: AwarenessData, date: ISODate): JournalEntry | undefined {
  return data.journal.find((e) => e.date === date);
}

export function learningMemory(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): LearningMemory {
  const yesterdayDate = addDays(today, -1);
  const y = dayOf(data, yesterdayDate);
  const nameOf = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? "";
  const subjectsOf = (e: JournalEntry) => {
    const m = new Map<string, number>();
    for (const b of e.blocks ?? []) if (b && b.subjectId && Number(b.hours) > 0) m.set(b.subjectId, (m.get(b.subjectId) ?? 0) + b.hours);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([id, hours]) => ({ id, name: nameOf(id), hours: round(hours, 2) }));
  };
  const yesterday = y && (y.totalHours > 0 || completedTopicsOf(y).length)
    ? { date: yesterdayDate, hours: y.totalHours, subjects: subjectsOf(y), topics: completedTopicsOf(y).map((c) => ({ name: c.name, topicId: c.topicId, subjectId: c.subjectId })) }
    : null;
  const b = bucketRevisions(data.revisions, today);
  const revisitToday = (yesterday?.topics ?? []).filter((t) => t.topicId && b.dueToday.some((r) => r.topicId === t.topicId)).map((t) => t.name);
  const first = b.overdue[0] ?? b.dueToday[0] ?? null;
  const planned = weeklyTargets(data.plans, today)
    .flatMap((g) => g.items)
    .filter((i) => i.status !== "completed")
    .map((i) => ({ title: i.title, subjectId: i.subjectId, targetDate: i.targetDate, overdue: Boolean(i.targetDate && i.targetDate < today) }))
    .slice(0, 5);
  const before = [...data.journal].filter((e) => e.date < today && e.totalHours > 0).sort((a, b2) => b2.date.localeCompare(a.date))[0];
  return {
    today,
    yesterday,
    revisitToday,
    dueToday: b.dueToday.length,
    overdue: b.overdue.length,
    firstDue: first ? { topic: first.topic, subjectId: first.subjectId, topicId: first.topicId ?? null } : null,
    planned,
    slippingGoals: activeGoalProgress(data, today, permissions).filter((p) => p.health === "behind" || p.health === "atRisk").sort((a, c) => (a.daysToDeadline ?? 999) - (c.daysToDeadline ?? 999)),
    lastStudied: before ? { date: before.date, subjectNames: subjectsOf(before).map((s) => s.name).filter(Boolean) } : null,
    hasAnyRecord: data.journal.length + data.goals.length + data.revisions.length + data.habits.length + data.lifeLog.length + data.mocks.length > 0,
  };
}

/* ── what to do next, and why ──────────────────────────────── */

export interface Recommendation {
  id: string;
  title: string;
  /** Why, from the records: never a judgement of the student. */
  reason: string;
  action: EchoAction;
}

/**
 * What the records suggest doing next, most pressing first, each with its
 * reason. `minutes` (time the student said they have) sizes the Focus
 * session offered. Nothing is ranked by anything the records don't show.
 */
export function recommendations(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions, minutes?: number): Recommendation[] {
  const m = learningMemory(data, today, permissions);
  const out: Recommendation[] = [];
  const len = minutes && minutes >= 10 ? Math.min(minutes, 180) : 25;
  if (m.overdue + m.dueToday > 0 && m.firstDue) {
    out.push({
      id: "revise",
      title: m.overdue ? `Revise ${plural(m.overdue, "overdue topic")}` : `Revise ${plural(m.dueToday, "topic")} due today`,
      reason: m.overdue ? `They're past the day your revision schedule set; ${m.firstDue.topic} has waited longest.` : `Your revision schedule has them due today, starting with ${m.firstDue.topic}.`,
      action: { id: "focus-revise", label: `Focus on ${m.firstDue.topic} for ${len} minutes`, kind: "focus", focus: { subjectId: m.firstDue.subjectId, topicId: m.firstDue.topicId, minutes: len, objective: `Revise ${m.firstDue.topic}` } },
    });
  }
  const planned = m.planned.find((p) => p.overdue || p.targetDate === today) ?? m.planned[0];
  if (planned) {
    out.push({
      id: "planned",
      title: planned.title,
      reason: planned.overdue ? `It's on this week's Roadmap and its date, ${formatDate(planned.targetDate!)}, has passed.` : planned.targetDate === today ? "It's on this week's Roadmap for today." : "It's still open on this week's Roadmap.",
      action: { id: "focus-planned", label: `Focus on it for ${len} minutes`, kind: "focus", focus: { subjectId: planned.subjectId ?? null, topicId: null, minutes: len, objective: planned.title } },
    });
  }
  const goal = m.slippingGoals[0];
  if (goal) {
    const per = goal.requiredPerDay != null && goal.window.daysLeft > 0 ? ` About ${round(goal.requiredPerDay, 1)} ${goal.goal.unit || goal.metric.unit} a day for the ${plural(goal.window.daysLeft, "day")} left would reach it.` : "";
    out.push({
      id: "goal",
      title: goal.goal.title,
      reason: `This goal is behind the pace it needs.${per}`,
      action: { id: "goal-open", label: "Open the goal", kind: "link", href: `/goals?goal=${goal.goal.id}` },
    });
  }
  // A subject studied in the last two months but not in the last week, with topics left to finish.
  const recent = new Map<string, ISODate>();
  for (const e of data.journal) {
    if (daysBetween(e.date, today) > 60 || e.date > today) continue;
    for (const bl of e.blocks ?? []) if (bl?.subjectId && Number(bl.hours) > 0 && (recent.get(bl.subjectId) ?? "") < e.date) recent.set(bl.subjectId, e.date);
  }
  const resting = [...recent.entries()]
    .filter(([id, last]) => daysBetween(last, today) >= 7 && data.subjects.find((s) => s.id === id)?.topics.some((t) => t.status === "untouched" || t.status === "learning"))
    .sort((a, b) => a[1].localeCompare(b[1]))[0];
  if (resting) {
    const s = data.subjects.find((x) => x.id === resting[0])!;
    out.push({
      id: "balance",
      title: `Return to ${s.name}`,
      reason: `Your journal last has ${s.name} on ${formatDate(resting[1])}, ${daysBetween(resting[1], today)} days ago, and it still has topics to finish.`,
      action: { id: "focus-balance", label: `Focus on ${s.name} for ${len} minutes`, kind: "focus", focus: { subjectId: s.id, topicId: null, minutes: len, objective: `Study ${s.name}` } },
    });
  }
  // The latest mock's weak areas, when it named them.
  const lastMock = [...data.mocks].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (lastMock?.weakAreas?.length && daysBetween(lastMock.date, today) <= 14) {
    out.push({
      id: "mock",
      title: `Work on ${lastMock.weakAreas[0]}`,
      reason: `Your mock on ${formatDate(lastMock.date)} lists it as a weak area.`,
      action: { id: "focus-mock", label: `Focus on it for ${len} minutes`, kind: "focus", focus: { subjectId: null, topicId: null, minutes: len, objective: lastMock.weakAreas[0] } },
    });
  }
  return out;
}

function nextAnswer(n: string, data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): Answer {
  const said = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)\b/.exec(n);
  const minutes = said ? Math.round(Number(said[1]) * (/^h/.test(said[2]) ? 60 : 1)) : undefined;
  const recs = recommendations(data, today, permissions, minutes);
  return {
    kind: "next",
    understood: minutes ? `What to focus on next, with ${minutes} minutes` : "What to focus on next",
    headline: recs.length ? recs[0].title : "Nothing is pressing in your records right now.",
    items: recs.slice(0, 3).map((r) => ({ label: r.title, detail: r.reason })),
    sources: [{ label: "Revision Tracker", href: "/revision" }, { label: "Roadmap", href: "/roadmap" }, { label: "Short Term Goals", href: "/goals" }],
    actions: recs.slice(0, 3).map((r) => r.action),
    note: recs.length ? "Worked out from your revision queue, this week's Roadmap, your goals, your recent study and your latest mock." : "Record your day or plan your week, and Echo can suggest what comes next.",
  };
}

function yesterdayAnswer(data: AwarenessData, today: ISODate): Answer {
  const m = learningMemory(data, today, { health: false });
  const y = m.yesterday;
  if (!y) {
    return {
      kind: "yesterday",
      understood: "What you studied yesterday",
      headline: "Nothing is recorded for yesterday.",
      items: [],
      sources: [{ label: "Daily Journal", href: "/journal" }],
      note: m.lastStudied ? `Your last recorded study day was ${formatDate(m.lastStudied.date)}${m.lastStudied.subjectNames.length ? `: ${m.lastStudied.subjectNames.join(", ")}` : ""}.` : undefined,
      actions: [{ id: "log-yesterday", label: "Record yesterday", kind: "compose", text: "Yesterday I studied Polity for two hours" }],
    };
  }
  return {
    kind: "yesterday",
    understood: "What you studied yesterday",
    headline: y.hours > 0 ? `Yesterday you studied ${hrs(y.hours)}${y.subjects.length ? `: ${y.subjects.map((s) => s.name).join(", ")}` : ""}.` : "Yesterday's journal has no study hours.",
    items: [...y.subjects.map((s) => ({ label: s.name, detail: hrs(s.hours) })), ...y.topics.map((t) => ({ label: t.name, detail: "completed" }))],
    sources: [{ label: "Daily Journal", href: `/journal/${y.date}` }],
    note: m.revisitToday.length ? `${m.revisitToday.join(", ")} ${m.revisitToday.length === 1 ? "has its" : "have their"} first revision due today.` : undefined,
    actions: [],
  };
}

/** The questions Echo answers, for "What can I ask?" and for the unsupported answer. */
export const ANSWERABLE = [
  "How much have I studied today?",
  "How much Polity have I studied this week?",
  "How many topics have I completed this month?",
  "Which topics are due for revision?",
  "How many Polity topics have I revised this week?",
  "Which goals are falling behind?",
  "How many mocks have I attempted?",
  "What did I study yesterday?",
  "What should I focus on next?",
  "How far have I run this week?",
] as const;

/**
 * The answer to a question about the account's own records, or null when the
 * words aren't a question. A question Echo can't answer from the records
 * gets an `unsupported` answer naming what it can answer instead.
 */
export function answerQuestion(text: string, data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): Answer | null {
  if (!isAccountQuestion(text)) return null;
  const n = norm(text);
  if (/\b(?:what|which)\b.*\b(?:should|shall|can|do)\b.*\b(?:focus|study|do|work on|revise next|start)\b.*\bnext\b|\bwhat(?:s| is)? next\b|\bwhat should i (?:focus on|study|do|work on)\b|\b(?:recommend|suggest)\b/.test(n) && !/\bdue\b/.test(n)) return nextAnswer(n, data, today, permissions);
  if (/\b(?:due|overdue|pending)\b.*\brevis|\brevis\w*\b.*\b(?:due|overdue|pending|today)\b|\bwhat (?:topics )?should i revise\b|\brevision queue\b/.test(n) && !/\bhave i revised\b|\bdid i revise\b|\bhow many\b.*\brevised\b/.test(n)) return revisionDueAnswer(data, today);
  if (/\brevised\b|\brevisions\b|\brevision passes\b/.test(n)) return revisionsDoneAnswer(n, data, today);
  if (/\bwhat did i (?:study|do|finish|complete)\b.*\byesterday\b|\byesterday\b.*\bwhat did i\b/.test(n)) return yesterdayAnswer(data, today);
  if (/\btopics?\b/.test(n) && /\b(?:complet|finish|done|cover)/.test(n)) return topicsAnswer(n, data, today);
  if (/\bgoals?\b/.test(n)) return goalsAnswer(data, today, permissions);
  if (/\bmocks?\b|\bmock tests?\b|\btests?\b/.test(n)) return mocksAnswer(n, data, today);
  const health = healthAnswer(n, data, today, permissions);
  if (health) return health;
  if (/\bstud(?:y|ied|ying)\b|\bhours?\b|\bpadha|\bpadhai/.test(n)) return studyAnswer(n, data, today);
  return {
    kind: "unsupported",
    understood: text.trim(),
    headline: "Echo can't answer that from your records yet.",
    items: ANSWERABLE.slice(0, 5).map((q) => ({ label: q })),
    sources: [],
    note: "These are questions Echo can answer from what you've recorded.",
    actions: ANSWERABLE.slice(0, 3).map((q, i) => ({ id: `ask-${i}`, label: q, kind: "compose" as const, text: q })),
  };
}
