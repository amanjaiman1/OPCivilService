import type { Quantity, Token } from "../types";
import { readQuantities } from "../language/quantities";
import { readDates } from "../language/dates";
import { longestPhraseAt, tokenize } from "../language/tokens";
import type { EchoReference } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — spoken corrections to a draft
   People repair what they say: "I studied Polity for four hours,
   actually make it three and a half", "teen ghante nahi, dhaai ghante",
   "fifty, not fifteen". Echo applies a repair to the draft text, so the
   agents read one corrected instruction and propose one change, not a
   four-hour entry and a second one fixing it.

   A repair replaces an amount, a name or a date in the draft, or drops
   the last instruction ("scratch that"). Its target must be clear: the
   amount it names as wrong ("not fifteen"), else the one amount of the
   same kind in the draft. Two candidates and nothing to choose between
   them is a question back to the person, never a guess. Every edit is
   recorded, and the person sees the corrected draft before anything is
   proposed. Nothing here can approve anything.
   ════════════════════════════════════════════════════════════════ */

/** Words that start a repair of what was just said. */
const CUES: string[][] = [
  ["actually"], ["no", "wait"], ["wait"], ["sorry"], ["i", "mean"], ["i", "meant"], ["rather"], ["correction"], ["make", "it"], ["make", "that"],
  ["change", "it", "to"], ["change", "that", "to"], ["it", "was"], ["it", "should", "be"], ["nahi", "nahi"], ["matlab"], ["galti", "se"],
  ["asal", "mein"], ["maaf", "karna"],
];
/** Words that drop the instruction before them from the draft. */
const CANCEL: string[][] = [["scratch", "that"], ["cancel", "that"], ["cancel", "it"], ["never", "mind"], ["forget", "it"], ["forget", "that"], ["rehne", "do"], ["chhodo"], ["chhod", "do"], ["ignore", "that"], ["remove", "that"]];
/** Words that make what follows a cue an addition, not a repair. */
const ADDITION = new Set(["also", "too", "plus", "additionally", "bhi"]);
const NEGATORS_BEFORE = new Set(["not", "na", "no"]);
const NEGATORS_AFTER = new Set(["nahi", "nahin", "nhi", "not"]);

export type CorrectionEdit =
  | { kind: "replace_amount"; from: string; to: string }
  | { kind: "replace_date"; from: string; to: string }
  | { kind: "add_date"; to: string }
  | { kind: "drop_negated_amount"; text: string }
  | { kind: "cancel_last"; text: string };

export type CorrectionOutcome =
  | { kind: "none" }
  | { kind: "applied"; text: string; edits: CorrectionEdit[] }
  /** The repair can't be placed: ask which amount it means. */
  | { kind: "ask"; question: "which_amount"; candidates: string[]; repair: string };

const textOf = (tokens: Token[], from: number, to: number, src: string) => (from < to ? src.slice(tokens[from].start, tokens[to - 1].end) : "");

function cueAt(tokens: Token[], i: number): number {
  return longestPhraseAt(tokens, i, CUES);
}

/**
 * A bare "no" set off by commas starts a repair: "three hours today, no, two and a half". Only so:
 * "no" elsewhere is often a record's own word ("no social media", "no sugar").
 */
function bareNo(tokens: Token[], i: number): boolean {
  const pause = (t: Token | undefined) => Boolean(t && [",", ";", "-", "—", "–"].includes(t.norm));
  return tokens[i]?.norm === "no" && i > 0 && pause(tokens[i - 1]) && pause(tokens[i + 1]);
}

/** A quantity is "negated" in a repair when "not" comes before it or "nahi" after it: it names the wrong value. */
function negated(tokens: Token[], q: Quantity): boolean {
  const before = tokens[q.tokens[0] - 1]?.norm;
  const before2 = `${tokens[q.tokens[0] - 2]?.norm ?? ""} ${before ?? ""}`;
  const after = tokens[q.tokens[1]]?.norm;
  return (before !== undefined && NEGATORS_BEFORE.has(before)) || before2 === "instead of" || (after !== undefined && NEGATORS_AFTER.has(after));
}

