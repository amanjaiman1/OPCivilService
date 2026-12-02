import type { Token } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — command patterns over a clause's words
   A command such as "set my confidence in Parliament to eighty percent"
   is matched as a regular expression over the clause's normalised
   words, joined by single spaces. Named groups come back as token
   ranges, so the words they cover are read with the same tokens,
   offsets and record matching as everything else, and the original
   text is never re-typed.
   ════════════════════════════════════════════════════════════════ */

export interface WordSeq {
  text: string;
  /** Character offset of each token's word in `text`. */
  starts: number[];
  tokens: Token[];
}

/** The clause's words, punctuation dropped except where it marks a list. */
export function wordSeq(tokens: Token[]): WordSeq {
  const kept = tokens.filter((t) => t.kind !== "punct" || t.norm === "," || t.norm === "%");
  const starts: number[] = [];
  let text = "";
  for (const t of kept) {
    if (text) text += " ";
    starts.push(text.length);
    text += t.norm;
  }
  return { text, starts, tokens: kept };
}

/** Global token range [from, to) a group of a match covers, or null. */
function rangeOf(seq: WordSeq, at: [number, number] | undefined): [number, number] | null {
  if (!at || at[0] === at[1]) return null;
  let first = -1;
  let last = -1;
  for (let k = 0; k < seq.tokens.length; k++) {
    const s = seq.starts[k];
    const e = s + seq.tokens[k].norm.length;
    if (first < 0 && e > at[0]) first = k;
    if (s < at[1]) last = k;
  }
  if (first < 0 || last < first) return null;
  return [seq.tokens[first].i, seq.tokens[last].i + 1];
}

export interface PatternMatch {
  groups: Record<string, [number, number]>;
  /** The matched words of each group, normalised. */
  words: Record<string, string>;
}

const INDEXED = new WeakMap<RegExp, RegExp | null>();

/** The pattern with match indices (the `d` flag), or null where the browser has none. */
function indexed(re: RegExp): RegExp | null {
  if (re.flags.includes("d")) return re;
  if (!INDEXED.has(re)) {
    let out: RegExp | null = null;
    try {
      out = new RegExp(re.source, `${re.flags}d`);
    } catch {
      out = null;
    }
    INDEXED.set(re, out);
  }
  return INDEXED.get(re) ?? null;
}

type Indices = Record<string, [number, number] | undefined>;

/**
 * Where each group's words are, when the browser can't say: each value
 * found as whole words, after the group before it. Patterns name their
 * groups left to right, so this finds the same words.
 */
function locate(text: string, values: [string, string | undefined][]): Indices {
  const out: Indices = {};
  let from = 0;
  for (const [name, value] of values) {
    if (value === undefined || !value) continue;
    let at = -1;
    for (let k = text.indexOf(value, from); k >= 0; k = text.indexOf(value, k + 1)) {
      const before = k === 0 || text[k - 1] === " ";
      const after = k + value.length === text.length || text[k + value.length] === " ";
      if (before && after) {
        at = k;
        break;
      }
    }
    if (at < 0) continue;
    out[name] = [at, at + value.length];
    from = at + value.length;
  }
  return out;
}

/** Matches `re` (written over normalised words) and returns its named groups as token ranges. */
export function matchWords(tokens: Token[], re: RegExp): PatternMatch | null {
  const seq = wordSeq(tokens);
  const withIndices = indexed(re);
  const m = (withIndices ?? re).exec(seq.text);
  if (!m) return null;
  const groups: Record<string, [number, number]> = {};
  const words: Record<string, string> = {};
  const values = Object.entries(m.groups ?? {});
  const indices: Indices = (m as RegExpExecArray & { indices?: { groups?: Indices } }).indices?.groups ?? locate(seq.text, values);
  for (const [name, value] of values) {
    if (value === undefined) continue;
    words[name] = value;
    const r = rangeOf(seq, indices[name]);
    if (r) groups[name] = r;
  }
  return { groups, words };
}

/** The first of several patterns that matches. */
export function firstMatch(tokens: Token[], patterns: RegExp[]): PatternMatch | null {
  for (const re of patterns) {
    const m = matchWords(tokens, re);
    if (m) return m;
  }
  return null;
}

/** The original text a token range covers. */
export function textOf(tokens: Token[], range: [number, number] | undefined, original: string): string {
  if (!range) return "";
  const inRange = tokens.filter((t) => t.i >= range[0] && t.i < range[1]);
  if (!inRange.length) return "";
  return original.slice(inRange[0].start, inRange[inRange.length - 1].end);
}
