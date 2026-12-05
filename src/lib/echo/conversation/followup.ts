import type { GoalHorizon, GoalMetric, ISODate } from "@/lib/types";
import type { ActionProposal, EchoResult } from "../types";
import { goalWindow } from "@/lib/goals";
import { round } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — follow-ups: "make it 40 hours instead"
   What was said last, kept only for the account and session it was
   said in and only for a few minutes, so a short follow-up can be read
   against it: "make it 40 hours instead" changes the goal still being
   reviewed, "add another two kilometres" adds to the run just saved,
   "schedule its revision tomorrow" names the topic, "create a habit for
   that goal" works out a daily amount from the goal.

   A follow-up is turned into a whole sentence, shown to the student in
   the composer, and goes through Echo's usual review: nothing is saved
   from a follow-up without a yes. When the words point at something the
   last request didn't have, Echo says so rather than guessing.
   ════════════════════════════════════════════════════════════════ */

/** How long what was said last can be referred to. */
export const FOLLOW_UP_TTL_MS = 10 * 60_000;

export type LifeKey = "runKm" | "walkKm" | "waterLiters" | "exerciseMinutes" | "meditationMin";

export interface TurnFocus {
  life?: { key: LifeKey; date: ISODate };
  /** ONE ECHO: `mention`, the words that named the subject, so "actually it was History" can replace exactly them. */
  study?: { subjectName: string; date: ISODate; subjectId?: string; mention?: string };
  topic?: { name: string };
  goal?: { title: string; metric: GoalMetric; target: number | null; horizon: GoalHorizon; createdOn: ISODate; deadline?: ISODate };
}

export interface ConversationTurn {
  accountId: string;
  generation: number;
  /** When it was said, ms. */
  at: number;
  /** The words, as proposed. */
  text: string;
  /** Saved, or still being reviewed. */
  saved: boolean;
  focus: TurnFocus;
}

export type FollowUp =
  | { kind: "none" }
  | { kind: "rewrite"; text: string; explain: string }
  | { kind: "unclear"; explain: string };

const LIFE_OF_FIELD: Partial<Record<string, LifeKey>> = {
  "life.runKm": "runKm",
  "life.walkKm": "walkKm",
  "life.waterLiters": "waterLiters",
  "life.exerciseMinutes": "exerciseMinutes",
  "life.meditationMin": "meditationMin",
};

/** What a request was about, from its own proposals: the run, the subject, the topic, the goal. */
export function focusOf(result: EchoResult, subjectName: (id: string) => string | undefined): TurnFocus {
  const focus: TurnFocus = {};
  const date = (p: ActionProposal) => p.effectiveDate ?? result.reference.today;
  for (const p of result.proposals) {
    const life = LIFE_OF_FIELD[p.fieldId];
    if (life && !focus.life) focus.life = { key: life, date: date(p) };
    const params = p.params as Record<string, unknown> | null;
    if (p.fieldId === "journal.study.minutes" && params && typeof params === "object") {
      const sm = (params as { studyMinutes?: { subjectId: string } }).studyMinutes;
      const name = sm ? subjectName(sm.subjectId) : undefined;
      const mention = result.clauses[p.source.clauseIndex]?.entities.find((e) => e.role === "subject" && e.selected?.id === sm?.subjectId)?.mention;
      if (name && !focus.study) focus.study = { subjectName: name, date: date(p), subjectId: sm!.subjectId, ...(mention ? { mention } : {}) };
    }
    if ((p.fieldId === "journal.completedTopics" || p.fieldId === "journal.revisionSessions") && p.proposed?.kind === "ref" && !focus.topic) focus.topic = { name: p.proposed.label };
    if (p.action === "goal.create" && params) {
      const g = (params as { goal?: { title: string; metric?: GoalMetric; target?: number; horizon: GoalHorizon; createdOn: ISODate; deadline?: ISODate } }).goal;
      if (g && !focus.goal) focus.goal = { title: g.title, metric: g.metric ?? "manual", target: g.target ?? null, horizon: g.horizon, createdOn: g.createdOn, ...(g.deadline ? { deadline: g.deadline } : {}) };
    }
  }
  return focus;
}

