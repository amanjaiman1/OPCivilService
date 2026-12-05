import type { ChronicleData, CoachLog, EchoReceipt, ISODate, JournalEntry, Profile, Subject } from "../types";
import type { ContextSnapshot, ContinuityFeatures, EchoAction, EvidenceRef, LearningSummary, Recommendation, ScopeMode, SubjectLearning } from "../continuity/types";
import { buildContext, type ContextInput } from "../continuity/context";
import { prioritize } from "../continuity/priority";
import { dailyBriefing } from "../continuity/briefing";
import { learningSummary, measureText, subjectLearning } from "../continuity/learning";
import { continuation, lastRecorded, revisionWorkload } from "../continuity/selectors";
import type { Availability } from "../continuity/availability";
import type { Estimates } from "../continuity/work";
import { runScenario, scenarioBase, scenarioGoals, type ScenarioAsk, type ScenarioParams } from "../continuity/foresight";
import { goalRefOf, resolveGoal, type ConversationRead, type GoalPick } from "../continuity/conversation";
import { echoSaves, studyReductions } from "../continuity/saves";
import { quantityOf } from "../continuity/quantity";
import { describeTarget, evaluateDay, habitContext } from "../habit-engine";
import { datesIn } from "../continuity/capacity";
import { readPlanningWords, type PlanningRead } from "../continuity/plan-words";
import { workloadWords } from "../continuity/planner";
import { formatAmount, formatMinutes, formatPace } from "../continuity/quantity";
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

   ECHO CONTINUITY: what to do next, what's completed or pending, where a
   subject was left and why a suggestion is relevant are answered from
   the shared Continuity context (lib/continuity), the same one Echo's
   briefing and Learning Map read, so the three never disagree.
   ════════════════════════════════════════════════════════════════ */

export type AwarenessData = Pick<ChronicleData, "journal" | "subjects" | "revisions" | "goals" | "habits" | "plans" | "mocks" | "mistakes" | "lifeLog" | "books" | "currentAffairs" | "reflections"> & {
  profile: Pick<Profile, "weekStart" | "dailyHourTarget"> & Partial<Pick<Profile, "examDate" | "targetExam" | "timezone" | "optionalSubject" | "focus">>;
  /** The Study Coach's log: decisions about recommendations ("Not now") hold here too. */
  coach?: CoachLog;
};

export interface AwarenessPermissions {
  health: boolean;
}

export type AnswerKind =
  | "study"
  | "topics"
  | "revisionDue"
  | "revisionsDone"
  | "goals"
  | "mocks"
  | "health"
  | "yesterday"
  | "next"
  | "completed"
  | "pending"
  | "leftOff"
  | "subject"
  | "why"
  | "scenario"
  /** ECHO CONTINUITY · ONE ECHO: one goal, how it's going. */
  | "goal"
  /** Which one: a few meaningful choices, when the words fit more than one record, or none. */
  | "clarify"
  /** Why a figure is what it is: a goal's, a habit's. */
  | "explain"
  | "unsupported";

export interface AnswerItem {
  label: string;
  detail?: string;
  href?: string;
}

/** Something to do from an answer: words for the composer, a page, a Focus session to start, or the Learning Map. */
export type { EchoAction } from "../continuity/types";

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
  /** The recommendation the answer leads with, so "Why?" can explain that one. */
  recommendation?: { id: string; fingerprint: string };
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
const ASKS = /^(?:how|what|which|whats|when|where|why|did|have|has|am|do|does|is|are|show|tell|list|give|any|kitna|kitne|kya|kaun)\b|\?\s*$/;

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

