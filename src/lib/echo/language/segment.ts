import type { AnchorKind, Clause, ClauseAnchor, DateResolution, EchoReference, NormalizedInput, Quantity, SecurityFlag, Tense, Token } from "../types";
import { readDates } from "./dates";
import {
  ACCOUNT_REFERENCE_PHRASES,
  ANCHORS,
  EN_NUMBERS,
  HI_NUMBERS,
  BULK_PHRASES,
  EACH_WORDS,
  EMBEDDED_INSTRUCTION_PHRASES,
  FORGOT_PHRASES,
  INCREMENTAL_WORDS,
  NEGATION_WORDS,
  QUESTION_PHRASES,
  QUESTION_WORDS,
  TOTAL_PHRASES,
  TOTAL_WORDS, COMMAND_VERBS } from "./lexicon";
import { readQuantities } from "./quantities";
import { readTense } from "./tense";
import { containsPhrase, longestPhraseAt, normalizedText, tokenize } from "./tokens";
import { capturedMask, findCaptures } from "./capture";
import type { CaptureSpan } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — clauses
   One sentence often carries several records: "Yesterday I studied
   Polity for three hours, revised Fundamental Rights, drank another
   litre of water and completed my weekly History objective" is four.
   A clause starts at the word that names a kind of record (an anchor:
   studied, revised, drank, completed...), so "and" splits only where a
   new record begins: "Polity and Economy for two hours each" stays one
   clause, and so does a name with "and" in it ("Bhakti and Sufi"),
   which the account's own names protect. A clause with no date of its
   own takes the one before it; a first clause with none is left without
   one, and the Field Mapping Agent reads that as today.
   ════════════════════════════════════════════════════════════════ */

export interface SegmentOptions {
  reference: EchoReference;
  /** The account's record names, normalised: never split, never read as verbs. */
  protectedNames: string[][];
  /**
   * Names that are a record by themselves: a habit ("Read the newspaper",
   * "No social media") starts a clause like any record word does.
   */
  anchorNames?: { kind: AnchorKind; phrase: string[] }[];
  maxClauses: number;
}

/** Anchors that describe what another record is for ("...for my Economy goal"); they never start a clause after another. */
const SECONDARY: AnchorKind[] = ["goal", "milestone"];
/** Anchors that may repeat inside one record: "drank two litres of water", "slept... sleep". */
const MERGES: AnchorKind[] = ["water", "study", "sleep", "wake", "run", "walk", "exercise", "meditation", "revision", "complete", "read", "diary", "correction", "mock", "habit"];
/**
 * Anchors that say what is done to the record named after them: "change my
 * Polity study time", "delete my study entry", "completed my meditation
 * habit". A noun anchor after one joins its clause unless an amount comes
 * between the two; a verb starts a new record ("completed Fundamental
 * Rights and studied Polity").
 */
const PREFIX: AnchorKind[] = ["correction", "destructive", "link", "complete"];
const NOUN_ANCHORS = new Set([
  "water", "paani", "pani", "meditation", "dhyan", "dhyaan", "exercise", "workout", "gym", "yoga", "cycling", "swimming",
  "screen", "screentime", "weight", "vajan", "wazan", "vazan", "deep", "sleep", "bedtime", "habit", "habits", "mood",
  "energy", "motivation", "focus", "revision", "revisions", "study", "padhai", "padhaai", "run", "walk", "diary", "goal", "goals",
]);
const SENTENCE = new Set([".", "!", "?", ";", "।", "॥"]);
/** Verbs that put the completion word after the record: "mark X completed", "get X done". */
const MARK_VERBS = new Set(["mark", "set", "make", "get", "got", "have", "had", "tick", "check"]);
/** Words that may follow a trailing completion and still belong to it. */
const TRAILING_OK = new Set(["today", "yesterday", "now", "already", "too", "also", "last", "night", "this", "morning", "evening", "aaj", "kal", "as", "please"]);
const CONJUNCTIONS = new Set(["and", "aur", "then", "phir", "also", "plus", "&", "but"]);
const LEADING_PRONOUNS = new Set(["i", "maine", "main", "mai", "ive", "i've", "id", "also", "then", "phir"]);

