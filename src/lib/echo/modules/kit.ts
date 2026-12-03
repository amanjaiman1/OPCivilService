import type { ISODate } from "@/lib/types";
import { isISODate } from "@/lib/roadmap";
import type { EchoContext } from "../context";
import { readDates, type DateHit } from "../language/dates";
import { readQuantities } from "../language/quantities";
import { hashText, stableId } from "../hash";
import type { Clause, EchoReference, EchoRequest, MappedChange, Quantity, RecordField, Span, Tense, Token, Value } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — what the Phase 03 modules share
   Deterministic ids for the records Echo creates (the same request
   always makes the same id, so a retry finds what an earlier run
   wrote), the person's words kept as said, and small readers for the
   parts of a command: its words, amounts and dates.
   ════════════════════════════════════════════════════════════════ */

/**
 * The id of a record a proposal creates: a hash of the account, the
 * request and the change, so the same approved change can only ever
 * make one record, however often it runs.
 */
export function echoRecordId(prefix: string, request: EchoRequest, change: Pick<MappedChange, "key" | "fieldId">): string {
  return stableId(`${prefix}_echo`, { accountId: request.scope.accountId, requestId: request.requestId, key: change.key, field: change.fieldId });
}

/** The person's words as they will be kept: spaces tidied, a closing full stop dropped, nothing else changed. */
export function asSaid(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[\s.;,]+$/u, "").trim();
}

/** "defence cooperation, maritime security and trade" → three items, as said. */
export function listOf(text: string): string[] {
  return asSaid(text)
    .split(/\s*(?:,|;|\band\b|\baur\b)\s*/i)
    .map((t) => asSaid(t))
    .filter(Boolean);
}

export const field = (fieldId: string, label: string, value: string, origin: RecordField["origin"] = "said"): RecordField => ({ fieldId, label, value, origin });

export function recordValue(label: string, fields: (RecordField | null | false | undefined)[]): Value {
  return { kind: "record", label, fields: fields.filter((f): f is RecordField => Boolean(f)) };
}

/** Text a person said, shown in the confirmation (never used for the diary). */
export function shownText(text: string): Value {
  return { kind: "text", length: text.length, digest: hashText(text), text };
}

/** The tokens of a clause in [from, to). */
export function tokensIn(clause: Clause, range: [number, number] | null | undefined): Token[] {
  if (!range) return [];
  return clause.tokens.filter((t) => t.i >= range[0] && t.i < range[1]);
}

/** The original text of a token range. */
export function textIn(clause: Clause, range: [number, number] | null | undefined, original: string): string {
  const ts = tokensIn(clause, range);
  return ts.length ? original.slice(ts[0].start, ts[ts.length - 1].end) : "";
}

/** A clause cut down to a range of its tokens, for reading names and amounts inside it. */
export function subClause(clause: Clause, range: [number, number], original: string): Clause {
  const tokens = tokensIn(clause, range);
  const span: Span = tokens.length ? [tokens[0].start, tokens[tokens.length - 1].end] : [clause.span[0], clause.span[0]];
  return {
    ...clause,
    text: original.slice(span[0], span[1]),
    span,
    tokens,
    anchor: null,
    anchors: [],
    quantities: quantitiesIn(clause, range),
    dates: [],
    capture: undefined,
  };
}

/**
 * Amounts in a range of a clause's tokens (a capture's body is never read
 * by the segmenter). The readers index tokens by position, so the clause's
 * tokens are read as a list starting at its first token and the ranges
 * come back in the clause's own (global) numbering.
 */
export function quantitiesIn(clause: Clause, range: [number, number] | null | undefined): Quantity[] {
  if (!range || !clause.tokens.length) return [];
  const base = clause.tokens[0].i;
  const from = Math.max(0, range[0] - base);
  const to = Math.min(clause.tokens.length, range[1] - base);
  if (to <= from) return [];
  return readQuantities(clause.tokens, from, to).map((q) => ({ ...q, tokens: [q.tokens[0] + base, q.tokens[1] + base] as [number, number] }));
}

/**
 * Dates in a range, read as the command means them: a deadline, a target
 * date or a revision "for Friday" is the next one ("future"); a day
 * something happened is the last one ("past").
 */
export function datesIn(clause: Clause, range: [number, number] | null | undefined, reference: EchoReference, tense: Tense): DateHit[] {
  if (!range || !clause.tokens.length) return [];
  const base = clause.tokens[0].i;
  const from = Math.max(0, range[0] - base);
  const to = Math.min(clause.tokens.length, range[1] - base);
  if (to <= from) return [];
  return readDates(clause.tokens, from, to, reference, tense).map((h) => ({ ...h, tokens: [h.tokens[0] + base, h.tokens[1] + base] as [number, number] }));
}

/** The one date a range says, or why it doesn't give one. */
export function oneDate(hits: DateHit[]): { date: ISODate } | { problem: "unresolved_date" | "ambiguous_date" | "multiple_dates_in_clause" } | null {
  if (!hits.length) return null;
  const days = new Set(hits.map((h) => (h.resolution.kind === "date" ? h.resolution.date : h.resolution.text)));
  if (days.size > 1) return { problem: "multiple_dates_in_clause" };
  const r = hits[0].resolution;
  if (r.kind === "date") return isISODate(r.date) ? { date: r.date } : { problem: "unresolved_date" };
  return { problem: r.kind === "ambiguous" ? "ambiguous_date" : "unresolved_date" };
}

/** A whole number said in a range: digits or words. */
export function numberIn(clause: Clause, range: [number, number] | null | undefined): number | null {
  const qs = quantitiesIn(clause, range);
  const n = qs.find((q) => q.kind === "count" || q.kind === "pages" || q.kind === "duration" || q.kind === "distance" || q.kind === "volume" || q.kind === "weight");
  return n ? n.value : null;
}

/** Whether a reading comes from the person's own words (a deadline said) or the app's defaults. */
export const today = (ctx: EchoContext): ISODate => ctx.today;

/** Lower-case words of a token run, for comparing names. */
export function wordsOf(tokens: Token[]): string[] {
  return tokens.filter((t) => t.kind === "word" || t.kind === "number").map((t) => t.norm);
}

/** Problems with a value that came back from outside, as short codes. */
export class Checks {
  readonly problems: string[] = [];
  ok(cond: unknown, code: string): this {
    if (!cond) this.problems.push(code);
    return this;
  }
}

export const isText = (v: unknown, max: number, min = 1): v is string => typeof v === "string" && v.trim().length >= min && v.length <= max;
export const isOptText = (v: unknown, max: number): boolean => v === undefined || (typeof v === "string" && v.length <= max);
export const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
export const isNum = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
export const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_:.\-|]{1,120}$/.test(v);
export const isDay = (v: unknown): v is ISODate => isISODate(v);
export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