/** Whether a turn can still be referred to: the same account and session, and recent. */
export function turnIsLive(turn: ConversationTurn | null, scope: { accountId: string | null; generation: number }, now: number): turn is ConversationTurn {
  return Boolean(turn && scope.accountId && turn.accountId === scope.accountId && turn.generation === scope.generation && now - turn.at >= 0 && now - turn.at <= FOLLOW_UP_TTL_MS);
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, half: 0.5 };
const UNIT = String.raw`(km|kms|kilomet(?:er|re)s?|hours?|hrs?|h|minutes?|mins?|litres?|liters?|l|topics?|pages?|mocks?)`;
const AMOUNT = new RegExp(String.raw`(\d+(?:\.\d+)?|${Object.keys(NUMBER_WORDS).join("|")})\s*${UNIT}\b`, "i");

function amountOf(text: string): { value: number; unit: string } | null {
  const m = AMOUNT.exec(text);
  if (!m) return null;
  const raw = m[1].toLowerCase();
  const value = /^\d/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
  return Number.isFinite(value) ? { value, unit: unitKind(m[2]) } : null;
}

function unitKind(u: string): string {
  const x = u.toLowerCase();
  if (/^k/.test(x)) return "km";
  if (/^h/.test(x)) return "hours";
  if (/^m(?:in)/.test(x)) return "minutes";
  if (/^l/.test(x)) return "litres";
  if (/^topic/.test(x)) return "topics";
  if (/^page/.test(x)) return "pages";
  return "mocks";
}

const DAY_WORD = (date: ISODate, today: ISODate) => (date === today ? "today" : `on ${date}`);
const LIFE_VERB: Record<LifeKey, { did: string; unit: string }> = {
  runKm: { did: "ran", unit: "km" },
  walkKm: { did: "walked", unit: "km" },
  waterLiters: { did: "drank", unit: "litres of water" },
  exerciseMinutes: { did: "exercised for", unit: "minutes" },
  meditationMin: { did: "meditated for", unit: "minutes" },
};
const LIFE_UNIT: Record<LifeKey, string> = { runKm: "km", walkKm: "km", waterLiters: "litres", exerciseMinutes: "minutes", meditationMin: "minutes" };

/** A daily habit for a goal's amount, in words Echo's habit creation reads. */
const HABIT_OF: Partial<Record<GoalMetric, (perDay: number) => string>> = {
  runKm: (x) => `Create a habit to run ${x} km every day`,
  walkKm: (x) => `Create a habit to walk ${x} km every day`,
  studyHours: (x) => `Create a habit to study for ${x} hours every day`,
  exerciseMinutes: (x) => `Create a habit to exercise for ${x} minutes every day`,
  meditationMinutes: (x) => `Create a habit to meditate for ${x} minutes every day`,
  topicsCompleted: (x) => `Create a habit to finish ${x} topics every day`,
  revisionPasses: (x) => `Create a habit to revise ${x} topics every day`,
};

const step = (x: number, by: number) => Math.max(by, Math.round(x / by) * by);

/**
 * The whole sentence a follow-up stands for, given what was said last; or
 * `none` when the words are a request of their own.
 */
