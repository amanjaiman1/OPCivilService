import type { Clause, ClauseAnchor, Token } from "../types";
import { longestPhraseAt } from "./tokens";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — coordinated objects
   One verb can complete several different kinds of record: "Completed
   Federalism and my weekly Polity objective" finishes a syllabus topic
   and ticks a weekly objective. Clauses start at verbs (segment.ts), so
   both objects land in one clause. This module finds the clause's
   top-level conjuncts (split at "and", "aur", "&", commas, never inside
   a record's own name such as "Polity and Governance" or inside an
   amount) and builds a clause for each that carries the shared verb.
   Whether to use them is the orchestrator's call: only when the parts
   name different kinds of record, each one found in the account.
   ════════════════════════════════════════════════════════════════ */

const COORDINATORS = new Set(["and", "aur", ",", "plus", "tatha", "evam", "va"]);
const MULTI_COORDINATORS: string[][] = [["as", "well", "as"], ["along", "with"], ["and", "also"], ["aur", "bhi"], ["and", "my"]];

/** A part of a clause, as global token indexes [from, to). */
export interface Conjunct {
  from: number;
  to: number;
}

function namesMask(tokens: Token[], names: string[][]): boolean[] {
  const mask = new Array<boolean>(tokens.length).fill(false);
  const multi = names.filter((n) => n.length >= 2);
  for (let i = 0; i < tokens.length; i++) {
    const len = longestPhraseAt(tokens, i, multi);
    for (let k = 0; k < len; k++) mask[i + k] = true;
  }
  return mask;
}

/** The clause's top-level parts, or one part when it has no coordinator. */
export function conjunctsOf(clause: Clause, protectedNames: string[][]): Conjunct[] {
  const tokens = clause.tokens;
  if (!tokens.length) return [];
  const named = namesMask(tokens, protectedNames);
  const inAmount = new Array<boolean>(tokens.length).fill(false);
  const first = tokens[0].i;
  for (const q of clause.quantities) for (let k = q.tokens[0]; k < q.tokens[1]; k++) if (k - first >= 0 && k - first < tokens.length) inAmount[k - first] = true;
  const parts: Conjunct[] = [];
  let start = 0;
  for (let k = 0; k < tokens.length; k++) {
    if (named[k] || inAmount[k]) continue;
    // "and my" keeps "my" with the second part; the others are dropped.
    const multi = longestPhraseAt(tokens, k, MULTI_COORDINATORS);
    const len = multi ? (tokens[k + multi - 1].norm === "my" ? multi - 1 : multi) : COORDINATORS.has(tokens[k].norm) ? 1 : 0;
    if (!len) continue;
    if (k > start) parts.push({ from: tokens[start].i, to: tokens[k - 1].i + 1 });
    start = k + len;
    k = start - 1;
  }
  if (start < tokens.length) parts.push({ from: tokens[start].i, to: tokens[tokens.length - 1].i + 1 });
  return parts.filter((p) => p.to > p.from);
}

/**
 * A clause for one part, with the parent's date, tense and security
 * flags, and its verb: the parent's anchors that fall inside the part,
 * plus the shared verb (marked `inherited`) when the part doesn't hold it.
 */
export function partClause(parent: Clause, part: Conjunct, original: string, markers: (tokens: Token[]) => string[]): Clause {
  const tokens = parent.tokens.filter((t) => t.i >= part.from && t.i < part.to);
  const span: [number, number] = [tokens[0].start, tokens[tokens.length - 1].end];
  const inside = (a: ClauseAnchor) => a.token >= part.from && a.token < part.to;
  const own = parent.anchors.filter(inside);
  const verb = parent.anchor;
  const anchors: ClauseAnchor[] = verb && !own.some((a) => a.token === verb.token) ? [{ ...verb, inherited: true }, ...own] : own;
  const dateMarkers = parent.markers.filter((m) => m.startsWith("week:") || m === "last_night" || m === "multiple_dates");
  return {
    ...parent,
    text: original.slice(span[0], span[1]),
    span,
    tokens,
    anchor: anchors.find((a) => a.kind === verb?.kind) ?? anchors[0] ?? null,
    anchors,
    quantities: parent.quantities.filter((q) => q.tokens[0] >= part.from && q.tokens[1] <= part.to),
    dates: parent.dates.filter((d) => d.span[0] >= span[0] && d.span[1] <= span[1]),
    markers: [...new Set([...markers(tokens), ...dateMarkers])],
  };
}
