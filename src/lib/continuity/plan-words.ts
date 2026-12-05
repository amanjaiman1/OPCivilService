import type { ISODate } from "../types";
import { matchSubject } from "../intent/subjects";
import { addDays } from "../roadmap";
import type { ScenarioAsk, ScenarioParams, CustomTarget } from "./foresight";
import type { PlanAsk } from "./planner";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — reading a planning request
   Words about the future are never records: "I have three hours
   today" is time to plan with, not three hours studied; "I have an
   important revision tomorrow" is a plan for tomorrow, not a revision
   done. They are read here, before Echo's record pipeline sees them,
   into what the planner, the comeback and Foresight need: the period,
   the goal or subject, the time said. Anything that names a past
   activity ("I studied", "I revised") is left to the record pipeline.
   ════════════════════════════════════════════════════════════════ */

export type PlanningRead =
  | { kind: "plan"; ask: PlanAsk; todayMinutes?: number; perDayMinutes?: number; understood: string }
  | { kind: "comeback"; unrecorded: boolean; /** The day the unrecorded study was, when the words name it. */ day?: ISODate; understood: string }
  | { kind: "foresight"; question: "feasibility" | "whatIf" | "pace" | "extra" | "revisions" | "explore" | "custom"; ask: ScenarioAsk; params: ScenarioParams; understood: string; goalHint?: "weeklyStudy" | "pages" | "topics" };

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, couple: 2,
};

const norm = (t: string) => t.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}.\s-]/gu, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();

/** "120", "one hundred and twenty", "a hundred", "forty five", "2.5": a number from words or digits. */
export function readNumber(words: string): number | null {
  const w = words.trim();
  if (/^\d+(?:\.\d+)?$/.test(w)) return Number(w);
  let parts = w.split(/\s+/).filter((p) => p !== "and" && p !== "of");
  // "a hundred", "a couple": the article isn't a one.
  if (parts.length > 1 && (parts[0] === "a" || parts[0] === "an")) parts = parts.slice(1);
  if (!parts.length) return null;
  let total = 0;
  let current = 0;
  for (const p of parts) {
    if (p === "hundred") {
      current = (current || 1) * 100;
      continue;
    }
    if (p === "thousand") {
      total += (current || 1) * 1000;
      current = 0;
      continue;
    }
    const n = NUMBER_WORDS[p];
    if (n === undefined) return null;
    current += n;
  }
  return total + current;
}

const NUM = "(\\d+(?:\\.\\d+)?|(?:(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|couple|and|of)\\s?)+)";

const tidy = (s: string) => s.replace(/\s+(?:and|of)\s*$/, "").trim();

/** Minutes in a phrase: "three hours", "2.5 hrs", "an hour and a half", "90 minutes", "2 hours 30 minutes", "half an hour". */
export function readMinutes(text: string): number | null {
  const n = norm(text);
  if (/\bhalf an hour\b|\bhalf hour\b/.test(n)) return 30;
  const halfAfter = new RegExp(`\\b${NUM}\\s*(?:hours?|hrs?)\\s+and\\s+a\\s+half\\b`).exec(n);
  if (halfAfter) {
    const h = readNumber(tidy(halfAfter[1]));
    if (h !== null) return Math.round(h * 60 + 30);
  }
  const halfBefore = new RegExp(`\\b${NUM}\\s+and\\s+a\\s+half\\s*(?:hours?|hrs?)\\b`).exec(n);
  if (halfBefore) {
    const h = readNumber(tidy(halfBefore[1]));
    if (h !== null) return Math.round(h * 60 + 30);
  }
  const hours = new RegExp(`\\b${NUM}\\s*(?:hours?|hrs?|h)\\b(?:\\s*(?:and\\s+)?${NUM}\\s*(?:minutes?|mins?)\\b)?`).exec(n);
  if (hours) {
    const h = readNumber(tidy(hours[1]));
    const extra = hours[2] ? readNumber(tidy(hours[2])) : 0;
    if (h !== null) return Math.round(h * 60 + (extra ?? 0));
  }
  const mins = new RegExp(`\\b${NUM}\\s*(?:minutes?|mins?)\\b`).exec(n);
  if (mins) {
    const m = readNumber(tidy(mins[1]));
    if (m !== null) return Math.round(m);
  }
  return null;
}

const PAST_RECORD = /\b(?:i|we|ive|weve)\s+(?:have\s+|had\s+|just\s+|already\s+)*(?:studied|revised|completed|finished|read|did|done|ran|learnt|learned|covered|practised|practiced|wrote)\b/;
const PLAN_VERB = /\b(?:plan|organi[sz]e|arrange|timetable)\b|\bschedule (?:my|the) (?:day|week|preparation|study|studies)\b/;
/** A Roadmap plan to create is a record: "Create a weekly plan for this week". */
const ROADMAP_RECORD = /\b(?:create|add|new|start|make)\b(?:\s+(?:a|an|the|my|this|next))*\s+(?:weekly|monthly|yearly|week|month|year)(?:s)?\s+(?:roadmap\s+)?plan\b|\broadmap\b/;
/** "What should I study next? I have 45 minutes" is NEXUS's question, answered with a Focus session. */
const NEXT_QUESTION = /\bwhat should i (?:study|do|focus on|work on|revise)\b|\bwhat(?:s| is) next\b/;