export function resolveFollowUp(text: string, turn: ConversationTurn | null, today: ISODate, subjects: { id: string; name: string; match?: (words: string) => boolean }[] = []): FollowUp {
  const t = text.trim();
  const n = t.toLowerCase().replace(/[’']/g, "").replace(/[.!]+$/, "").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (n.split(/\s+/).length > 9) return { kind: "none" };

  // ONE ECHO: "Actually, it was History" while the entry is still being reviewed: the same words, with the subject changed.
  // Nothing is saved yet, so this changes the proposal, never a record.
  if (turn && !turn.saved && turn.focus.study && subjects.length) {
    const swap = /^(?:no\s+|sorry\s+)?(?:actually\s+)?(?:it was|it is|that was|i meant|i mean|make it|change it to)?\s*(?:actually\s+)?([a-z][a-z &]+?)(?:\s+not\s+([a-z][a-z &]+))?(?:\s+instead)?$/.exec(n);
    const named = swap ? subjects.find((x) => x.id !== turn.focus.study!.subjectId && (x.match ? x.match(swap[1]) : x.name.toLowerCase() === swap[1].trim())) : undefined;
    if (swap && named && (/^(?:no|sorry|actually|it was|it is|that was|i meant|i mean|make it|change it to)\b/.test(n) || swap[2] || /\binstead$/.test(n))) {
      const was = turn.focus.study.mention ?? turn.focus.study.subjectName;
      const at = turn.text.toLowerCase().indexOf(was.toLowerCase());
      if (at < 0) return { kind: "unclear", explain: `Echo couldn't find ${turn.focus.study.subjectName} in what you said. Say the whole entry again with ${named.name}.` };
      const rewritten = `${turn.text.slice(0, at)}${named.name}${turn.text.slice(at + was.length)}`;
      return { kind: "rewrite", text: rewritten, explain: `The same entry, for ${named.name} instead of ${turn.focus.study.subjectName}. Nothing was saved yet.` };
    }
  }
  /** Nothing but the amount (and a word or two of filler): the rest of the sentence is the earlier one's. */
  const onlyAmount = (s: string) => AMOUNT.test(s) && s.replace(AMOUNT, "").replace(/\b(?:today|please|now|then|instead|more|of it|for it)\b/g, "").trim() === "";

  // "Make it 40 hours instead", "change it to 3 km", "actually 5 km".
  const change = /^(?:no\s+)?(?:make it|change it to|set it to|actually(?: make it)?|its|it was|it is|i meant|i mean)\s+(.+?)(?:\s+instead)?$/.exec(n) ?? /^(.+?)\s+instead$/.exec(n);
  if (change && onlyAmount(change[1])) {
    const amount = amountOf(change[1]);
    if (!amount) return { kind: "none" };
    if (!turn) return { kind: "unclear", explain: "There's nothing recent to change. Say the whole thing, with what it's about." };
    if (!turn.saved) {
      // Still being reviewed: the same words with the new amount.
      const was = amountOf(turn.text);
      // A time is a time: "I meant 40 minutes" for "for 2 hours" replaces the whole amount, unit and all.
      const times = was && ["hours", "minutes"].includes(was.unit) && ["hours", "minutes"].includes(amount.unit);
      if (!was || (was.unit !== amount.unit && !times)) return { kind: "unclear", explain: `What you said last has no amount in ${amount.unit} to change.` };
      const rewritten = times && was.unit !== amount.unit ? turn.text.replace(AMOUNT, `${amount.value} ${amount.unit}`) : turn.text.replace(AMOUNT, (m) => m.replace(/^(\d+(?:\.\d+)?|[a-z]+)/i, String(amount.value)));
      return { kind: "rewrite", text: rewritten, explain: `The same as before, with ${amount.value} ${amount.unit}. Nothing was saved yet.` };
    }
    if (turn.focus.life && LIFE_UNIT[turn.focus.life.key] === amount.unit) {
      const v = LIFE_VERB[turn.focus.life.key];
      return { kind: "rewrite", text: `Actually, I ${v.did} ${amount.value} ${v.unit} ${DAY_WORD(turn.focus.life.date, today)}`, explain: "A correction of what you just recorded: the new total, not more." };
    }
    if (turn.focus.study && amount.unit === "hours") {
      return { kind: "rewrite", text: `Actually, I studied ${turn.focus.study.subjectName} for ${amount.value} hours ${DAY_WORD(turn.focus.study.date, today)}`, explain: "A correction of what you just recorded: the new total, not more." };
    }
    if (turn.focus.goal) return { kind: "rewrite", text: `Raise my ${turn.focus.goal.title} target to ${amount.value}`, explain: `A new target for “${turn.focus.goal.title}”.` };
    return { kind: "unclear", explain: "What you said last has nothing with that amount to change." };
  }

  // "Add another two kilometres", "another 30 minutes", "two more km".
  const more = /^(?:add\s+)?(?:another|(\d+(?:\.\d+)?|[a-z]+)\s+more)\s*(.*)$/.exec(n);
  if (more && onlyAmount(more[1] ? `${more[1]} ${more[2]}` : more[2])) {
    const amount = amountOf(more[1] ? `${more[1]} ${more[2]}` : more[2]);
    if (!amount) return { kind: "none" };
    if (!turn) return { kind: "unclear", explain: "There's nothing recent to add to. Say what it was." };
    if (turn.focus.life && LIFE_UNIT[turn.focus.life.key] === amount.unit) {
      const v = LIFE_VERB[turn.focus.life.key];
      return { kind: "rewrite", text: `I ${v.did} another ${amount.value} ${v.unit} ${DAY_WORD(turn.focus.life.date, today)}`, explain: "Added to what you recorded, on the same day." };
    }
    if (turn.focus.study && (amount.unit === "hours" || amount.unit === "minutes")) {
      return { kind: "rewrite", text: `I studied ${turn.focus.study.subjectName} for another ${amount.value} ${amount.unit} ${DAY_WORD(turn.focus.study.date, today)}`, explain: "Added to the same subject, on the same day." };
    }
    return { kind: "unclear", explain: `What you said last has nothing in ${amount.unit} to add to.` };
  }

  // "Change the deadline to Sunday".
  const deadline = /^(?:change|move|set|make)\s+(?:the\s+|its\s+)?deadline\s+(?:to|for)\s+(.+)$/.exec(n);
  if (deadline) {
    if (!turn?.focus.goal) return { kind: "unclear", explain: "There's no goal in what you said last. Name the goal." };
    if (!turn.saved) {
      const base = turn.text.replace(/\s+(?:by|before|until|till)\s+.+$/i, "").replace(/\s+(?:this|next)\s+(?:week|month|quarter)$/i, "");
      return { kind: "rewrite", text: `${base} by ${deadline[1]}`, explain: `The same goal, due ${deadline[1]}.` };
    }
    return { kind: "rewrite", text: `Move the deadline of my ${turn.focus.goal.title} goal to ${deadline[1]}`, explain: `A new deadline for “${turn.focus.goal.title}”.` };
  }

  // "Schedule its revision tomorrow".
  const schedule = /^(?:schedule|move|reschedule|set)\s+(?:its|the|that(?: topics?)?)\s+revision\s+(?:for\s+|to\s+|on\s+)?(.+)$/.exec(n);
  if (schedule) {
    if (!turn?.focus.topic) return { kind: "unclear", explain: "There's no topic in what you said last. Name the topic." };
    return { kind: "rewrite", text: `Reschedule my revision of ${turn.focus.topic.name} for ${schedule[1]}`, explain: `The revision of ${turn.focus.topic.name}.` };
  }

  // "Create a habit for that goal", "make it a habit".
  if (/\bhabit\b/.test(n) && /\b(?:for|from|of) (?:that|this|the|my new) goal\b|\b(?:for|from) it\b|\b(?:make|turn) (?:it|that|this) (?:into )?a habit\b/.test(n)) {
    const g = turn?.focus.goal;
    if (!g) return { kind: "unclear", explain: "There's no goal in what you said last. Say the habit you'd like." };
    const make = HABIT_OF[g.metric];
    if (!make || !g.target) return { kind: "unclear", explain: `“${g.title}” has no amount a daily habit can take. Say the habit you'd like.` };
    const w = goalWindow({ id: "x", title: g.title, horizon: g.horizon, status: "Active", createdOn: g.createdOn, ...(g.deadline ? { deadline: g.deadline } : {}) }, today);
    const days = Math.max(1, w.totalDays);
    const per = g.metric === "runKm" || g.metric === "walkKm" ? step(g.target / days, 0.5) : g.metric === "studyHours" ? step(g.target / days, 0.5) : g.metric.endsWith("Minutes") ? step(g.target / days, 5) : Math.max(1, Math.round(g.target / days));
    return { kind: "rewrite", text: make(round(per, 2)), explain: `${g.target} over ${days} ${days === 1 ? "day" : "days"} is about ${round(per, 2)} a day.` };
  }

  return { kind: "none" };
}
