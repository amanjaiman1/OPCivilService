import type { CaptureKind, CaptureSpan, Token } from "../types";
import { ANCHORS, COMMAND_VERBS, EN_NUMBERS, EN_TENS } from "./lexicon";
import { longestPhraseAt } from "./tokens";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — captures: commands and dictated words
   Some things a person says are their own words to keep, not a record
   to read: "my biggest achievement was completing Modern History", "I
   learned that I need to revise concepts immediately after completing
   them", "the correct answer is that the Supreme Court also has writ
   jurisdiction". Read as records, "completing" would tick a topic and
   "revise" would log a revision. And some are commands whose object
   is a name: "add a book titled India's Struggle for Independence",
   "create an objective to complete Environment by Sunday".

   A capture starts at a cue and its body runs to the end of the
   sentence (a diary entry's to the end of what was said). Inside the
   body nothing is read as a record, an amount or a date by the
   segmenter, and no word in it is treated as an instruction; the
   module that owns the capture reads only what it needs from it (a
   title, "under Indian Polity", "by Sunday") and keeps the rest as
   said. The body stops early only where a new record plainly starts:
   ", and I drank two litres of water".

   Cues that describe a record made earlier in the same request ("the
   correct answer is …", "put it under …") are only read after the
   command that made it, so "I thought about Polity" is never a
   mistake's answer.
   ════════════════════════════════════════════════════════════════ */

type Slot =
  | { kind: "words"; words: ReadonlySet<string>; optional: boolean }
  /** Any 1..max words, captured as the cue's detail ("a <meditation> habit"). */
  | { kind: "gap"; min: number; max: number };

const W = (...words: string[]): Slot => ({ kind: "words", words: new Set(words), optional: false });
const O = (...words: string[]): Slot => ({ kind: "words", words: new Set(words), optional: true });
const GAP = (min: number, max: number): Slot => ({ kind: "gap", min, max });

interface CueDef {
  kind: CaptureKind;
  slots: Slot[];
  /** "sentence": to the end of the sentence; "end": to the end of the input (a diary entry). */
  body: "sentence" | "end";
  /** Read only after a command earlier in the request made a record of this kind. */
  after?: CaptureKind[] | "any_create";
  /** A fixed detail for the capture (a review question key). */
  detail?: string;
  /** PROJECT NEXUS: only when the body says an amount ("run 30 km this week"): an aim with a number to reach. */
  needsAmount?: boolean;
  /** The cue doesn't apply when the body starts with one of these words: "I want to add a topic" is a command. */
  notBefore?: ReadonlySet<string>;
}

/** Words that start a request rather than an aim: "I want to log two hours", "I'd like to mark it done". */
export const REQUEST_STARTS: ReadonlySet<string> = new Set([...COMMAND_VERBS, "log", "record", "note", "save", "tick", "write", "delete", "remove", "clear", "know", "see", "check", "ask", "tell", "find"]);

/** PROJECT NEXUS: the words that say an aim rather than something done, at the start of a sentence. */
export const INTENTION_LEADS: readonly (readonly string[])[] = [
  ["i", "want", "to"],
  ["i", "really", "want", "to"],
  ["i", "wanna"],
  ["id", "like", "to"],
  ["i", "would", "like", "to"],
  ["i", "plan", "to"],
  ["im", "planning", "to"],
  ["i", "am", "planning", "to"],
  ["i", "intend", "to"],
  ["i", "aim", "to"],
  ["im", "aiming", "to"],
  ["i", "am", "aiming", "to"],
  ["i", "hope", "to"],
  ["i", "will"],
  ["ill"],
  ["im", "going", "to"],
  ["i", "am", "going", "to"],
  ["im", "gonna"],
  ["i", "need", "to"],
  ["i", "have", "to"],
  ["i", "should"],
  ["i", "must"],
];

const ARTICLE = ["a", "an", "the"];
const MY = ["my", "today", "todays", "the", "one", "yesterday", "yesterdays", "aaj"];
const SIZE = ["biggest", "big", "main", "best", "greatest", "key", "major", "top", "sabse", "badi", "bada"];
const BE = ["was", "is", "were", "are", ":", "thi", "tha", "hai", "hain"];
const CREATE = ["add", "create", "make", "start", "new", "set", "record", "log", "save", "note"];
const MISTAKE_WORDS = ["conceptual", "factual", "guessing", "guess", "careless", "silly", "revision", "failure", "time", "pressure"];

/** Every cue, most specific first: the first that matches at a token wins. */
const CUES: CueDef[] = [
  /* ── the journal's own words ───────────────────────────── */
  { kind: "journal.wins", body: "sentence", slots: [W("record", "log", "note", "add", "save"), O("my", "a", "the", "today", "todays"), O(...SIZE), W("achievement", "win", "accomplishment"), O("for", "of"), O("today", "the"), O("day"), O("as", ":")] },
  { kind: "journal.wins", body: "sentence", slots: [O(...MY), O("day"), O(...SIZE), W("achievement", "achievements", "win", "wins", "accomplishment", "accomplishments", "kamyabi", "uplabdhi"), O("today", "yesterday", "aaj"), O("of"), O("the", "today"), O("day"), W(...BE)] },
  { kind: "journal.failures", body: "sentence", slots: [W("record", "log", "note", "add"), O("my", "a", "the", "today"), O(...SIZE), W("failure", "setback")] },
  { kind: "journal.failures", body: "sentence", slots: [O(...MY), O(...SIZE), W("failure", "failures", "setback", "setbacks"), O("today", "yesterday"), W(...BE)] },
  { kind: "journal.lessons", body: "sentence", slots: [W("record", "log", "note", "add"), O("my", "a", "the", "today"), W("lesson"), O("learned", "learnt"), O(":", "as")] },
  { kind: "journal.lessons", body: "sentence", slots: [O(...MY), W("lesson", "lessons"), O("learned", "learnt", "of"), O("today", "yesterday", "the"), O("day"), W(...BE)] },
  { kind: "journal.lessons", body: "sentence", slots: [W("i"), W("learned", "learnt", "realised", "realized"), O("today", "yesterday"), W("that", ":")] },
  { kind: "journal.highlights", body: "sentence", slots: [O(...MY), W("highlight"), O("of"), O("the", "today"), O("day"), W(...BE)] },
  { kind: "journal.reflection", body: "sentence", slots: [O("my", "today", "todays"), W("reflection"), O("for"), O("today", "the"), O("day"), W(...BE)] },
  { kind: "journal.reflection", body: "sentence", slots: [W("add", "write", "record"), O("a", "my"), W("reflection"), O(":")] },
  { kind: "journal.tags", body: "sentence", slots: [W("tag"), W("today", "todays", "this", "the"), O("day", "entry", "journal"), W("as", "with", ":")] },
  { kind: "life.note", body: "sentence", slots: [O("add", "record", "write"), O("a", "my"), W("health", "wellbeing"), W("note"), O(":", "is", "that")] },

  /* ── commands that make a record ───────────────────────── */
  // "Create a diary entry titled A Productive Day. Today I felt …": the title, then the entry to the end.
  { kind: "create.diary", body: "end", slots: [W(...CREATE, "write"), O(...ARTICLE), O("new"), W("diary"), W("entry", "note"), O("titled", "called", "named", ":")] },
  { kind: "create.topic", body: "sentence", slots: [W("add", "create", "make"), O(...ARTICLE), O("new"), W("topic"), O("called", "named", "titled")] },
  { kind: "create.subject", body: "sentence", slots: [W("add", "create", "make"), O(...ARTICLE), O("new"), W("subject"), O("called", "named", "titled")] },
  { kind: "create.book", body: "sentence", slots: [W("add", "create", "make"), O(...ARTICLE), O("new"), W("book"), O("called", "named", "titled")] },
  { kind: "create.currentAffair", body: "sentence", slots: [W(...CREATE), O(...ARTICLE), O("new"), W("current"), W("affairs", "affair"), O("note", "item", "entry", "story"), O("titled", "called", "named", "on", "about")] },
  { kind: "create.mistake", body: "sentence", slots: [W("record", "log", "add", "note", "save"), O(...ARTICLE), O("new"), O(...MISTAKE_WORDS), O(...MISTAKE_WORDS), W("mistake", "error")] },
  { kind: "create.mistake", body: "sentence", slots: [W("i"), W("made"), O(...ARTICLE), O(...MISTAKE_WORDS), O(...MISTAKE_WORDS), W("mistake", "error")] },
  { kind: "create.habit", body: "sentence", slots: [W("create", "add", "start", "make", "begin"), O(...ARTICLE), O("new"), GAP(0, 4), W("habit"), O("called", "named", "titled")] },
  { kind: "create.goal", body: "sentence", slots: [W("create", "add", "set", "make", "start"), O(...ARTICLE), O("new"), GAP(0, 3), W("goal"), O("to", "of", "called", "named", "titled", ":")] },
  // PROJECT NEXUS: an aim with an amount is a goal to set ("I want to run 30 km this week", "my target
  // this month is to finish 20 topics"), never a record of something done. Without an amount it isn't
  // captured, and the intent agent records nothing for it (intention_not_a_record).
  ...INTENTION_LEADS.map((lead): CueDef => ({ kind: "create.goal", body: "sentence", needsAmount: true, notBefore: REQUEST_STARTS, slots: lead.map((w) => W(w)) })),
  { kind: "create.goal", body: "sentence", needsAmount: true, notBefore: REQUEST_STARTS, slots: [W("my"), O("new"), W("goal", "target", "aim"), O("for"), O("this", "the", "today", "todays"), O("week", "weeks", "month", "months", "quarter", "day"), W("is", ":"), O("to")] },
  { kind: "create.planItem", body: "sentence", slots: [W("create", "add", "set", "make"), O(...ARTICLE), O("new"), O("weekly", "monthly", "yearly"), W("objective", "activity", "milestone", "task"), O("to", "called", "named", "titled", "for", ":")] },
  // "Add Modern History to next week's Roadmap": the title comes first.
  { kind: "create.planItem", body: "sentence", slots: [W("add", "put", "plan"), GAP(1, 7), W("to", "in", "into", "on"), O("my", "the"), O("next", "this", "coming"), O("week", "weeks", "month", "months", "year", "years", "weekly", "monthly", "yearly"), W("roadmap", "plan")] },
  { kind: "create.plan", body: "sentence", slots: [W("create", "add", "make", "start", "set"), O(...ARTICLE), O("new"), W("weekly", "monthly", "yearly", "week", "month", "year"), W("plan", "roadmap")] },
  { kind: "create.plan", body: "sentence", slots: [W("create", "add", "make", "start"), O(...ARTICLE), O("new"), W("plan", "roadmap"), W("for")] },

  /* ── what a mistake said ───────────────────────────────── */
  { kind: "mistake.userAnswer", body: "sentence", after: ["create.mistake"], slots: [W("i"), O("had", "have"), W("incorrectly", "wrongly", "mistakenly", "falsely", "thought", "believed", "assumed", "answered", "marked", "chose", "wrote"), O("thought", "believed", "assumed", "answered", "marked", "chose", "wrote", "said"), O("that", ":")] },
  { kind: "mistake.userAnswer", body: "sentence", after: ["create.mistake"], slots: [O("my"), O("wrong", "incorrect", "original"), W("answer"), W("was", ":"), O("that")] },
  { kind: "mistake.correctAnswer", body: "sentence", after: ["create.mistake"], slots: [O("my", "the"), W("correction"), W("is", "was", ":"), O("that")] },
  { kind: "mistake.correctAnswer", body: "sentence", after: ["create.mistake"], slots: [O("the"), W("correct", "right"), W("answer"), W("is", "was", ":"), O("that")] },
  { kind: "mistake.question", body: "sentence", after: ["create.mistake"], slots: [O("the"), W("question"), W("was", "is", "asked", ":"), O("that")] },
  { kind: "mistake.explanation", body: "sentence", after: ["create.mistake"], slots: [O("the"), W("explanation", "reason"), W("is", "was", ":"), O("that")] },
  { kind: "mistake.source", body: "sentence", after: ["create.mistake"], slots: [O("the"), W("source"), W("is", "was", ":")] },

  /* ── what a current-affairs note said ──────────────────── */
  { kind: "currentAffair.summary", body: "sentence", after: ["create.currentAffair"], slots: [O("the"), W("note", "summary", "content", "gist"), W("is", "says", "reads", ":"), O("that")] },
  { kind: "currentAffair.summary", body: "sentence", after: ["create.currentAffair"], slots: [W("it"), W("says", "reads"), O("that")] },
  { kind: "currentAffair.source", body: "sentence", after: ["create.currentAffair"], slots: [O("the"), W("source"), W("is", "was", ":")] },

  /* ── reviews ───────────────────────────────────────────── */
  { kind: "review.answer", body: "sentence", detail: "wentWell", slots: [O("for", "in"), O("this", "last", "my"), O("week", "weeks", "weekly", "month", "months", "monthly", "year", "years", "yearly"), O("performance"), O("review"), O(","), W("what"), W("went"), W("well"), W(...BE)] },
  { kind: "review.answer", body: "sentence", detail: "struggled", slots: [O("for", "in"), O("this", "last", "my"), O("week", "weeks", "weekly", "month", "months", "monthly", "year", "years", "yearly"), O("performance"), O("review"), O(","), W("what"), W("didnt", "did"), O("not"), W("go"), W("well"), W(...BE)] },
  { kind: "review.answer", body: "sentence", detail: "attention", slots: [O("for", "in"), O("this", "last", "my"), O("week", "weeks", "weekly", "month", "months", "monthly", "year", "years", "yearly"), O("performance"), O("review"), O(","), O("my"), W("areas", "area"), W("for", "of", "to"), W("improvement", "improve"), W(...BE)] },
  { kind: "review.answer", body: "sentence", detail: "change", slots: [O("for", "in"), O("this", "last", "my"), O("week", "weeks", "weekly", "month", "months", "monthly", "year", "years", "yearly"), O("performance"), W("review"), O(","), O("my"), W("lessons", "lesson"), O("learned", "learnt"), W(...BE)] },
  { kind: "review.answer", body: "sentence", detail: "priorities", slots: [O("for", "in"), O("this", "last", "my"), O("week", "weeks", "weekly", "month", "months", "monthly", "year", "years", "yearly"), O("performance"), O("review"), O(","), O("my"), O("next"), O("week", "weeks", "month", "months", "year", "years", "period", "periods"), W("priorities", "priority"), O("for"), O("next"), O("week", "month", "year", "time"), W(...BE)] },

  /* ── notes on goals and plans ──────────────────────────── */
  { kind: "goal.note", body: "sentence", slots: [W("add", "write", "record"), O(...ARTICLE), W("note"), W("to", "on", "for"), O("my", "the"), GAP(1, 5), W("goal"), O(":", "saying", "that")] },
  { kind: "plan.notes", body: "sentence", slots: [W("add", "write", "record"), O(...ARTICLE), W("note"), W("to", "on", "for"), O("my", "the"), O("this", "next"), W("week", "weeks", "month", "months", "year", "years"), O("plan", "roadmap"), O(":", "saying", "that")] },
];

/** The capture kinds that make a record. */
export const CREATE_KINDS: ReadonlySet<CaptureKind> = new Set(CUES.map((c) => c.kind).filter((k) => k.startsWith("create.")));

/* ── matching ──────────────────────────────────────────────── */

interface CueMatch {
  end: number;
  gap: [number, number] | null;
}

/** Whether a cue's slots match from token `i`; the longest way they can. */
function matchSlots(tokens: Token[], i: number, slots: Slot[], k = 0, gap: [number, number] | null = null): CueMatch | null {
  if (k === slots.length) return { end: i, gap };
  const slot = slots[k];
  if (slot.kind === "words") {
    const w = tokens[i]?.norm;
    const here = w !== undefined && slot.words.has(w) ? matchSlots(tokens, i + 1, slots, k + 1, gap) : null;
    if (here) return here;
    return slot.optional ? matchSlots(tokens, i, slots, k + 1, gap) : null;
  }
  // A gap: shortest first, so the slot after it decides where it ends.
  for (let n = slot.min; n <= slot.max; n++) {
    if (n > 0 && tokens.slice(i, i + n).some((t) => t.kind === "punct")) break;
    if (i + n > tokens.length) break;
    const rest = matchSlots(tokens, i + n, slots, k + 1, n > 0 ? [i, i + n] : gap);
    if (rest) return rest;
  }
  return null;
}

const SENTENCE_END = new Set([".", "!", "?", ";", "।", "॥"]);
const JOINERS = new Set([",", "and", "aur", "but", "then", "also", "plus", "phir"]);
const SUBJECT_WORDS = new Set(["i", "maine", "main", "mai", "ive"]);
const SOFT = new Set(["also", "then", "phir", "bhi", "again"]);
/** Record words that, right after "and I", start a new record rather than continue the person's words. */
const RECORD_STARTS = ANCHORS.filter((a) => ["study", "revision", "complete", "run", "walk", "water", "exercise", "meditation", "sleep", "wake", "read", "mock"].includes(a.kind)).flatMap((a) => a.phrases);
const LEADS = new Set(["that", ":", ",", "-", "–", "—", "as"]);
const POSSESSIVE = new Set(["my", "your", "our", "existing", "mera", "meri", "mere"]);

/** Words that place an aim after today. */
const FUTURE_WORDS: ReadonlySet<string> = new Set(["tomorrow", "tomorrows", "next", "coming", "upcoming", "parso"]);

/** The first token of the sentence token `i` is in. */
function sentenceStart(tokens: Token[], i: number): number {
  for (let k = i - 1; k >= 0; k--) if (SENTENCE_END.has(tokens[k].norm)) return k + 1;
  return 0;
}

/** Where a body that started at `from` stops: the end of its sentence, or where a new record starts. */
function bodyEnd(tokens: Token[], from: number, to: "sentence" | "end"): number {
  if (to === "end") return tokens.length;
  for (let k = from; k < tokens.length; k++) {
    const w = tokens[k].norm;
    if (SENTENCE_END.has(w)) return k;
    if (k > from && JOINERS.has(w)) {
      // "… every weekday and add Inflation to my revision queue": the next command starts here.
      if (w !== "," && COMMAND_VERBS.has(tokens[k + 1]?.norm ?? "")) return k;
      let j = k + 1;
      if (tokens[j] && SUBJECT_WORDS.has(tokens[j].norm)) j++;
      while (tokens[j] && SOFT.has(tokens[j].norm)) j++;
      if (longestPhraseAt(tokens, j, RECORD_STARTS)) return k;
      // Hindi puts the verb last: "aur maine 2 litre paani piya".
      if (j > k + 1 && tokens[j]?.kind === "number") {
        for (let x = j + 1; x <= j + 3 && x < tokens.length; x++) if (longestPhraseAt(tokens, x, RECORD_STARTS)) return k;
      }
    }
  }
  return tokens.length;
}

/** Every capture in the input, left to right, none inside another. */
export function findCaptures(tokens: Token[], text: string): CaptureSpan[] {
  const out: CaptureSpan[] = [];
  const made = new Set<CaptureKind>();
  let i = 0;
  while (i < tokens.length) {
    let hit: { def: CueDef; m: CueMatch } | null = null;
    // A cue starts a sentence or follows a joiner, a date word or a pronoun; not mid-name.
    for (const def of CUES) {
      if (def.after === "any_create" && !made.size) continue;
      if (Array.isArray(def.after) && !def.after.some((k) => made.has(k))) continue;
      const m = matchSlots(tokens, i, def.slots);
      if (!m || m.end === i) continue;
      // A cue made only of optional words that matched nothing is not a cue.
      if (!hit || m.end > hit.m.end) hit = { def, m };
    }
    if (!hit) {
      i++;
      continue;
    }
    // "Make my meditation habit five days a week" changes a habit; it doesn't make one.
    if (hit.def.kind.startsWith("create.") && hit.m.gap && POSSESSIVE.has(tokens[hit.m.gap[0]].norm)) {
      i++;
      continue;
    }
    let from = hit.m.end;
    while (from < tokens.length && LEADS.has(tokens[from].norm)) from++;
    const to = bodyEnd(tokens, from, hit.def.body);
    const bodyTokens = tokens.slice(from, to);
    // An aim's cue applies only to an aim: a request after it ("I want to add …") or no amount to reach isn't a goal.
    if (hit.def.notBefore && bodyTokens.length && hit.def.notBefore.has(bodyTokens[0].norm)) {
      i++;
      continue;
    }
    if (hit.def.needsAmount && !bodyTokens.some((t) => t.kind === "number" || EN_NUMBERS[t.norm] !== undefined || EN_TENS[t.norm] !== undefined)) {
      i++;
      continue;
    }
    // A goal is measured from today: an aim for tomorrow or next week isn't one it can measure, so it stays unsaid.
    if (hit.def.needsAmount && tokens.slice(sentenceStart(tokens, i), to).some((t) => FUTURE_WORDS.has(t.norm))) {
      i++;
      continue;
    }
    const span: [number, number] = bodyTokens.length ? [bodyTokens[0].start, bodyTokens[bodyTokens.length - 1].end] : [tokens[hit.m.end - 1].end, tokens[hit.m.end - 1].end];
    const body = bodyTokens.length ? text.slice(span[0], span[1]) : "";
    const gap = hit.m.gap;
    const detail = hit.def.detail ?? (gap ? text.slice(tokens[gap[0]].start, tokens[gap[1] - 1].end) : undefined);
    // A diary entry keeps its own punctuation; a sentence's words lose the full stop that ends them.
    const kept = hit.def.body === "end" ? body.trim() : body.replace(/[\s.,;!?।॥]+$/u, "").trim();
    out.push({ kind: hit.def.kind, cue: [i, hit.m.end], body: [from, to], text: kept, span, ...(detail !== undefined ? { detail } : {}) });
    if (hit.def.kind.startsWith("create.")) made.add(hit.def.kind);
    i = Math.max(to, hit.m.end);
  }
  return out;
}

/** Tokens inside any capture's cue or body. */
export function capturedMask(tokens: Token[], captures: CaptureSpan[]): boolean[] {
  const mask = new Array<boolean>(tokens.length).fill(false);
  for (const c of captures) for (let k = c.cue[0]; k < Math.max(c.body[1], c.cue[1]); k++) mask[k] = true;
  return mask;
}