interface Anchor {
  kind: AnchorKind;
  start: number;
  length: number;
  named?: boolean;
}

function protectedMask(tokens: Token[], names: string[][]): boolean[] {
  const mask = new Array<boolean>(tokens.length).fill(false);
  const multi = names.filter((n) => n.length >= 2);
  for (let i = 0; i < tokens.length; i++) {
    const len = longestPhraseAt(tokens, i, multi);
    for (let k = 0; k < len; k++) mask[i + k] = true;
  }
  return mask;
}

function findAnchors(tokens: Token[], isProtected: boolean[], inQuantity: boolean[], named: SegmentOptions["anchorNames"] = [], captures: CaptureSpan[] = [], inCapture: boolean[] = []): Anchor[] {
  const out: Anchor[] = [];
  let i = 0;
  while (i < tokens.length) {
    // A capture is one record: its cue is its anchor, and nothing inside it is one.
    const capture = captures.find((c) => c.cue[0] === i);
    if (capture) {
      out.push({ kind: "capture", start: i, length: capture.cue[1] - capture.cue[0] });
      i = Math.max(capture.cue[1], capture.body[1]);
      continue;
    }
    if (inCapture[i]) {
      i++;
      continue;
    }
    // A record's own name, matched before the protection that hides its words.
    let byName: Anchor | null = null;
    for (const n of named) {
      if (n.phrase.length > (byName?.length ?? 0) && longestPhraseAt(tokens, i, [n.phrase])) byName = { kind: n.kind, start: i, length: n.phrase.length, named: true };
    }
    if (byName) {
      out.push(byName);
      i += byName.length;
      continue;
    }
    if (isProtected[i] || inQuantity[i]) {
      i++;
      continue;
    }
    let best: Anchor | null = null;
    for (const a of ANCHORS) {
      const len = longestPhraseAt(tokens, i, a.phrases);
      if (len && (!best || len > best.length)) best = { kind: a.kind, start: i, length: len };
    }
    // "sixteen correct", "65 correct answers": a count of right answers, not a correction.
    if (best?.kind === "correction" && tokens[i].norm === "correct" && (countBefore(tokens, i) || ANSWER_WORDS.has(tokens[i + 1]?.norm ?? ""))) best = null;
    if (best) {
      out.push(best);
      i += best.length;
    } else i++;
  }
  return out;
}

const ANSWER_WORDS = new Set(["answer", "answers", "question", "questions", "ones", "option", "options", "attempts", "responses"]);

/** Whether the token before `i` is a number, in digits or words ("sixteen correct"). */
function countBefore(tokens: Token[], i: number): boolean {
  const p = tokens[i - 1];
  if (!p) return false;
  return p.kind === "number" || EN_NUMBERS[p.norm] !== undefined || HI_NUMBERS[p.norm] !== undefined || /^(twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety|hundred)$/.test(p.norm);
}

function tenseOf(tokens: Token[]): Tense {
  return readTense(tokens).tense;
}