const compatible = (target: Quantity, value: Quantity) => value.kind === "count" || target.kind === value.kind;
const numberSaid = (q: Quantity) => (q.kind === "duration" && q.sourceUnit && /^(h|hr|hrs|hour|hours|ghant)/.test(q.sourceUnit) ? q.value / 60 : q.value);

/** The replacement text for `target`: the new amount, with the target's unit when the repair left it out ("fifty, not fifteen"). */
function replacement(target: Quantity, value: Quantity, src: string, tokens: Token[]): string {
  const said = textOf(tokens, value.tokens[0], value.tokens[1], src);
  if (value.kind !== "count" || target.kind === "count" || !target.sourceUnit) return said;
  // The target's unit word, as it was said.
  const unit = tokens.slice(target.tokens[0], target.tokens[1]).find((t) => t.norm === target.sourceUnit);
  return unit ? `${said} ${unit.raw}` : said;
}

/**
 * Applies the repairs in `utterance` to `draft` (the instructions said so
 * far, "" for a fresh one). With an empty draft, repairs inside the
 * utterance itself are applied ("…four hours, actually make it three").
 */
export function applyCorrections(draft: string, utterance: string, reference: EchoReference, options: { target?: string } = {}): CorrectionOutcome {
  const base = draft.trim();
  const full = base ? `${base} ${utterance.trim()}` : utterance.trim();
  const tokens = tokenize(full);
  const offset = base ? base.length + 1 : 0;
  const startToken = tokens.findIndex((t) => t.start >= offset);
  if (startToken < 0) return { kind: "none" };

  // "scratch that": drop the instruction before it.
  for (let i = startToken; i < tokens.length; i++) {
    if (!longestPhraseAt(tokens, i, CANCEL)) continue;
    const sentenceEnds = tokens.slice(0, i).filter((t) => [".", "!", "?", "।", ","].includes(t.norm));
    const cut = sentenceEnds.length >= 1 && sentenceEnds[sentenceEnds.length - 1].i < i - 1 ? sentenceEnds[sentenceEnds.length - 1] : sentenceEnds[sentenceEnds.length - 2];
    const keepTo = cut ? cut.end : 0;
    const dropped = full.slice(keepTo, tokens[i].start).trim();
    if (!dropped) return { kind: "none" };
    const after = textOf(tokens, i + longestPhraseAt(tokens, i, CANCEL), tokens.length, full).replace(/^[\s,.;:!?।]+/, "");
    const text = `${full.slice(0, keepTo).trim()} ${after}`.trim();
    return { kind: "applied", text, edits: [{ kind: "cancel_last", text: dropped }] };
  }

  // The repair starts at a cue; with no cue, an amount marked wrong ("teen ghante nahi, …") is a repair too.
  let cue = -1;
  for (let i = startToken; i < tokens.length; i++) {
    if (cueAt(tokens, i) || bareNo(tokens, i)) {
      cue = i;
      break;
    }
  }
  const quantities = readQuantities(tokens);
  if (cue < 0) {
    const wrong = quantities.filter((q) => q.tokens[0] >= startToken && negated(tokens, q));
    const right = quantities.filter((q) => q.tokens[0] >= startToken && !negated(tokens, q));
    if (wrong.length === 1 && right.length >= 1 && compatible(right[0], wrong[0])) {
      const w = wrong[0];
      let to = w.tokens[1] + 1;
      while (to < tokens.length && [",", "."].includes(tokens[to].norm)) to++;
      const from = tokens[w.tokens[0] - 1] && NEGATORS_BEFORE.has(tokens[w.tokens[0] - 1].norm) ? w.tokens[0] - 1 : w.tokens[0];
      // "teen ghante padhi, teen ghante nahi, dhaai ghante": the amount named wrong was said before,
      // so that one becomes the right one, and the repair itself goes.
      const same = (q: Quantity) => compatible(q, w) && (Math.abs(numberSaid(q) - numberSaid(w)) < 1e-9 || Math.abs(q.value - w.value) < 1e-9);
      const earlier = right.filter((q) => q.tokens[1] <= w.tokens[0] && same(q));
      const next = right.find((q) => q.tokens[0] >= w.tokens[1] && compatible(q, w) && !same(q));
      if (earlier.length === 1 && next) {
        const e = earlier[0];
        const said = textOf(tokens, next.tokens[0], next.tokens[1], full);
        const between = full.slice(tokens[e.tokens[1] - 1].end, tokens[from].start).replace(/[\s,;]+$/, "");
        const text = `${full.slice(0, tokens[e.tokens[0]].start)}${said}${between}${full.slice(tokens[next.tokens[1] - 1].end)}`.replace(/\s+/g, " ").trim();
        return { kind: "applied", text: closeSentence(text, full), edits: [{ kind: "replace_amount", from: e.text, to: said }] };
      }
      // Drop "<amount> nahi," and keep the rest: "dhaai ghante polity padhi".
      const text = `${full.slice(0, tokens[from].start)}${full.slice(tokens[to]?.start ?? full.length)}`.replace(/\s+/g, " ").trim();
      return { kind: "applied", text, edits: [{ kind: "drop_negated_amount", text: textOf(tokens, from, to, full) }] };
    }
    return { kind: "none" };
  }

  // "Actually, I also studied Economy for an hour" adds something; it doesn't repair anything.
  if (tokens.slice(cue).some((t) => ADDITION.has(t.norm))) return { kind: "none" };
  const before = quantities.filter((q) => q.tokens[1] <= cue);
  const repair = quantities.filter((q) => q.tokens[0] >= cue);
  const wrong = repair.filter((q) => negated(tokens, q));
  const right = repair.filter((q) => !negated(tokens, q));
  const repairText = textOf(tokens, cue, tokens.length, full);

  if (right.length === 1) {
    const value = right[0];
    let candidates = before.filter((q) => compatible(q, value));
    if (wrong.length) {
      const named = wrong[0];
      candidates = candidates.filter((q) => Math.abs(numberSaid(q) - numberSaid(named)) < 1e-9 || Math.abs(q.value - named.value) < 1e-9);
    }
    if (!candidates.length) return { kind: "none" };
    // The person's answer to "which amount?" picks one.
    if (candidates.length > 1 && options.target !== undefined) candidates = candidates.filter((q) => q.text === options.target);
    if (!candidates.length) return { kind: "none" };
    if (candidates.length > 1) return { kind: "ask", question: "which_amount", candidates: candidates.map((q) => q.text), repair: repairText };
    const target = candidates[0];
    const to = replacement(target, value, full, tokens);
    const text = `${full.slice(0, tokens[target.tokens[0]].start)}${to}${full.slice(tokens[target.tokens[1] - 1].end, tokens[cue].start)}`.replace(/[\s,;]+$/, "").trim();
    return { kind: "applied", text: closeSentence(text, full), edits: [{ kind: "replace_amount", from: target.text, to }] };
  }

  // "actually that was yesterday": a date for the instruction before.
  if (!repair.length) {
    const head = full.slice(0, tokens[cue].start);
    const headTokens = tokenize(head);
    const tail = tokens.slice(cue);
    const newDates = readDates(tokens, cue, tokens.length, reference, "past");
    if (newDates.length === 1 && newDates[0].resolution.kind === "date") {
      const said = newDates[0].resolution.text;
      const oldDates = readDates(headTokens, 0, headTokens.length, reference, "past");
      if (oldDates.length === 1) {
        const o = oldDates[0].resolution;
        const text = `${head.slice(0, o.span[0])}${said}${head.slice(o.span[1])}`.replace(/[\s,;]+$/, "").trim();
        return { kind: "applied", text: closeSentence(text, full), edits: [{ kind: "replace_date", from: o.text, to: said }] };
      }
      if (oldDates.length === 0 && tail.length) {
        const text = `${said[0].toUpperCase()}${said.slice(1)} ${head.trim().replace(/[\s,;.]+$/, "")}`;
        return { kind: "applied", text: closeSentence(text, full), edits: [{ kind: "add_date", to: said }] };
      }
    }
  }
  return { kind: "none" };
}

function closeSentence(text: string, original: string): string {
  return /[.!?।]$/.test(original.trim()) && !/[.!?।]$/.test(text) ? `${text}.` : text;
}
