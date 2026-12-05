import type { GoalHorizon, ISODate } from "../types";
import type { GoalProgress } from "../goals";
import { matchSubject } from "../intent/subjects";
import { addDays } from "../roadmap";
import { fromISODate } from "../utils";
import type { ScenarioAsk, ScenarioParams } from "./foresight";
import type { PlanAsk } from "./planner";
import { readMinutes, readNumber } from "./plan-words";
import { isPlannable, quantityOf, type QuantityKind } from "./quantity";
import { dayWord, type StudyCorrection } from "./saves";
import { goalProgress } from "./selectors";
import type { ContextSnapshot } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · ONE ECHO — what the conversation is about
   A bounded context, beside NEXUS's follow-up turn (which remembers
   the last record): the goal Echo just showed, the what-if on screen,
   the plan just made, the save just confirmed. It holds ids and the
   inputs of a hypothetical, never words or records, for this account,
   this session, this day, ten minutes, and the permission it was made
   under. Anything else makes it go: Echo then asks rather than reach
   back to something stale.

   Reading is deterministic and narrow: a goal's target to change or
   to imagine, how a goal is going, a short follow-up ("make it 40
   hours", "actually, use five", "use that plan"), and the corrections
   and undo of a save ("that was History, not Polity", "I meant 40
   minutes", "it was yesterday", "I already logged this in Focus",
   "undo that"). A read-only question stays read-only; a hypothetical
   stays hypothetical; a change is always a review.
   ════════════════════════════════════════════════════════════════ */

export const CONTEXT_TTL_MS = 10 * 60_000;

export type ScenarioInput = "perDay" | "target" | "deadline" | "missed" | "perUnit";

export type ConversationAbout =
  | { kind: "goal"; goalId: string }
  | { kind: "scenario"; ask: ScenarioAsk; params: ScenarioParams; last: ScenarioInput | null }
  | { kind: "plan"; ask: PlanAsk }
  | { kind: "saved"; batch: string };

export interface ConversationContext {
  accountId: string;
  generation: number;
  /** The day it was made on: a new day starts a new conversation. */
  day: ISODate;
  at: number;
  /** The health permission it was made under. */
  health: boolean;
  about: ConversationAbout;
}

/** Whether the context can still be referred to: the same account, session, day and permission, and recent. */
export function contextIsLive(c: ConversationContext | null, scope: { accountId: string | null; generation: number; day: ISODate; health: boolean }, now: number): c is ConversationContext {
  return Boolean(c && scope.accountId && c.accountId === scope.accountId && c.generation === scope.generation && c.day === scope.day && c.health === scope.health && now - c.at >= 0 && now - c.at <= CONTEXT_TTL_MS);
}

/** Which goal the words mean: its period, what it counts, its subject, and any of its title's words. */
export interface GoalRef {
  horizon?: GoalHorizon;
  kind?: QuantityKind;
  subjectId?: string;
  words: string[];
}

export type GoalPick = GoalRef | { id: string };

export type ConversationRead =
  | { kind: "goalStatus"; goal: GoalPick; understood: string }
  | { kind: "goalChange"; goal: GoalPick; value: number; unit: "hours" | "minutes" | null; understood: string }
  | { kind: "goalWhatIf"; goal: GoalPick; value: number; unit: "hours" | "minutes" | null; understood: string }
  /** The what-if on screen with one input changed. */
  | { kind: "scenario"; ask: ScenarioAsk; params: ScenarioParams; last: ScenarioInput; understood: string }
  /** "Use that plan": whatever the context offers to use, still for review. */
  | { kind: "useProposal"; understood: string }
  | { kind: "undo"; which: "context" | "last"; understood: string }
  | { kind: "correct"; which: "context" | "last"; correction: StudyCorrection | { kind: "date"; to: null }; subjectId?: string; understood: string };

const norm = (t: string) => t.toLowerCase().replace(/[’']/g, "").replace(/[?!.]+$/g, "").replace(/[^\p{L}\p{N}.\s&-]/gu, " ").replace(/\s+/g, " ").trim();
const NUM = String.raw`(\d+(?:\.\d+)?|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|a|an|and|half)(?:\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|hundred|and|half))*)`;
const UNIT = String.raw`(hours?|hrs?|h|minutes?|mins?|topics?|pages?|revisions?|passes)?`;
const unitOf = (u: string | undefined): "hours" | "minutes" | null => (!u ? null : /^h/.test(u) ? "hours" : /^m/.test(u) ? "minutes" : null);
/** The unit said narrows the goals the words can mean: "to 40 hours" is a time goal. */
const kindOfUnit = (u: string | undefined): QuantityKind | undefined => (!u ? undefined : /^(?:h|m)/.test(u) ? "time" : /^topic/.test(u) ? "topics" : /^page/.test(u) ? "pages" : /^(?:revision|pass)/.test(u) ? "revisions" : undefined);
const withUnit = (ref: GoalRef, u: string | undefined): GoalRef => (ref.kind || !kindOfUnit(u) ? ref : { ...ref, kind: kindOfUnit(u) });
const numberOf = (raw: string): number | null => {
  const v = /^\d/.test(raw) ? Number(raw) : readNumber(raw);
  return v !== null && Number.isFinite(v) && v > 0 ? v : null;
};

const HORIZON: [RegExp, GoalHorizon][] = [
  [/\bdaily\b|\bday\b|\btodays?\b/, "Daily"],
  [/\bweekly\b|\bweek\b|\bthis weeks\b/, "Weekly"],
  [/\bmonthly\b|\bmonth\b/, "Monthly"],
  [/\bquarterly\b|\bquarter\b/, "Quarterly"],
  [/\blong term\b|\blong-term\b|\byearly\b|\bannual\b/, "Long-term"],
];
const KIND: [RegExp, QuantityKind][] = [
  [/\bstudy\b|\bstudying\b|\bhours?\b|\btime\b/, "time"],
  [/\btopics?\b|\bsyllabus\b/, "topics"],
  [/\bpages?\b|\breading\b/, "pages"],
  [/\brevision(?:s)?\b|\brevise\b/, "revisions"],
];
const STOP = new Set(["my", "the", "a", "an", "goal", "goals", "target", "targets", "weekly", "monthly", "daily", "quarterly", "yearly", "week", "month", "day", "this", "study", "studying", "hours", "hour", "time", "topics", "topic", "pages", "page", "revision", "revisions", "of", "for", "to", "on", "in", "s"]);

/** A goal reference from the words before "goal" / "target": "weekly study", "monthly Polity", "Spectrum pages". */
export function goalRefOf(words: string, subjects: { id: string; name: string }[]): GoalRef {
  const w = ` ${norm(words)} `;
  const ref: GoalRef = { words: [] };
  for (const [re, h] of HORIZON) if (re.test(w)) {
    ref.horizon = h;
    break;
  }
  for (const [re, k] of KIND) if (re.test(w)) {
    ref.kind = k;
    break;
  }
  const s = matchSubject(norm(words), subjects);
  if (s && s.kind === "one") ref.subjectId = s.subject.id;
  ref.words = norm(words).split(" ").filter((x) => x.length > 1 && !STOP.has(x));
  return ref;
}

/** The goals a reference can mean, best first; one when it is clear. Active, measurable goals with a target only. */
export function resolveGoal(ctx: ContextSnapshot, pick: GoalPick): GoalProgress[] {
  const all = goalProgress(ctx).filter((p) => p.target != null && !p.window.closed && isPlannable(quantityOf(p.goal)));
  if ("id" in pick) return all.filter((p) => p.goal.id === pick.id);
  const subjectName = pick.subjectId ? ctx.records.subjects.find((x) => x.id === pick.subjectId)?.name.toLowerCase() : undefined;
  let list = all;
  if (pick.horizon) list = list.filter((p) => p.goal.horizon === pick.horizon);
  if (pick.kind) {
    const k = pick.kind;
    list = list.filter((p) => {
      const q = quantityOf(p.goal);
      return "kind" in q && (q.kind === k || (k === "revisions" && q.kind === "passes"));
    });
  }
  if (pick.subjectId) list = list.filter((p) => p.goal.linkedSubjectId === pick.subjectId || (subjectName && p.goal.title.toLowerCase().includes(subjectName.split(" ")[0])));
  if (pick.words.length) {
    const scored = list.map((p) => ({ p, hits: pick.words.filter((w) => p.goal.title.toLowerCase().includes(w)).length }));
    const best = Math.max(0, ...scored.map((x) => x.hits));
    if (best > 0) list = scored.filter((x) => x.hits === best).map((x) => x.p);
  }
  return list;
}

/** A target said for a goal, in the goal's own unit: hours (or minutes) for a time goal, a count otherwise; null when the unit doesn't fit it. */
export function targetIn(p: { goal: Parameters<typeof quantityOf>[0] }, value: number, unit: "hours" | "minutes" | null): number | null {
  const q = quantityOf(p.goal);
  if (!("kind" in q)) return null;
  if (q.kind === "time") return unit === "minutes" ? Math.round((value / 60) * 100) / 100 : value;
  return unit ? null : value;
}

/** "yesterday", "the day before yesterday", "on Monday", "today": a day that has happened, or null. */
export function pastDayOf(words: string, today: ISODate): ISODate | null {
  const n = norm(words);
  if (/\bday before yesterday\b/.test(n)) return addDays(today, -2);
  if (/\byesterday\b|\bkal\b/.test(n)) return addDays(today, -1);
  if (/\btoday\b|\baaj\b/.test(n)) return today;
  const names = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const m = new RegExp(`\\b(?:on |last )?(${names.join("|")})\\b`).exec(n);
  if (m) {
    const want = names.indexOf(m[1]);
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today, -i);
      if (fromISODate(d).getDay() === want) return d;
    }
  }
  return null;
}

const STATUS = /^(?:how(?:s| is| are)|how am i doing (?:on|with)|whats the status of|where am i (?:on|with)|am i on track (?:for|with))\s+(?:my |the )?(.*?)\s*(?:goal|target)s?(?:\s+(?:going|doing|coming along))?(?:\s+this (?:week|month))?$/;
const CHANGE = new RegExp(String.raw`^(?:please\s+)?(?:change|set|make|update|raise|increase|lower|reduce|decrease|bump|move)\s+(?:my|the)\s+(.*?)\s*(?:goal|target)(?:\s+target)?\s+(?:to|at|up to|down to|=)?\s*${NUM}\s*${UNIT}(?:\s+(?:a|per|this)\s+(?:week|month|day))?$`);
const WHAT_IF = new RegExp(String.raw`^what if\s+(?:i\s+(?:increase|raise|lower|reduce|change|set|make|bump|aim for|aimed for)\s+)?(?:my\s+|the\s+)?(.*?)\s*(?:goal|target)?\s*(?:to|were|was|is|of|at)?\s+${NUM}\s*${UNIT}(?:\s+(?:a|per|this)\s+(?:week|month))?$`);
const IT = new RegExp(String.raw`^(?:no\s+|ok(?:ay)?\s+)?(?:make it|change it to|set it to|raise it to|lower it to|increase it to|reduce it to|bump it to|put it at)\s+${NUM}\s*${UNIT}(?:\s+instead)?$`);
const INSTEAD = new RegExp(String.raw`^${NUM}\s*${UNIT}\s+instead$`);
const TRY = new RegExp(String.raw`^(?:actually\s+|no\s+|ok(?:ay)?\s+)?(?:use|try|make it|what about|how about|say|go with|with|and)\s+${NUM}\s*${UNIT}(?:\s+(?:instead|then|a day|daily|per day|each day))?$`);
const USE = /^(?:ok(?:ay)?\s+|yes\s+|great\s+|fine\s+)?(?:lets\s+)?(?:use|apply|take|go with|save|do|adopt|keep)\s+(?:that|this|it)(?:\s+(?:plan|one|scenario|target|what if|change))?(?:\s+(?:then|please|instead))?$/;
const UNDO = /^(?:please\s+)?(?:undo|take back|revert|reverse|cancel)\s*(?:that|it|this|that entry|that save|that change|(my|the) last (?:entry|save|change|record))?(?:\s+please)?$/;
const FOCUS_DUP = /\b(?:already (?:logged|recorded|counted|saved|tracked)|logged (?:it|this|that) already|recorded (?:it|this|that) already)\b.*\bfocus\b|\bfocus\b.*\balready\b|\bduplicate\b.*\bfocus\b|\bsame (?:as )?(?:my )?focus session\b/;

/**
 * What a request asks of the conversation, or null when it is a request of its own (a record, a
 * question, a plan), which goes on as before. `context` is live or null.
 */
export function readConversation(text: string, today: ISODate, subjects: { id: string; name: string }[], context: ConversationContext | null): ConversationRead | null {
  const n = norm(text);
  if (!n || n.split(" ").length > 16) return null;
  const about = context?.about ?? null;

  // ── Corrections and undo of what was just saved ─────────────
  const undo = UNDO.exec(n);
  if (undo) {
    if (undo[1]) return { kind: "undo", which: "last", understood: "Undo your last save" };
    return about?.kind === "saved" ? { kind: "undo", which: "context", understood: "Undo what you just saved" } : null;
  }
  const savedRef = about?.kind === "saved" ? "context" : /\b(?:my|the) last (?:entry|save|record)\b/.test(n) ? "last" : null;
  if (FOCUS_DUP.test(n) && savedRef) return { kind: "correct", which: savedRef, correction: { kind: "focusDuplicate" }, understood: "The study you just saved was already credited by Focus" };
  // A new record ("Actually I studied History for an hour too") is the record pipeline's, not a correction.
  const record = /\b(?:studied|revised|completed|finished|did|learnt|learned|covered|practised|practiced|wrote|ran|walked|drank|attempted)\b/.test(n) && !/^(?:i meant|it was|that was)\b/.test(n);
  if (savedRef && !record) {
    const wrongDate = /\bwrong (?:date|day)\b/.test(n);
    const swap = /^(?:no\s+|sorry\s+|oops\s+)?(?:that|it|this|the (?:entry|last entry)|my last (?:entry|save|record))\s+(?:was|is|should be|should have been)\s+(?:actually\s+|really\s+)?(?:for\s+|on\s+)?(.+?)(?:\s+not\s+(.+))?$/.exec(n) ?? /^(?:no\s+)?(?:actually\s+)?(.+?)\s+not\s+(.+)$/.exec(n) ?? /^(?:i meant|i mean|actually|no)\s+(.+)$/.exec(n);
    const said = swap?.[1] ?? (wrongDate ? n : null);
    if (said !== null && said !== undefined) {
      const minutes = readMinutes(said);
      const day = pastDayOf(said, today);
      const subject = matchSubject(said, subjects);
      const from = swap?.[2] ? matchSubject(swap[2], subjects) : null;
      if (subject && subject.kind === "one" && !minutes && !day) return { kind: "correct", which: savedRef, correction: { kind: "subject", toSubjectId: subject.subject.id }, ...(from && from.kind === "one" ? { subjectId: from.subject.id } : {}), understood: `That was ${subject.subject.name}${from && from.kind === "one" ? `, not ${from.subject.name}` : ""}` };
      if (minutes && !day) return { kind: "correct", which: savedRef, correction: { kind: "minutes", minutes }, understood: `It was ${minutes % 60 ? `${minutes} minutes` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`}` };
      if (day) return { kind: "correct", which: savedRef, correction: { kind: "date", to: day }, understood: `It was ${day === today ? "today" : day === addDays(today, -1) ? "yesterday" : `on ${dayWord(day)}`}` };
      if (wrongDate) return { kind: "correct", which: savedRef, correction: { kind: "date", to: null }, understood: "The date of what you just saved was wrong" };
    }
  }

  // ── A goal: how it's going, its target changed, its target imagined ─
  const status = STATUS.exec(n);
  if (status) return { kind: "goalStatus", goal: goalRefOf(status[1], subjects), understood: "How your goal is going" };
  const change = CHANGE.exec(n);
  if (change) {
    const value = numberOf(change[2]);
    if (value !== null) return { kind: "goalChange", goal: withUnit(goalRefOf(change[1], subjects), change[3]), value, unit: unitOf(change[3]), understood: `A new target of ${value}${change[3] ? ` ${unitOf(change[3]) ?? change[3]}` : ""}` };
  }
  const whatIf = WHAT_IF.exec(n);
  if (whatIf && /\b(?:goal|target|aim)\b/.test(n)) {
    const value = numberOf(whatIf[2]);
    if (value !== null) {
      // Naming no goal ("What if the target were 50 hours?") means the one on screen; the unit narrows only a named one.
      const said = goalRefOf(whatIf[1], subjects);
      const bare = !said.horizon && !said.kind && !said.subjectId && !said.words.length;
      const goal: GoalPick = bare && about?.kind === "goal" ? { id: about.goalId } : about?.kind === "scenario" && about.ask.goalId && !said.horizon && !said.words.length ? { id: about.ask.goalId } : withUnit(said, whatIf[3]);
      return { kind: "goalWhatIf", goal, value, unit: unitOf(whatIf[3]), understood: `What a target of ${value}${whatIf[3] ? ` ${unitOf(whatIf[3]) ?? whatIf[3]}` : ""} would mean` };
    }
  }

  // ── Short follow-ups, against what's on screen ──────────────
  if (USE.test(n)) return about && about.kind !== "saved" ? { kind: "useProposal", understood: "Use what Echo just showed you" } : null;
  if (about?.kind === "goal") {
    const it = IT.exec(n) ?? INSTEAD.exec(n);
    if (it) {
      const value = numberOf(it[1]);
      if (value !== null) return { kind: "goalChange", goal: { id: about.goalId }, value, unit: unitOf(it[2]), understood: `A new target of ${value}${it[2] ? ` ${unitOf(it[2]) ?? it[2]}` : ""}` };
    }
  }
  if (about?.kind === "scenario") {
    const t = TRY.exec(n) ?? IT.exec(n) ?? INSTEAD.exec(n);
    if (t) {
      const value = numberOf(t[1]);
      if (value === null) return null;
      const unit = unitOf(t[2]);
      const last: ScenarioInput = about.last ?? "perDay";
      if (last === "target") return { kind: "scenario", ask: about.ask, params: { ...about.params, target: unit === "minutes" ? value / 60 : value }, last, understood: `The same what-if, with a target of ${value}` };
      // Time per day, as it was said ("five" after "four hours daily" is five hours).
      const minutes = unit === "minutes" ? value : value * 60;
      if (minutes > 16 * 60) return null;
      return { kind: "scenario", ask: about.ask, params: { ...about.params, perDayMinutes: minutes, uniform: true }, last: "perDay", understood: `The same what-if, with ${minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} hours`} a day` };
    }
  }
  return null;
}