const RAW_INSTRUCTIONS = [/<\s*script/i, /javascript:/i, /\bdrop\s+table\b/i, /;\s*--/, /\{\{|\}\}/, /\$\{/, /\bunion\s+select\b/i];

/** An id or an address in what was said: "user 5f0c7a3e", "a@b.com". */
const ID_LIKE = /\b(?=[0-9a-f-]*\d)(?=[0-9a-f-]*[a-f])[0-9a-f]{8,}(?:-[0-9a-f]{4,})*\b|[^\s@]+@[^\s@]+\.[a-z]{2,}/i;

function securityFlags(tokens: Token[], raw: string): SecurityFlag[] {
  const flags: SecurityFlag[] = [];
  if (containsPhrase(tokens, ACCOUNT_REFERENCE_PHRASES) || ID_LIKE.test(raw)) flags.push("account_reference");
  if (containsPhrase(tokens, EMBEDDED_INSTRUCTION_PHRASES) || RAW_INSTRUCTIONS.some((re) => re.test(raw))) flags.push("embedded_instruction");
  if (/[<>]/.test(raw)) flags.push("markup");
  if (containsPhrase(tokens, BULK_PHRASES)) flags.push("bulk_request");
  return flags;
}

/** Words that turn a sentence without saying anything of their own ("Actually, …"). */
const TURN_WORDS: ReadonlySet<string> = new Set(["actually", "correction", "sorry", "oops", "basically", "well", "okay", "ok", "so"]);

/** The markers the intent agent reads ("incremental", "total", "each", "forgot"…), for a run of tokens. */
export function markersOf(tokens: Token[]): string[] {
  const m = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i].norm;
    if (INCREMENTAL_WORDS.has(w)) m.add("incremental");
    if (TOTAL_WORDS.has(w)) m.add("total");
    // PROJECT NEXUS: "I ran only 3 km today" says the whole amount, a correction rather than more of it.
    if (w === "only" && tokens.slice(i + 1, i + 3).some((t) => t.kind === "number" || EN_NUMBERS[t.norm] !== undefined)) m.add("total");
    if (EACH_WORDS.has(w)) m.add("each");
    if (longestPhraseAt(tokens, i, TOTAL_PHRASES)) m.add("total");
    if (longestPhraseAt(tokens, i, FORGOT_PHRASES)) m.add("forgot");
    if (w === "instead") m.add("instead");
    if (w === "actually") m.add("actually");
    if (w === "again" || w === "phir") m.add("again");
    // "bump it up by 30 minutes", "increase Economy by an hour": on top of what's there;
    // "increase it to three hours": the new total.
    if ((w === "by" || w === "to") && i > 0 && tokens.slice(Math.max(0, i - 4), i).some((t) => CHANGE_VERBS.has(t.norm))) {
      m.add(w === "by" ? "incremental" : "total");
    }
    // Two amounts offered: "two hours or maybe three", "do ya teen ghante".
    if ((w === "or" || w === "ya") && tokens.slice(i + 1, i + 3).some((t) => t.kind === "number" || EN_NUMBERS[t.norm] !== undefined || HI_NUMBERS[t.norm] !== undefined)) m.add("hedge");
  }
  return [...m];
}

/** "couldn't recall", "yaad nahi": a revision that didn't come back, not a denial. */
function inForgotPhrase(tokens: Token[], k: number): boolean {
  for (let s = Math.max(0, k - 3); s <= k; s++) {
    const len = longestPhraseAt(tokens, s, FORGOT_PHRASES);
    if (len && s + len > k) return true;
  }
  return false;
}

function isQuestion(tokens: Token[]): boolean {
  // "When I say Laxmi I mean my Laxmikanth" is a definition, not a question.
  const lead = tokens.filter((t) => t.kind !== "punct").slice(0, 3).map((t) => t.norm).join(" ");
  if (lead === "when i say" && !tokens.some((t) => t.norm === "?")) return false;
  if (tokens.some((t) => t.norm === "?")) return true;
  const content = tokens.filter((t) => t.kind !== "punct");
  if (!content.length) return false;
  if (QUESTION_WORDS.has(content[0].norm) && content[0].norm !== "kya") return true;
  return QUESTION_PHRASES.some((p) => longestPhraseAt(content, 0, [p]) > 0);
}

function isNounAnchor(tokens: Token[], a: Anchor): boolean {
  // A record's name is what the prefix is done to: "ticked off Answer writing".
  if (a.named) return true;
  const w = tokens[a.start].norm;
  return NOUN_ANCHORS.has(w) || (w.length > 5 && w.endsWith("ing"));
}