/**
 * What a planning, comeback or what-if request asks for; null for anything
 * else (a record, an ordinary question), which goes on as before.
 */
export function readPlanningWords(text: string, today: ISODate, subjects: { id: string; name: string }[]): PlanningRead | null {
  const n = norm(text);
  if (!n || ROADMAP_RECORD.test(n) || NEXT_QUESTION.test(n)) return null;
  const subject = (() => {
    const m = matchSubject(n, subjects);
    return m && m.kind === "one" ? m.subject : null;
  })();
  const minutes = readMinutes(n);

  // Study done outside DoOrDie: not recorded, so there is nothing to read; offer to record it.
  if (/\b(?:didnt|did not|forgot to|havent|have not|never)\s+(?:record|log|enter|add|save)\b|\bnot (?:recorded|logged)\b|\boutside (?:the app|doordie)\b|\b(?:studied|was studying) offline\b/.test(n) && /\b(?:studied|study|studying|revised|prepared|preparation|read)\b/.test(n)) {
    const day = /\byesterday\b/.test(n) ? addDays(today, -1) : /\btoday\b/.test(n) ? today : undefined;
    return { kind: "comeback", unrecorded: true, ...(day ? { day } : {}), understood: "You studied but it isn't recorded" };
  }
  if (/\b(?:get|getting|come|coming) back on track\b|\bback on track\b|\brecovery plan\b|\bhelp me (?:restart|start again|get going again|catch up)\b|\bi(?:m| am) back\b|\bcatch up plan\b/.test(n)) {
    return { kind: "comeback", unrecorded: false, understood: "Help to pick up where you left off" };
  }

  // What-if and feasibility questions.
  const custom = /\b(?:can|could) i (?:complete|finish|cover|do|read|revise)\s+(.+?)\s+(topics?|pages?|chapters?|revisions?)\s+in\s+(.+?)\s+(days?|weeks?)\b/.exec(n);
  if (custom) {
    const amount = readNumber(custom[1]);
    const span = readNumber(custom[3]);
    if (amount && span) {
      const unit = custom[2].replace(/s$/, "");
      const kind: CustomTarget["kind"] = unit === "page" ? "pages" : unit === "revision" ? "revisions" : "topics";
      const days = /^week/.test(custom[4]) ? span * 7 : span;
      return { kind: "foresight", question: "custom", ask: { custom: { kind, amount, days } }, params: {}, understood: `Whether ${amount} ${kind} fit in ${days} days` };
    }
  }
  // ONE ECHO: "What if I only study four hours daily?" as well ("only", "just", "can", "could" before the verb).
  if (/\bwhat if i (?:only |just |also |actually |really |can |could |can only |could only )?(?:study|studied|have|had|do|did|put in|give|manage)\b/.test(n) && minutes !== null && /\b(?:daily|a day|per day|each day|every day|everyday)\b/.test(n)) {
    return { kind: "foresight", question: "whatIf", ask: {}, params: { perDayMinutes: minutes, uniform: true }, understood: `What ${minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} hours`} a day would do`, goalHint: "weeklyStudy" };
  }
  if (/\bwhat if i (?:miss|skip|lose|cant study|cannot study|dont study)\b.*\btomorrow\b|\bif i miss tomorrow\b/.test(n)) {
    return { kind: "foresight", question: "whatIf", ask: {}, params: { missed: [addDays(today, 1)] }, understood: "What missing tomorrow would do", goalHint: "weeklyStudy" };
  }
  if (/\bhow many pages\b.*\b(?:every day|each day|per day|a day|daily)\b|\bpages (?:a|per) day\b/.test(n)) {
    return { kind: "foresight", question: "pace", ask: {}, params: {}, understood: "How many pages a day your page goal needs", goalHint: "pages" };
  }
  if (/\b(?:can|could) i (?:revise|finish revising|clear)\b.*\b(?:pending|due|overdue|all my|my) (?:topics|revisions?)\b.*\b(?:this week|by sunday|by the weekend)\b/.test(n)) {
    return { kind: "foresight", question: "revisions", ask: { revisions: true }, params: {}, understood: "Whether this week's due revisions fit" };
  }
  if (/\bhow much (?:more|additional|extra) time\b|\bhow many more hours\b|\bhow much time (?:would|will|do) i (?:still )?need\b/.test(n)) {
    return { kind: "foresight", question: "extra", ask: {}, params: {}, understood: "How much more time your goal needs", goalHint: "weeklyStudy" };
  }
  if (/\b(?:can|could) i (?:still )?(?:maintain|keep|hold)\b.*\b(?:target|goal)\b.*\b(?:availability|time|schedule)\b|\bwhat happens if my availability changes\b/.test(n)) {
    return { kind: "foresight", question: "explore", ask: {}, params: {}, understood: "What a change in your time would do", goalHint: "weeklyStudy" };
  }
  if (/\b(?:can|could|will) i (?:still )?(?:complete|finish|reach|hit|make|meet|achieve|do)\b.*\b(?:goal|target)\b/.test(n)) {
    return { kind: "foresight", question: "feasibility", ask: {}, params: {}, understood: "Whether your goal still fits", goalHint: /\bweek/.test(n) || /\bstudy\b|\bhours?\b/.test(n) ? "weeklyStudy" : undefined };
  }

  // A record of the past is the record pipeline's, however it's worded.
  if (PAST_RECORD.test(n) && !/\bwhat if\b/.test(n)) return null;

  // Commands that open the planner.
  if (/\bimportant revision\b|\brevision (?:day|session|test|exam) tomorrow\b|\brevise (?:a lot|properly|everything) tomorrow\b/.test(n) && /\btomorrow\b/.test(n)) {
    return { kind: "plan", ask: { purpose: "revisionDay", date: addDays(today, 1) }, understood: "A plan that keeps tomorrow for revision" };
  }
  if (/\b(?:help me|i want to|i need to|plan to|how do i|how can i)\s+(?:finish|complete|cover|clear)\b.*\b(?:remaining|rest of|pending|left)\b/.test(n) || (/\b(?:finish|complete)\b.*\bremaining\b.*\btopics\b/.test(n) && !PAST_RECORD.test(n))) {
    if (subject) return { kind: "plan", ask: { purpose: "subject", subjectId: subject.id }, understood: `A plan to finish your remaining ${subject.name} topics` };
  }
  if (/\badjust\b.*\bplan\b|\b(?:replan|re plan|rework|redo)\b.*\b(?:plan|week)\b|\bmy plan (?:isnt|is not|doesnt|does not) (?:working|fit)\b/.test(n)) {
    return { kind: "plan", ask: { purpose: "adjust" }, understood: "Adjusting the rest of this week's plan" };
  }
  // "What can I realistically accomplish?": what fits in the time, which is what a plan works out.
  if (/\bwhat (?:can|could) i (?:realistically |really |actually )?(?:accomplish|achieve|get done|manage|cover|finish|complete)\b/.test(n)) {
    if (/\btoday\b/.test(n)) return { kind: "plan", ask: { purpose: "today" }, ...(minutes !== null ? { todayMinutes: minutes } : {}), understood: "What fits in today" };
    return { kind: "plan", ask: { purpose: "week" }, understood: "What fits in the rest of this week" };
  }
  const available = /\b(?:i have|ive got|i got|i ve got|i can (?:give|spare|study|put in|manage)|i(?:ll| will) have|available|free)\b/.test(n) && minutes !== null;
  if (available && !/\bwhat if\b/.test(n)) {
    const perDay = /\b(?:every day|each day|a day|per day|daily)\b/.test(n);
    const tomorrow = /\btomorrow\b/.test(n);
    if (perDay) return { kind: "plan", ask: { purpose: "week" }, perDayMinutes: minutes!, understood: `A plan for the rest of the week with ${minutes} minutes a day` };
    if (tomorrow) return { kind: "plan", ask: { purpose: "revisionDay", date: addDays(today, 1) }, understood: "A plan for tomorrow" };
    return { kind: "plan", ask: { purpose: "today" }, todayMinutes: minutes!, understood: `A plan for the ${minutes! % 60 ? `${Math.floor(minutes! / 60)} h ${minutes! % 60} min` : `${minutes! / 60} ${minutes === 60 ? "hour" : "hours"}`} you have today` };
  }
  if (PLAN_VERB.test(n) || /\bmake (?:me )?a plan\b|\bwhat should my (?:day|week) look like\b/.test(n)) {
    if (/\b(?:week|rest of the week|this week|next few days|coming days)\b/.test(n)) return { kind: "plan", ask: { purpose: "week" }, understood: "A plan for the rest of this week" };
    if (subject && /\b(?:topics|syllabus|subject)\b/.test(n)) return { kind: "plan", ask: { purpose: "subject", subjectId: subject.id }, understood: `A plan to finish your remaining ${subject.name} topics` };
    if (/\btomorrow\b/.test(n)) return { kind: "plan", ask: { purpose: "revisionDay", date: addDays(today, 1) }, understood: "A plan for tomorrow" };
    if (/\b(?:today|my day|the day|preparation|study|studies)\b/.test(n)) return { kind: "plan", ask: { purpose: "today" }, ...(minutes !== null ? { todayMinutes: minutes } : {}), understood: "A plan for today" };
  }
  return null;
}