/** Due and overdue revision, from the canonical schedule, for topics still in the syllabus (the same reading as the briefing and the Learning Map). */
function revisionDueAnswer(ctx: ContextSnapshot, overdueOnly: boolean): Answer {
  const w = revisionWorkload(ctx);
  const due = overdueOnly ? w.due.filter((d) => d.bucket === "overdue") : w.due;
  const first = due[0];
  const minutes = ctx.availability?.minutes ?? 25;
  const headline = overdueOnly
    ? due.length
      ? `${plural(due.length, "topic")} ${due.length === 1 ? "is" : "are"} overdue for revision.`
      : w.dueToday
        ? `Nothing is overdue. ${plural(w.dueToday, "topic")} ${w.dueToday === 1 ? "is" : "are"} due today.`
        : "Nothing is overdue for revision."
    : due.length
      ? `${plural(due.length, "topic")} ${due.length === 1 ? "is" : "are"} due for revision${w.overdue ? `, ${w.overdue} of them overdue` : ""}.`
      : w.upcoming.length
        ? `Nothing is due today. The next revision is ${w.upcoming[0].topic}, on ${formatDate(w.upcoming[0].item.nextDue)}.`
        : "Your revision queue is empty.";
  const queue: EchoAction = { id: "queue", label: "View revision", kind: "link", href: "/revision" };
  return {
    kind: "revisionDue",
    understood: overdueOnly ? "Which topics are overdue for revision" : "Which topics are due for revision",
    headline,
    figure: { value: String(due.length), unit: due.length === 1 ? "topic" : "topics" },
    items: due.slice(0, 8).map((d) => ({ label: d.topic, detail: `${d.subjectName}${d.bucket === "overdue" ? ` · overdue since ${formatDate(d.item.nextDue)}` : " · due today"}`, href: "/revision" })),
    sources: [{ label: "Revision Tracker", href: "/revision" }],
    ...(w.unlinked.length
      ? { note: `${plural(w.unlinked.length, "item")} in your revision queue ${w.unlinked.length === 1 ? "is for a topic" : "are for topics"} no longer in your syllabus, so ${w.unlinked.length === 1 ? "it isn't" : "they aren't"} counted here.` }
      : {}),
    actions: first
      ? [
          { id: "revise-first", label: `Record a revision of ${first.topic}`, kind: "compose", text: `I revised ${first.topic} today` },
          ...(ctx.features.focus ? [{ id: "focus-first", label: `Prepare Focus: revise ${first.topic}, ${minutes} min`, kind: "focus" as const, focus: { subjectId: first.subjectId, topicId: first.topicId, minutes, objective: `Revise ${first.topic}` } }] : []),
          queue,
        ]
      : [queue],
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

/* ── the shared context ────────────────────────────────────── */

/** Who is asking, and how current their records are, so an answer says where its figures stand. */
export interface AnswerScope {
  accountId: string | null;
  mode: ScopeMode;
  sync?: ContextInput["sync"];
  features?: Partial<ContinuityFeatures>;
}

export interface AnswerOptions {
  scope?: AnswerScope;
  /** The recommendation the student last saw, for "Why is this relevant?". */
  recommendationId?: string | null;
  /** ECHO CONTINUITY · HORIZON: the time and estimates the student gave this sitting, for what-if answers. */
  planning?: { availability: Availability; estimates: Estimates };
}

/**
 * The ECHO CONTINUITY context for these records. Echo's answers, its
 * briefing and its Learning Map all read this one context through the same
 * selectors, so they can't disagree.
 */
export function contextFor(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions, opts: { minutes?: number | null; scope?: AnswerScope } = {}): ContextSnapshot {
  const s = opts.scope;
  return buildContext({ accountId: s?.accountId ?? null, mode: s?.mode ?? "local", hydrated: true, sync: s?.sync ?? null, today, permissions, features: s?.features, availabilityMinutes: opts.minutes ?? null, source: data });
}

/* ── what to do next, and why ──────────────────────────────── */

/**
 * What the records suggest doing next, most pressing first (the priority
 * engine's classes 1–4, lib/continuity/priority.ts), each with its reason
 * and its evidence. `minutes` (time the student said they have) sizes the
 * Focus session offered. A recommendation the student put away ("Not now")
 * stays away while its evidence is unchanged.
 */
export function recommendations(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions, minutes?: number, scope?: AnswerScope): Recommendation[] {
  return prioritize(contextFor(data, today, permissions, { minutes, scope })).ranked;
}

function minutesSaid(n: string): number | undefined {
  const m = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)\b/.exec(n);
  return m ? Math.round(Number(m[1]) * (/^h/.test(m[2]) ? 60 : 1)) : undefined;
}

const refOf = (r: Recommendation) => ({ id: r.id, fingerprint: r.fingerprint });
const PLAN_SOURCES = [
  { label: "Revision Tracker", href: "/revision" },
  { label: "Roadmap", href: "/roadmap" },
  { label: "Short Term Goals", href: "/goals" },
];

function nextAnswer(ctx: ContextSnapshot, minutes: number | undefined): Answer {
  const recs = prioritize(ctx).ranked;
  return {
    kind: "next",
    understood: minutes ? `What to focus on next, with ${minutes} minutes` : "What to focus on next",
    headline: recs.length ? recs[0].title : "Nothing is pressing in your records right now.",
    items: recs.slice(0, 3).map((r) => ({ label: r.title, detail: r.conflict ? `${r.reason} ${r.conflict}` : r.reason })),
    sources: PLAN_SOURCES,
    actions: recs
      .slice(0, 3)
      .map((r) => r.actions[0])
      .filter((a): a is EchoAction => Boolean(a)),
    note: recs.length
      ? "Worked out from your revision schedule, your Roadmap, your goals and what you last studied, in that order."
      : "Record your day or plan your week, and Echo can suggest what comes next.",
    ...(recs[0] ? { recommendation: refOf(recs[0]) } : {}),
  };
}

const PAGES: Record<EvidenceRef["source"]["collection"], { label: string; href: string }> = {
  journal: { label: "Daily Journal", href: "/journal" },
  revisions: { label: "Revision Tracker", href: "/revision" },
  subjects: { label: "Subject Progress", href: "/subjects" },
  plans: { label: "Roadmap", href: "/roadmap" },
  goals: { label: "Short Term Goals", href: "/goals" },
  focus: { label: "Focus", href: "/focus" },
  profile: { label: "Settings", href: "/settings" },
};

const CLASS_WORDS: Record<Recommendation["class"], string> = {
  1: "revision that is due, or a date that has come",
  2: "work you committed to that is still open",
  3: "a goal behind the pace it needs",
  4: "continuing what you were learning",
  5: "a first step",
};

/** "Why is this relevant?": the reason and the records behind the recommendation the student saw, or the current first one. */
function whyAnswer(ctx: ContextSnapshot, id: string | null | undefined): Answer {
  const p = prioritize(ctx);
  const asked = id ? [...p.ranked, ...p.firstSteps, ...p.hidden].find((r) => r.id === id) : undefined;
  const rec = asked ?? p.ranked[0] ?? p.firstSteps[0];
  if (!rec) return { kind: "why", understood: "Why Echo suggests something", headline: "There's no suggestion to explain just now.", items: [], sources: [], actions: [] };
  const stale = Boolean(id && !asked);
  return {
    kind: "why",
    understood: `Why Echo suggests “${rec.title}”`,
    headline: rec.reason,
    items: rec.evidence.slice(0, 8).map((e) => ({ label: e.entity?.label ?? PAGES[e.source.collection].label, detail: e.basis, ...(e.href ? { href: e.href } : {}) })),
    sources: [...new Map(rec.evidence.map((e) => [e.source.collection, PAGES[e.source.collection]])).values()],
    note: [
      stale ? "The suggestion you saw no longer applies, because your records have changed. This is the current one." : "",
      rec.conflict ?? "",
      `It comes first as ${CLASS_WORDS[rec.class]}.`,
      `${ctx.sync.label}.`,
    ]
      .filter(Boolean)
      .join(" "),
    actions: rec.actions.slice(0, 2),
    recommendation: refOf(rec),
  };
}

/* ── what's completed, what's pending, where things were left ── */

const MAP_ACTION: EchoAction = { id: "map", label: "Open the Learning Map", kind: "map" };
const mapFor = (s: { subjectId: string; name: string }): EchoAction => ({ id: `map:${s.subjectId}`, label: `See ${s.name} in the Learning Map`, kind: "map", subjectId: s.subjectId });

/** "Next: revise Fundamental Rights. Due in your revision schedule since 24 Nov 2026." */
const nextWords = (n: NonNullable<SubjectLearning["next"]>) => `Next: ${n.verb} ${n.topic.name}. ${n.reason}`;
/** "today", "yesterday" or the date: a day is never called yesterday unless it was. */
const dayWord = (ctx: ContextSnapshot, date: ISODate) => (date === ctx.day.today ? "today" : date === ctx.day.yesterday ? "yesterday" : formatDate(date));

const SYLLABUS_SOURCES = [
  { label: "Subject Progress", href: "/subjects" },
  { label: "Daily Journal", href: "/journal" },
];
const COMPLETED_NOTE = "Completed means recorded as completed in your journal, or marked Revised or Mastered in Subject Progress. A topic marked Learning, or a Focus session on it, is in progress, not completed.";

function noSyllabus(kind: AnswerKind, understood: string, summary: LearningSummary): Answer {
  return {
    kind,
    understood,
    headline: summary.status === "noSubjects" ? "Your syllabus has no subjects yet, so there's nothing to measure." : "Your subjects have no topics yet, so there's nothing to measure.",
    items: [],
    sources: [{ label: "Subject Progress", href: "/subjects" }],
    actions: [{ id: "subjects", label: "Open Subject Progress", kind: "link", href: "/subjects" }],
  };
}

/** "What have I actually completed?": unique completed topics against the whole syllabus, by subject. */
function completedAnswer(ctx: ContextSnapshot): Answer {
  const summary = learningSummary(ctx);
  const understood = "What you've completed in your syllabus";
  if (summary.status !== "ready") return noSyllabus("completed", understood, summary);
  const t = summary.totals;
  const marked = summary.subjects.reduce((n, s) => n + s.topics.filter((x) => x.marked).length, 0);
  const latest = summary.subjects
    .flatMap((s) => s.topics.filter((x) => x.completion).map((x) => ({ topic: x, subject: s })))
    .sort((a, b) => b.topic.completion!.date.localeCompare(a.topic.completion!.date))[0];
  return {
    kind: "completed",
    understood,
    headline: t.completed ? `You've completed ${t.completed} of the ${t.eligible} topics in your syllabus.` : `None of the ${t.eligible} topics in your syllabus is recorded as completed yet.`,
    figure: { value: String(t.completed), unit: `of ${t.eligible} topics` },
    items: summary.subjects
      .filter((s) => s.completed > 0)
      .slice(0, 8)
      .map((s) => ({ label: s.name, detail: `${measureText(s.coverage)} completed`, href: "/subjects" })),
    sources: SYLLABUS_SOURCES,
    note: [
      COMPLETED_NOTE,
      marked ? `${plural(marked, "topic is", "topics are")} counted from Subject Progress's status, without a journal completion.` : "",
      latest ? `Latest in the journal: ${latest.topic.name} (${latest.subject.name}), ${formatDate(latest.topic.completion!.date)}.` : "",
    ]
      .filter(Boolean)
      .join(" "),
    actions: [MAP_ACTION],
  };
}

/** "What is pending?": what the priority engine still has open, with the counts behind it. */
function pendingAnswer(ctx: ContextSnapshot): Answer {
  const p = prioritize(ctx);
  const i = dailyBriefing(ctx).important;
  const parts = [
    i.revisionDue ? `${plural(i.revisionDue, "revision")} due${i.revisionOverdue ? `, ${i.revisionOverdue} overdue` : ""}` : "",
    i.plannedOverdue ? `${plural(i.plannedOverdue, "planned activity", "planned activities")} past ${i.plannedOverdue === 1 ? "its" : "their"} date` : "",
    i.plannedToday ? `${plural(i.plannedToday, "activity", "activities")} planned for today` : "",
    i.goalsBehind ? `${plural(i.goalsBehind, "goal")} behind pace` : "",
  ].filter(Boolean);
  const first = p.ranked[0];
  return {
    kind: "pending",
    understood: "What's still pending in your records",
    headline: !p.ranked.length ? "Nothing is pending in your records right now." : parts.length ? `Pending: ${parts.join("; ")}.` : `${plural(p.ranked.length, "thing")} to pick up.`,
    items: p.ranked.slice(0, 6).map((r) => ({ label: r.title, detail: r.reason, ...(r.evidence[0]?.href ? { href: r.evidence[0].href } : {}) })),
    sources: PLAN_SOURCES,
    note: p.hidden.length ? `${plural(p.hidden.length, "suggestion")} you set aside ${p.hidden.length === 1 ? "isn't" : "aren't"} listed while ${p.hidden.length === 1 ? "its" : "their"} records stay the same.` : undefined,
    actions: first?.actions[0] ? [first.actions[0]] : [],
    ...(first ? { recommendation: refOf(first) } : {}),
  };
}

/** "Where did I leave Polity?": the subject's last recorded day, its last completion, what's in progress or due, and what's next. */
function leftOffAnswer(ctx: ContextSnapshot, subject: Subject | null): Answer {
  const { today, last } = lastRecorded(ctx);
  const subjectId = subject?.id ?? continuation(ctx, today ?? last)?.subjectId ?? null;
  const s = subjectId ? subjectLearning(ctx, subjectId) : null;
  if (!s) {
    return {
      kind: "leftOff",
      understood: subject ? `Where you left ${subject.name}` : "Where you left off",
      headline: "Nothing is recorded yet to pick up from.",
      items: [],
      sources: [{ label: "Daily Journal", href: "/journal" }],
      actions: [{ id: "record", label: "Record today's study", kind: "compose", text: "Today I studied " }],
    };
  }
  const when = s.lastStudied;
  const rel = !when ? "" : when === ctx.day.today ? "today" : when === ctx.day.yesterday ? "yesterday" : `on ${formatDate(when)}, ${plural(daysBetween(when, ctx.day.today), "day")} ago`;
  const done = s.topics.filter((t) => t.completion).sort((a, b) => b.completion!.date.localeCompare(a.completion!.date))[0];
  const inProgress = s.topics.filter((t) => t.state === "inProgress").sort((a, b) => (b.lastTouched ?? "").localeCompare(a.lastTouched ?? ""));
  const due = s.topics.filter((t) => t.state === "revisionDue");
  const items: AnswerItem[] = [
    ...(done ? [{ label: done.name, detail: `completed ${formatDate(done.completion!.date)}`, href: `/journal/${done.completion!.date}` }] : []),
    ...inProgress.slice(0, 3).map((t) => ({ label: t.name, detail: "in progress (Learning in Subject Progress)", href: "/subjects" })),
    ...due.slice(0, 3).map((t) => ({ label: t.name, detail: t.revision?.bucket === "overdue" ? `revision overdue since ${formatDate(t.revision.nextDue)}` : "revision due today", href: "/revision" })),
  ];
  return {
    kind: "leftOff",
    understood: subject ? `Where you left ${s.name}` : `Where you left off: ${s.name}, the subject you last recorded`,
    headline: when ? `You last recorded ${s.name} ${rel}.` : `No ${s.name} study is recorded yet.`,
    ...(s.eligible ? { figure: { value: String(s.completed), unit: `of ${s.eligible} topics completed` } } : {}),
    items,
    sources: SYLLABUS_SOURCES,
    note: s.next ? nextWords(s.next) : s.eligible ? `Every ${s.name} topic is completed.` : `${s.name} has no topics in your syllabus yet.`,
    actions: [...(s.next ? [s.next.action] : []), mapFor(s)],
  };
}

/** "How much Modern History have I completed?", "Show my Geography preparation": one subject, every part kept separate. */
function subjectAnswer(ctx: ContextSnapshot, subject: Subject, asked: "completed" | "preparation"): Answer {
  const s = subjectLearning(ctx, subject.id);
  const understood = asked === "completed" ? `How much ${subject.name} you've completed` : `Your ${subject.name} preparation`;
  if (!s || !s.eligible) {
    return {
      kind: "subject",
      understood,
      headline: `${subject.name} has no topics in your syllabus yet, so there's nothing to measure against.`,
      items: [],
      sources: [{ label: "Subject Progress", href: "/subjects" }],
      actions: [{ id: "subjects", label: "Open Subject Progress", kind: "link", href: "/subjects" }],
    };
  }
  const items: AnswerItem[] = [
    { label: "Completed", detail: measureText(s.coverage) },
    { label: "In progress", detail: s.inProgress ? plural(s.inProgress, "topic") : "none" },
    { label: "Not started", detail: s.notStarted ? plural(s.notStarted, "topic") : "none" },
    { label: "Revised at least once", detail: `${measureText(s.revisionCoverage)}, since you started` },
    ...(s.due ? [{ label: "Revision due", detail: `${plural(s.due, "topic")}${s.overdue ? `, ${s.overdue} overdue` : ""}`, href: "/revision" }] : []),
    ...(s.lastStudied ? [{ label: "Last studied", detail: dayWord(ctx, s.lastStudied), href: `/journal/${s.lastStudied}` }] : []),
  ];
  return {
    kind: "subject",
    understood,
    headline: s.completed ? `You've completed ${s.completed} of the ${s.eligible} ${subject.name} topics.` : `None of the ${s.eligible} ${subject.name} topics is recorded as completed yet.`,
    figure: { value: String(s.completed), unit: `of ${s.eligible} topics` },
    items,
    sources: SYLLABUS_SOURCES,
    note: `${s.next ? `${nextWords(s.next)} ` : ""}${COMPLETED_NOTE}`,
    actions: [...(s.next ? [s.next.action] : []), mapFor(s)],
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

/* ── what if: the planner's own arithmetic, read-only ──────── */

type ForesightRead = Extract<PlanningRead, { kind: "foresight" }>;

/** The goal a what-if is about: the week's study-time goal, a page goal, or the first one that can be projected. */
function scenarioAskFor(ctx: ContextSnapshot, read: ForesightRead): ScenarioAsk | null {
  if (read.ask.custom || read.ask.revisions || read.ask.goalId) return read.ask;
  const goals = scenarioGoals(ctx);
  const pick =
    read.goalHint === "pages"
      ? goals.find((g) => g.spec.kind === "pages")
      : read.goalHint === "weeklyStudy"
        ? (goals.find((g) => g.progress.goal.metric === "studyHours" && g.progress.goal.horizon === "Weekly") ?? goals.find((g) => g.spec.kind === "time"))
        : goals[0];
  return pick ? { goalId: pick.progress.goal.id } : null;
}

/**
 * "Can I still complete my weekly study goal?", "What if I study six hours daily?",
 * "What if I miss tomorrow?", "How many pages a day?", "How much more time?":
 * the one workload rule (lib/continuity/capacity.ts) on the records and the time the
 * student gave. A hypothetical is said to be one; nothing is written.
 */
function scenarioAnswer(ctx: ContextSnapshot, read: ForesightRead, planning: AnswerOptions["planning"]): Answer {
  const availability = planning?.availability ?? {};
  const estimates = planning?.estimates ?? {};
  const ask = scenarioAskFor(ctx, read);
  const base = ask ? scenarioBase(ctx, ask, estimates) : null;
  if (!ask || !base) {
    return {
      kind: "scenario",
      understood: read.understood,
      headline: read.goalHint === "pages" ? "You have no goal counted in pages, so there's no daily figure to work out." : "There's no goal with a target to work this out for.",
      items: [],
      sources: [{ label: "Short Term Goals", href: "/goals" }],
      actions: [{ id: "goal", label: "Set a goal with Echo", kind: "compose", text: read.goalHint === "pages" ? "I want to read 300 pages this month" : "I want to study 30 hours this week" }],
    };
  }
  const actual = runScenario(base, availability, {}, false);
  const hypothetical = Object.keys(read.params).length > 0;
  const what = hypothetical ? runScenario(base, availability, read.params, true) : null;
  const w = (what ?? actual).workload;
  const s = base.spec;
  const goalWords = { title: base.title };
  let headline = workloadWords(w, goalWords);
  // The large figure is never a projection (it could be read as work done): what's short, what's left, or a pace needed.
  // "Short" only when the time given is known to fall short; with time or an estimate still missing, only what's left is known.
  let figure: Answer["figure"] = w.status === "shortfall" && w.shortfall ? { value: formatAmount(w.shortfall, s, "up"), unit: "short" } : w.status !== "achieved" && w.remaining ? { value: formatAmount(w.remaining, s, "up"), unit: "to go" } : undefined;
  // The days left in the window, and how many of them have time: "59 of the 60 days" when some are marked unavailable.
  const left = datesIn(base.today > w.window.start ? base.today : w.window.start, w.window.end).length;
  const span = w.eligibleDays < left ? `${w.eligibleDays} of the ${left} days (the others have no time)` : `${w.eligibleDays} ${w.eligibleDays === 1 ? "day" : "days"}`;
  const pace = w.pace !== null && w.remaining ? `${formatPace(w.pace, s)} over ${span}` : null;
  if (read.question === "custom") {
    const one = s.unit.replace(/s$/, "");
    const each = w.perUnit ? ` at ${formatMinutes(w.perUnit.minutes)} each` : "";
    headline =
      w.status === "fits"
        ? `Yes: ${base.title} needs ${pace}, and your time holds ${formatAmount(w.capacity.units ?? 0, s, "down")}${each}.`
        : w.status === "shortfall"
          ? `Not with the time you gave: ${base.title} needs ${pace}; your time holds ${formatAmount(w.capacity.units ?? 0, s, "down")}${each}, ${formatAmount(w.shortfall ?? 0, s, "up")} short.`
          : w.status === "needsEstimate"
            ? `${base.title} needs ${pace ?? "no time"}. How long a ${one} takes you decides whether it fits your time.`
            : pace
              ? `${base.title} needs ${pace}.`
              : headline;
    if (w.pace !== null) figure = { value: String(Math.ceil(w.pace * 10 - 1e-9) / 10), unit: `${s.unit} a day` };
  } else if (read.question === "pace") {
    headline = pace ? `${pace}: ${formatAmount(w.remaining ?? 0, s, "up")} to go for “${base.title}”.` : headline;
    if (w.pace !== null) figure = { value: s.kind === "time" ? formatMinutes(w.pace * s.factor, "up") : String(Math.ceil(w.pace * 10 - 1e-9) / 10), unit: s.kind === "time" ? "a day" : `${s.unit} a day` };
  } else if (read.question === "extra") {
    headline = w.status === "shortfall" ? `${formatAmount(w.shortfall ?? 0, s, "up")} more${w.extraMinutesPerDay ? `: ${formatMinutes(w.extraMinutesPerDay, "up")} more on ${w.eligibleDays === 1 ? "that day" : `each of the ${w.eligibleDays} days`}` : ""}.` : w.status === "fits" ? "None: the time you gave already covers it." : headline;
    if (w.status === "shortfall" && w.shortfall) figure = { value: formatAmount(w.shortfall, s, "up"), unit: "more" };
  } else if (what) {
    const when = what.assumptions.flatMap((a) => (a.when ? [a.when] : []));
    // ONE ECHO: a what-if that changes nothing (its inputs are the records' own) is said as it is, never "If :".
    headline = when.length ? `If ${when.join(" and ")}: ${workloadWords(what.workload, goalWords).replace(/^(It|Done|No|This) /, (x) => x.toLowerCase()).replace(/^Done:/, "done:")}` : workloadWords(what.workload, goalWords);
  }
  const needsTime = w.status === "needsAvailability";
  const items = (what ?? actual).outcomes.map((o) => ({ label: o.label, detail: o.text }));
  const note = [
    what ? "A what-if: worked out from your records and the inputs said, not saved and not a plan." : "",
    ...(what ?? actual).assumptions.map((a) => `${a.provenance === "verified" ? "Recorded" : a.provenance === "estimate" ? "You said" : "Assumed"}: ${a.text}.`),
    needsTime ? "Tell Echo how much time you have, and it can say whether it fits." : "",
    ...base.notes,
  ]
    .filter(Boolean)
    .join(" ");
  const scenario = { ...ask, ...(hypothetical ? { params: read.params } : {}) };
  return {
    kind: "scenario",
    understood: read.understood,
    headline,
    ...(figure ? { figure } : {}),
    items,
    sources: base.source === "revisions" ? [{ label: "Revision Tracker", href: "/revision" }] : base.goal ? [{ label: "Short Term Goals", href: `/goals?goal=${base.goal.id}` }] : [],
    note,
    actions: [
      { id: "foresight", label: needsTime ? "Give Echo your time" : "Explore what-if", kind: "foresight", scenario },
      ...(base.goal ? [{ id: "plan", label: "Plan with this", kind: "plan" as const, plan: { purpose: "goal" as const, goalId: base.goal.id } }] : base.source === "revisions" ? [{ id: "plan", label: "Plan this week's revision", kind: "plan" as const, plan: { purpose: "week" as const } }] : []),
    ],
  };
}

/* ── ECHO CONTINUITY · ONE ECHO: one goal, which one, and why ─── */

const goalLabel = (p: GoalProgress) => `${p.goal.title} · ${p.goal.horizon.toLowerCase()}`;

/** "How is my weekly study goal going?": one goal, measured by the Goals Engine, against the time given. */
export function goalStatusAnswer(ctx: ContextSnapshot, p: GoalProgress, planning: AnswerOptions["planning"]): Answer {
  const base = scenarioBase(ctx, { goalId: p.goal.id }, planning?.estimates ?? {});
  const w = base ? runScenario(base, planning?.availability ?? {}, {}, false).workload : null;
  const s = base?.spec;
  const headline = w && s ? workloadWords(w, { title: p.goal.title }) : `“${p.goal.title}”: ${p.current ?? 0} of ${p.target}${p.goal.unit ? ` ${p.goal.unit}` : ""}.`;
  const items = w && s ? [
    { label: "Recorded", detail: formatAmount(w.verified ?? 0, s) },
    { label: "Target", detail: formatAmount(w.target, s) },
    ...(w.remaining ? [{ label: "Remaining", detail: formatAmount(w.remaining, s, "up") }] : []),
    ...(w.pace !== null && w.remaining ? [{ label: "Needed", detail: `${formatPace(w.pace, s)} over ${w.eligibleDays} ${w.eligibleDays === 1 ? "day" : "days"}` }] : []),
  ] : [];
  return {
    kind: "goal",
    understood: `How “${p.goal.title}” is going`,
    headline,
    ...(w && s && w.remaining ? { figure: { value: formatAmount(w.remaining, s, "up"), unit: "to go" } } : {}),
    items,
    period: { start: p.window.start, end: p.window.end, label: p.goal.horizon === "Weekly" ? "this week" : p.goal.horizon.toLowerCase(), range: `${formatDate(p.window.start)} – ${formatDate(p.window.end)}` },
    sources: [{ label: "Short Term Goals", href: `/goals?goal=${p.goal.id}` }],
    note: "Measured from your records, as Short Term Goals measures it. Ask “Make it 40 hours” to change the target, or “What if I study four hours daily?” to explore.",
    actions: [
      { id: "foresight", label: "Explore what-if", kind: "foresight", scenario: { goalId: p.goal.id } },
      { id: "plan", label: "Plan with this", kind: "plan", plan: { purpose: "goal", goalId: p.goal.id } },
    ],
  };
}

/** "Which goal did you mean?": the goals the words fit, each a choice that carries the request on. */
export function goalChoiceAnswer(read: ConversationRead & { goal: GoalPick }, choices: GoalProgress[]): Answer {
  return {
    kind: "clarify",
    understood: read.understood,
    headline: "Which goal did you mean?",
    items: [],
    sources: [{ label: "Short Term Goals", href: "/goals" }],
    actions: choices.slice(0, 4).map((p) => ({ id: `goal-${p.goal.id}`, label: goalLabel(p), kind: "resolve" as const, resolve: { ...read, goal: { id: p.goal.id } } as ConversationRead })),
  };
}

/** No goal fits the words: said, with what can be done instead. Nothing is guessed. */
export function noGoalAnswer(read: ConversationRead): Answer {
  return {
    kind: "clarify",
    understood: read.understood,
    headline: "No active goal with a target fits that.",
    items: [],
    sources: [{ label: "Short Term Goals", href: "/goals" }],
    note: "Echo only changes or explores goals you have. Name the goal as it's titled, or set one first.",
    actions: [
      { id: "goal-new", label: "Set a weekly study goal", kind: "compose", text: "I want to study 30 hours this week" },
      { id: "goals", label: "See your goals", kind: "link", href: "/goals" },
    ],
  };
}

/** A what-if on one goal, with a hypothetical target or time: never the goal itself. */
export function goalScenarioAnswer(ctx: ContextSnapshot, goalId: string, params: ScenarioParams, planning: AnswerOptions["planning"], understood: string): Answer | null {
  // A what-if target that is the goal's own target: nothing to imagine, so how the goal stands, said so.
  const only = Object.keys(params).every((k) => k === "target");
  const p = params.target != null && only ? resolveGoal(ctx, { id: goalId })[0] : undefined;
  if (p && p.target === params.target) {
    const status = goalStatusAnswer(ctx, p, planning);
    const spec = scenarioBase(ctx, { goalId }, planning?.estimates ?? {})?.spec;
    const amount = spec ? formatAmount(params.target!, spec) : `${params.target}${p.goal.unit ? ` ${p.goal.unit}` : ""}`;
    return { ...status, understood, headline: `${amount} is already the target of “${p.goal.title}”. ${status.headline}` };
  }
  return scenarioAnswer(ctx, { kind: "foresight", question: "whatIf", ask: { goalId }, params, understood }, planning);
}

const DROP = /\bwhy\b.*\b(?:goal|progress|hours|figure|total)\b.*\b(?:decrease|decreased|drop|dropped|go down|gone down|went down|fall|fell|fallen|lower|less|reduce|reduced)\b/;
const HABIT_WHY = /\bwhy\b.*\bhabits?\b.*\b(?:complete|completed|done|tick|ticked|count|counted|kept|met)\b|\bwhy\b.*\b(?:hasnt|hasn t|isnt|didnt|not)\b.*\bhabit\b/;

/** "Why did my goal progress decrease?": the goal's period, what counts, and the changes Echo knows of; never a guess. */
function goalDropAnswer(ctx: ContextSnapshot, data: AwarenessData, n: string): Answer {
  const ref = goalRefOf(n.replace(/\bwhy\b.*?\b(?:my|the)\b/, ""), ctx.records.subjects);
  const found = resolveGoal(ctx, ref);
  const goals = (found.length ? found : resolveGoal(ctx, { words: [] })).slice(0, 3);
  const saves = echoSaves((data as { profile?: { echo?: { receipts?: EchoReceipt[] } } }).profile?.echo?.receipts, ctx.records);
  const items: AnswerItem[] = [];
  const reasons: string[] = [];
  for (const p of goals) {
    const s = quantityOf(p.goal);
    const recent = daysBetween(p.window.start, ctx.day.today) <= 1;
    const reductions = studyReductions(saves, p.window, ctx.records);
    if (recent) reasons.push(`“${p.goal.title}” counts from ${formatDate(p.window.start)}: a new ${p.goal.horizon === "Weekly" ? "week" : "period"} started, so earlier study counts for the last one.`);
    for (const r of reductions) reasons.push(`${r.words}, through Echo.`);
    items.push({ label: p.goal.title, detail: `${"kind" in s ? formatAmount(p.current ?? 0, s) : p.current ?? 0} so far, ${formatDate(p.window.start)} – ${formatDate(p.window.end)}`, href: `/goals?goal=${p.goal.id}` });
  }
  return {
    kind: "explain",
    understood: "Why a goal's figure went down",
    headline: reasons.length ? reasons[0] : "Echo can't tell from your records why it went down.",
    items,
    sources: [{ label: "Short Term Goals", href: "/goals" }],
    note: reasons.length > 1 ? reasons.slice(1).join(" ") : reasons.length ? undefined : "Echo keeps no earlier figures, and changes made outside Echo (in the Journal or on a page) leave no history it can read. A goal's figure is worked out again from the records each time, for its own period only.",
    actions: [{ id: "history", label: "See what Echo saved", kind: "history" }],
  };
}

/** "Why hasn't my habit completed?": the habit engine's own reading of today. A habit read from My Health is explained only with the permission to read health readings. */
function habitWhyAnswer(data: AwarenessData, today: ISODate, n: string, permissions: AwarenessPermissions): Answer {
  const habits = (data.habits ?? []).filter((h) => !h.archived);
  const words = n.split(" ").filter((w) => w.length > 3 && !["habit", "hasnt", "completed", "complete", "today", "didnt", "isnt", "count", "counted"].includes(w));
  const named = habits.filter((h) => words.some((w) => h.name.toLowerCase().includes(w)));
  const hctx = habitContext({ ...data, profile: data.profile } as Parameters<typeof habitContext>[0], today);
  const days = (named.length ? named : habits).map((h) => ({ h, d: evaluateDay(h, hctx, today) }));
  // A habit read from My Health, without the permission: its state isn't read, not even to choose which to name first.
  const readable = (h: (typeof habits)[number]) => h.source !== "life" || permissions.health;
  const open = days.filter((x) => readable(x.h) && x.d.status !== "done");
  if (!habits.length) return { kind: "explain", understood: "Why a habit isn't done", headline: "You have no habits yet.", items: [], sources: [{ label: "Habits", href: "/habits" }], actions: [] };
  const pick = (open.length ? open : [...days.filter((x) => readable(x.h)), ...days.filter((x) => !readable(x.h))]).slice(0, 3);
  const say = ({ h, d }: { h: (typeof habits)[number]; d: ReturnType<typeof evaluateDay> }) => {
    const target = describeTarget(h);
    // Its reading is a health reading: neither the value nor whether it was met is said without the permission.
    if (h.source === "life" && !permissions.health) return `“${h.name}” counts a reading from My Health, which Echo reads only with your permission to read health readings.`;
    switch (d.status) {
      case "done": return `“${h.name}” is done today.`;
      case "rest": return `“${h.name}” isn't due today.`;
      case "paused": return `“${h.name}” is paused.`;
      case "before": case "future": return `“${h.name}” hadn't started on this day.`;
      default:
        // ONE ECHO: a habit ticked off by hand counts no record: said so, not "nothing it counts is recorded".
        if (!h.source || h.source === "manual") return `“${h.name}” is ticked off by you, and isn't ticked today.`;
        return d.value === null ? `“${h.name}” (${target}): nothing it counts is recorded today yet.` : `“${h.name}” (${target}): ${round(d.value, 2)} of ${round(d.target, 2)} recorded today.`;
    }
  };
  return {
    kind: "explain",
    understood: "Why a habit isn't done",
    headline: say(pick[0]),
    items: pick.slice(1).map((x) => ({ label: x.h.name, detail: say(x) })),
    sources: [{ label: "Habits", href: "/habits" }],
    note: "A habit counts the records it's linked to (study in the journal, a reading, a revision), for its own day. Recording the missing work through Echo or the page completes it.",
    actions: [{ id: "record", label: "Record my day", kind: "compose", text: "Today I studied " }],
  };
}

/**
 * ECHO CONTINUITY · LUCID: the two answers "See my progress" shows beside the Learning Map's figures,
 * from the same functions the questions use ("How much have I studied this week?", "Which goals are
 * falling behind?"), so the view and the answers can't disagree. Reading only.
 */
export function progressAnswers(data: AwarenessData, today: ISODate, permissions: AwarenessPermissions): { week: Answer; goals: Answer } {
  return { week: studyAnswer("how much have i studied this week", data, today), goals: goalsAnswer(data, today, permissions) };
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
  "What have I actually completed?",
  "What is pending?",
  "Which topics are overdue?",
  "Where did I leave Polity?",
  "How much Modern History have I completed?",
  "Show my Geography preparation",
  "Why is this relevant?",
] as const;

/* The question's shape. Order matters: the first that fits answers. */
const WHY =
  /^why(?:\s*$| (?:this|that|it)\b| (?:is|was) (?:this|that|it)\b| should i\b| (?:do|did|does) (?:you|echo) (?:suggest|recommend)\b| (?:suggest|recommend)\b)|\bwhy (?:is )?(?:this|that|it) (?:relevant|important|first|next)\b|\bhow is (?:this|that|it) relevant\b/;
const NEXT = /\b(?:what|which)\b.*\b(?:should|shall|can|do)\b.*\b(?:focus|study|do|work on|revise next|start)\b.*\bnext\b|\bwhat(?:s| is)? next\b|\bwhat should i (?:focus on|study|do|work on)\b|\b(?:recommend|suggest)\b/;
const DUE = /\b(?:due|overdue|pending)\b.*\brevis|\brevis\w*\b.*\b(?:due|overdue|pending|today)\b|\bwhat (?:topics )?should i revise\b|\brevision queue\b/;
const REVISED_DONE = /\bhave i revised\b|\bdid i revise\b|\bhow many\b.*\brevised\b/;
const LEFT_OFF = /\bwhere\b.*\b(?:leave|left|stop|stopped|got to|reach|reached)\b|\bleft off\b|\bpick (?:it )?up\b/;
const COMPLETE = /\b(?:complet|finish|done\b|cover)/;
/** A bounded period: these questions are about what happened in it, from the journal. */
const BOUNDED = /\b(?:yesterday|kal|week|hafte|month|mahine|today|aaj)\b/;
const PREPARATION = /\b(?:preparation|prep|progress|coverage|syllabus)\b/;
const PENDING = /\bpending\b|\bwhats left\b|\bwhat (?:is|do i have) (?:still )?(?:left|remaining)\b|\bwhat remains\b/;

/**
 * The answer to a question about the account's own records, or null when the
 * words aren't a question. A question Echo can't answer from the records
 * gets an `unsupported` answer naming what it can answer instead.
 */
export function answerQuestion(text: string, data: AwarenessData, today: ISODate, permissions: AwarenessPermissions, options: AnswerOptions = {}): Answer | null {
  // ECHO CONTINUITY · HORIZON: a what-if is a question however it's worded ("Can I complete 120 topics in 60 days").
  const read = readPlanningWords(text, today, (data.subjects ?? []).map((s) => ({ id: s.id, name: s.name })));
  if (!isAccountQuestion(text) && read?.kind !== "foresight") return null;
  const n = norm(text);
  const minutes = minutesSaid(n);
  let built: ContextSnapshot | null = null;
  const ctx = () => (built ??= contextFor(data, today, permissions, { minutes, scope: options.scope }));
  if (read?.kind === "foresight") return scenarioAnswer(ctx(), read, options.planning);
  // ECHO CONTINUITY · ONE ECHO: why a figure went down, why a habit isn't done: explained from the records, or said not to be known.
  if (DROP.test(n)) return goalDropAnswer(ctx(), data, n);
  if (HABIT_WHY.test(n)) return habitWhyAnswer(data, today, n, permissions);
  if (WHY.test(n)) return whyAnswer(ctx(), options.recommendationId);
  if (NEXT.test(n) && !/\bdue\b/.test(n)) return nextAnswer(ctx(), minutes);
  if (/\boverdue\b/.test(n) && !/\bdue\b/.test(n) && !REVISED_DONE.test(n)) return revisionDueAnswer(ctx(), true);
  if (DUE.test(n) && !REVISED_DONE.test(n)) return revisionDueAnswer(ctx(), false);
  if (/\brevised\b|\brevisions\b|\brevision passes\b/.test(n)) return revisionsDoneAnswer(n, data, today);
  if (/\bwhat did i (?:study|do|finish|complete)\b.*\byesterday\b|\byesterday\b.*\bwhat did i\b/.test(n)) return yesterdayAnswer(data, today);
  const subject = subjectIn(n, ctx().records.subjects);
  if (LEFT_OFF.test(n)) return leftOffAnswer(ctx(), subject);
  const other = /\b(?:goals?|mocks?|habits?|books?)\b/.test(n);
  if (COMPLETE.test(n) && !BOUNDED.test(n) && !other && ((subject && /\bhow much\b/.test(n)) || /\bwhat (?:have|did) i\b/.test(n))) return subject ? subjectAnswer(ctx(), subject, "completed") : completedAnswer(ctx());
  if (COMPLETE.test(n) && !other && (/\btopics?\b/.test(n) || BOUNDED.test(n))) return topicsAnswer(n, data, today);
  if (/\bgoals?\b/.test(n)) return goalsAnswer(data, today, permissions);
  if (/\bmocks?\b|\bmock tests?\b|\btests?\b/.test(n)) return mocksAnswer(n, data, today);
  if (PREPARATION.test(n)) return subject ? subjectAnswer(ctx(), subject, "preparation") : completedAnswer(ctx());
  if (PENDING.test(n)) return pendingAnswer(ctx());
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