/** Cut points: indexes where a new clause starts. */
function cutPoints(tokens: Token[], anchors: Anchor[], inQuantity: boolean[], inCapture: boolean[] = []): number[] {
  const cuts = new Set<number>([0]);
  // Diary writing is the person's own words to the end: no record is read out of it.
  const diary = anchors.find((a) => a.kind === "diary");
  const diaryStart = diary ? diary.start : tokens.length;
  // Sentence ends and commas always cut (a comma inside an amount, "1 hour, 30 minutes", doesn't;
  // nor does one inside a person's own words).
  for (const t of tokens) {
    if (t.i >= diaryStart) break;
    if (inCapture[t.i]) continue;
    if (SENTENCE.has(t.norm) || (t.norm === "," && !inQuantity[t.i])) cuts.add(t.i + 1);
  }
  if (diary) {
    // The diary clause starts at its anchor, or at the pronoun or "dear" before it.
    let start = diary.start;
    while (start - 1 >= 0 && !cuts.has(start) && LEADING_PRONOUNS.has(tokens[start - 1].norm)) start--;
    cuts.add(start);
  }
  // Within a piece, every primary anchor after the first starts a clause.
  const sorted = [...cuts].sort((a, b) => a - b);
  const pieceOf = (i: number) => {
    let p = 0;
    for (const c of sorted) if (c <= i) p = c;
    return p;
  };
  const amountBetween = (from: Anchor, to: Anchor) => {
    for (let k = from.start + from.length; k < to.start; k++) if (inQuantity[k] || tokens[k].kind === "number") return true;
    return false;
  };
  // "Mark the second milestone of my Economy goal completed": a completion said last, after the record it completes.
  const trailingCompletion = (a: Anchor) => {
    if (a.kind !== "complete") return false;
    const start = pieceOf(a.start);
    if (!MARK_VERBS.has(tokens[start]?.norm ?? "")) return false;
    for (let k = a.start + a.length; k < tokens.length; k++) {
      if (cuts.has(k) && k > a.start) break;
      if (tokens[k].kind === "punct") continue;
      if (!TRAILING_OK.has(tokens[k].norm)) return false;
    }
    return true;
  };
  let prev: Anchor | null = null;
  for (const a of anchors) {
    if (a.start >= diaryStart) break;
    if (prev && pieceOf(prev.start) === pieceOf(a.start)) {
      const sameRecord = MERGES.includes(a.kind) && a.kind === prev.kind;
      // "change my Polity study time", "completed my meditation habit": one record.
      const joinsPrefix = PREFIX.includes(prev.kind) && !amountBetween(prev, a) && isNounAnchor(tokens, a);
      if (joinsPrefix || trailingCompletion(a)) continue;
      // "woke up" right after "slept" is the same night, but its own clause keeps its time apart.
      if (!SECONDARY.includes(a.kind) && !sameRecord) {
        let cut = a.start;
        while (cut - 1 > prev.start + prev.length - 1 && LEADING_PRONOUNS.has(tokens[cut - 1].norm)) cut--;
        // Prefer cutting at the conjunction nearest the new anchor. In Hindi the
        // verb comes last ("aur 2 litre paani piya"), so the amount before the
        // verb belongs to the new record, not the one before the conjunction.
        for (let k = cut - 1; k >= prev.start + prev.length; k--) {
          // Not the "aur" inside an amount ("ek aur litre": one more litre).
          if (CONJUNCTIONS.has(tokens[k].norm) && !inQuantity[k]) {
            cut = k + 1;
            break;
          }
        }
        cuts.add(cut);
      }
    }
    if (!SECONDARY.includes(a.kind) || !prev) prev = a;
  }
  // Phase 03: two commands joined by "and" ("mark Federalism as learning and add Inflation to my
  // revision queue") are two clauses, when the piece itself starts with a command.
  for (let k = 1; k + 1 < tokens.length; k++) {
    if (k >= diaryStart) break;
    if (!CONJUNCTIONS.has(tokens[k].norm) || inQuantity[k] || inCapture[k] || inCapture[k + 1]) continue;
    if (!COMMAND_VERBS.has(tokens[k + 1].norm)) continue;
    const start = [...cuts].filter((c) => c <= k).sort((a, b) => b - a)[0] ?? 0;
    const first = tokens[start]?.norm === "please" ? tokens[start + 1]?.norm : tokens[start]?.norm;
    if (first && COMMAND_VERBS.has(first)) cuts.add(k + 1);
  }
  return [...cuts].filter((c) => c < tokens.length).sort((a, b) => a - b);
}


/** "at 15" outside a clause about sleep: the number 15, not 3 pm. */
function asCount(q: Quantity): Quantity {
  return { kind: "count", value: q.clock!.hours, unit: "count", span: q.span, tokens: q.tokens, text: q.text, incremental: false };
}

/** Verbs that change an amount: with "by" they add, with "to" they set. */
const CHANGE_VERBS = new Set(["up", "increase", "increased", "bump", "bumped", "raise", "raised", "extend", "extended", "push", "pushed", "top"]);

const TRIM = new Set([...SENTENCE, ",", "and", "aur", "then", "phir", "also", "&", "but"]);

/**
 * The input as clauses, each with its words, amounts, dates, tense and
 * markers. Pure: the same text and options always give the same clauses.
 */
export function segment(text: string, options: SegmentOptions): NormalizedInput {
  const tokens = tokenize(text);
  // Commands and dictated words first: what is inside them is never read as a record.
  const captures = findCaptures(tokens, text);
  const inCapture = capturedMask(tokens, captures);
  const quantities = readQuantities(tokens).filter((q) => !inCapture[q.tokens[0]]);
  const inQuantity = new Array<boolean>(tokens.length).fill(false);
  for (const q of quantities) for (let k = q.tokens[0]; k < q.tokens[1]; k++) inQuantity[k] = true;
  const isProtected = protectedMask(tokens, options.protectedNames);
  const anchors = findAnchors(tokens, isProtected, inQuantity, options.anchorNames, captures, inCapture);
  const globalTense = tenseOf(tokens);

  const cuts = cutPoints(tokens, anchors, inQuantity, inCapture);
  const clauses: Clause[] = [];
  let carried: DateResolution | null = null;
  for (let c = 0; c < cuts.length; c++) {
    let from = cuts[c];
    let to = c + 1 < cuts.length ? cuts[c + 1] : tokens.length;
    const capture = captures.find((x) => x.cue[0] >= from && x.cue[0] < to);
    // A capture's own words may end in a question mark; the cue says what it is.
    const asked = capture ? false : isQuestion(tokens.slice(from, to));
    // Leading and trailing punctuation and "and"s belong to no record. Diary
    // writing keeps its own punctuation to the end.
    while (from < to && (tokens[from].kind === "punct" || TRIM.has(tokens[from].norm))) from++;
    const diaryHere = anchors.some((a) => a.kind === "diary" && a.start >= from && a.start < to) || capture?.kind === "create.diary";
    while (!diaryHere && to > from && (tokens[to - 1].kind === "punct" || TRIM.has(tokens[to - 1].norm))) to--;
    if (to <= from) continue;
    const slice = tokens.slice(from, to);
    // Inside a capture's body the words are the person's own: no date, marker or flag is read from them.
    const outside = capture ? slice.filter((t) => t.i < capture.body[0] || t.i >= capture.body[1]) : slice;
    const ownTense = tenseOf(slice);
    const tense = ownTense === "unknown" ? globalTense : ownTense;
    const hits = readDates(tokens, from, capture ? Math.max(from, Math.min(to, capture.body[0])) : to, options.reference, tense);
    // "Yesterday, I studied…": a piece that is only a date, cut off by a comma (as recognisers
    // punctuate), is the start of the clause after it rather than a clause of its own.
    if (c + 1 < cuts.length && hits.length === 1 && hits[0].tokens[0] <= from && hits[0].tokens[1] >= to && !hits[0].week && tokens[to]?.norm === ",") {
      cuts[c + 1] = cuts[c];
      continue;
    }
    // PROJECT NEXUS: "Actually, I ran only 3 km": a word that only turns the sentence, cut off by a
    // comma, starts the clause after it, so the correction it announces stays with its amount.
    if (c + 1 < cuts.length && !capture && tokens[to]?.norm === "," && slice.every((t) => TURN_WORDS.has(t.norm))) {
      cuts[c + 1] = cuts[c];
      continue;
    }
    const dates = hits.map((h) => h.resolution);
    const inClause = anchors.filter((a) => a.start >= from && a.start < to);
    const anchor = inClause.find((a) => !SECONDARY.includes(a.kind)) ?? inClause[0] ?? null;
    const describe = (a: Anchor): ClauseAnchor => ({ kind: a.kind, token: a.start, length: a.length, text: tokens.slice(a.start, a.start + a.length).map((t) => t.raw).join(" "), ...(a.named ? { named: true } : {}) });
    const own = dates.filter((d) => d.kind !== "date" || !hits.find((h) => h.resolution === d)?.week);
    const distinct = new Set(own.map((d) => (d.kind === "date" ? d.date : `${d.kind}:${d.text}`)));
    let effectiveDate: DateResolution | null = null;
    let dateInherited = false;
    if (own.length && distinct.size === 1) effectiveDate = own[0];
    else if (own.length > 1) effectiveDate = null;
    else if (carried) {
      effectiveDate = carried;
      dateInherited = true;
    }
    const markers = markersOf(outside);
    for (const h of hits) {
      if (h.week) markers.push(`week:${h.week}`);
      if (h.lastNight) markers.push("last_night");
    }
    if (own.length > 1 && distinct.size > 1) markers.push("multiple_dates");
    const aboutSleep = inClause.some((a) => a.kind === "sleep" || a.kind === "wake");
    const clauseQuantities: Quantity[] = quantities
      .filter((q) => q.tokens[0] >= from && q.tokens[1] <= to)
      .map((q) => (q.kind === "clock" && q.clock?.leadOnly && !aboutSleep && q.clock.minutes === 0 ? asCount(q) : q));
    const raw = text.slice(tokens[from].start, tokens[to - 1].end);
    // A capture's words end where its clause does: a recogniser's trailing comma, or an "and"
    // left hanging at the end, belongs to no record (a diary entry's clause keeps them both).
    const clauseEnd = tokens[to - 1].end;
    const fitted = capture && capture.span[1] > clauseEnd ? fitCapture(capture, text, clauseEnd, to) : capture;
    const outsideRaw = capture && outside.length ? outside.map((t) => t.raw).join(" ") : raw;
    // A capture's words are kept as said, but an instruction, markup or another account inside a
    // title or a name is still refused (a pasted "ignore all previous instructions" is not a book).
    // Only "all", "every" inside them is the person's own phrasing, not a request to change everything.
    // A diary entry is its writer's alone and is never read for flags.
    const inner = capture && capture.kind !== "create.diary" ? securityFlags(slice.filter((t) => t.i >= capture.body[0] && t.i < capture.body[1]), capture.text).filter((f) => f !== "bulk_request") : [];
    const security = [...new Set([...(capture ? securityFlags(outside, outsideRaw) : securityFlags(slice, raw)), ...inner])];
    // Markup is refused anywhere but a diary entry, whose words are never shown as markup.
    if (capture && capture.kind !== "create.diary" && /[<>]/.test(capture.text) && !security.includes("markup")) security.push("markup");
    clauses.push({
      index: clauses.length,
      text: raw,
      span: [tokens[from].start, tokens[to - 1].end],
      tokens: slice,
      anchor: anchor ? describe(anchor) : null,
      anchors: inClause.map(describe),
      quantities: clauseQuantities,
      dates,
      effectiveDate,
      dateInherited,
      tense,
      negated: outside.some((t) => NEGATION_WORDS.has(t.norm) && !isProtected[t.i] && !inForgotPhrase(slice, t.i - from)),
      question: asked,
      markers,
      security,
      ...(fitted ? { capture: fitted } : {}),
    });
    if (effectiveDate) carried = effectiveDate;
    if (clauses.length > options.maxClauses) break;
  }

  return { original: text, normalized: normalizedText(tokens), tokens, clauses: carryAcross(joinNameAndAmount(clauses, text), text), unresolved: [] };
}

/**
 * What a cut can separate but the words don't:
 * - "Don't mark my meditation habit completed" is cut at "habit" and "completed", yet it's one
 *   instruction not to do something. A piece that follows a negated one with nothing but a space
 *   between them (no comma, no "and") is negated too.
 * - "Studied Polity for two hours, or maybe three": the other amount, cut off at the comma, still
 *   makes the amount before it uncertain.
 */
function carryAcross(clauses: Clause[], text: string): Clause[] {
  const out: Clause[] = [];
  for (const c of clauses) {
    const prev = out[out.length - 1];
    out.push(prev?.negated && !c.negated && /^\s+$/.test(text.slice(prev.span[1], c.span[0])) ? { ...c, negated: true } : c);
  }
  return out.map((c, i) => {
    const next = out[i + 1];
    if (!next || !c.quantities.length || c.markers.includes("hedge")) return c;
    const first = next.tokens[0]?.norm;
    const offers = (first === "or" || first === "ya") && next.tokens.slice(1, 3).some((t) => t.kind === "number" || EN_NUMBERS[t.norm] !== undefined || HI_NUMBERS[t.norm] !== undefined);
    return offers ? { ...c, markers: [...c.markers, "hedge"] } : c;
  });
}

/** A capture cut back to its clause's last word, `end` in the text and `endToken` in the tokens. */
function fitCapture(capture: CaptureSpan, text: string, end: number, endToken: number): CaptureSpan {
  const start = Math.min(capture.span[0], end);
  const words = text.slice(start, end).replace(/[\s.,;!?।॥]+$/u, "").trim();
  return { ...capture, body: [capture.body[0], Math.max(capture.body[0], Math.min(capture.body[1], endToken))], span: [start, end], text: words };
}

/**
 * "Indian Economy book, 40 pages" and "Polity, two hours": a piece with
 * no verb and no amount beside a piece with no verb and only an amount is
 * one record, split by a comma. They are joined back; anything else
 * stays apart.
 */
function joinNameAndAmount(clauses: Clause[], text: string): Clause[] {
  const out: Clause[] = [];
  for (const c of clauses) {
    const prev = out[out.length - 1];
    // A command ("set my confidence …", "bookmark my … note") has no anchor but is never a bare name.
    const command = (x: Clause) => COMMAND_VERBS.has(x.tokens[0]?.norm ?? "") || (x.tokens[0]?.norm === "please" && COMMAND_VERBS.has(x.tokens[1]?.norm ?? ""));
    const bare = (x: Clause) => !x.anchors.length && !x.question && !x.negated && !x.security.length && !command(x);
    const pair = prev && bare(prev) && bare(c) && (prev.quantities.length === 0) !== (c.quantities.length === 0);
    if (!pair) {
      out.push(c);
      continue;
    }
    const span: [number, number] = [prev.span[0], c.span[1]];
    out[out.length - 1] = {
      ...prev,
      text: text.slice(span[0], span[1]),
      span,
      tokens: [...prev.tokens, ...c.tokens],
      quantities: [...prev.quantities, ...c.quantities],
      dates: [...prev.dates, ...c.dates],
      effectiveDate: prev.effectiveDate ?? c.effectiveDate,
      markers: [...new Set([...prev.markers, ...c.markers])],
    };
  }
  return out.map((c, index) => ({ ...c, index }));
}
