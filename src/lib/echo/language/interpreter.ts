import { ECHO_LIMITS } from "../config";
import { isISODate } from "@/lib/roadmap";
import type { AnchorKind, Clause, EchoReference, NormalizedInput, QuantityKind } from "../types";
import { ANCHORS } from "./lexicon";
import { segment } from "./segment";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the language interpreter contract
   Phase 01's interpreter is deterministic rules (segment.ts). A later
   phase may put an on-device model behind the same contract. Whatever
   produces the interpretation, its output is untrusted: it is checked
   here, field by field, against the text it claims to describe before
   any agent reads it. An interpreter can only describe the words; it
   can't name an account, a record id or an action, because the
   NormalizedInput shape has no place for them.
   ════════════════════════════════════════════════════════════════ */

export interface InterpretInput {
  text: string;
  reference: EchoReference;
  /** The account's multi-word record names, normalised. */
  protectedNames: string[][];
  /** Names that are records by themselves (habits). */
  anchorNames?: { kind: AnchorKind; phrase: string[] }[];
  maxClauses: number;
}

export interface LanguageInterpreter {
  readonly id: string;
  readonly kind: "deterministic" | "local-model";
  interpret(input: InterpretInput, signal?: AbortSignal): Promise<NormalizedInput>;
}

export const deterministicInterpreter: LanguageInterpreter = {
  id: "echo.rules/1",
  kind: "deterministic",
  async interpret(input) {
    return segment(input.text, { reference: input.reference, protectedNames: input.protectedNames, anchorNames: input.anchorNames, maxClauses: input.maxClauses });
  },
};

const ANCHOR_KINDS = new Set<AnchorKind>([...ANCHORS.map((a) => a.kind), "capture"]);
const QUANTITY_KINDS = new Set<QuantityKind>(["duration", "distance", "volume", "pages", "page", "count", "rating", "weight", "clock"]);
const UNITS = new Set(["minute", "km", "liter", "page", "kg", "rating", "clock", "count"]);

const isSpan = (s: unknown, max: number): s is [number, number] =>
  Array.isArray(s) && s.length === 2 && Number.isInteger(s[0]) && Number.isInteger(s[1]) && s[0] >= 0 && s[0] <= s[1] && s[1] <= max;

/**
 * Checks an interpretation against the text it describes. Returns the
 * problems found; an empty list means every clause, amount and date is
 * well formed and points at real text.
 */
export function validateInterpretation(out: unknown, text: string): string[] {
  const problems: string[] = [];
  const o = out as Partial<NormalizedInput> | null;
  if (!o || typeof o !== "object") return ["not_an_object"];
  if (o.original !== text) problems.push("original_differs");
  if (!Array.isArray(o.clauses)) return [...problems, "clauses_missing"];
  if (o.clauses.length > ECHO_LIMITS.maxClauses + 1) problems.push("too_many_clauses");
  o.clauses.forEach((c: Clause, i) => {
    const at = `clause_${i}`;
    if (!c || typeof c !== "object") return problems.push(`${at}:not_an_object`);
    if (c.index !== i) problems.push(`${at}:index`);
    if (!isSpan(c.span, text.length)) return problems.push(`${at}:span`);
    if (text.slice(c.span[0], c.span[1]) !== c.text) problems.push(`${at}:text_not_in_input`);
    if (c.anchor && !ANCHOR_KINDS.has(c.anchor.kind)) problems.push(`${at}:anchor_kind`);
    for (const a of c.anchors ?? []) if (!ANCHOR_KINDS.has(a.kind)) problems.push(`${at}:anchor_kind`);
    for (const q of c.quantities ?? []) {
      if (!QUANTITY_KINDS.has(q.kind) || !UNITS.has(q.unit)) problems.push(`${at}:quantity_kind`);
      if (typeof q.value !== "number" || !Number.isFinite(q.value) || q.value < 0 || q.value > 1e6) problems.push(`${at}:quantity_value`);
      if (!isSpan(q.span, text.length) || q.span[0] < c.span[0] || q.span[1] > c.span[1]) problems.push(`${at}:quantity_span`);
    }
    for (const d of c.dates ?? []) {
      if (!isSpan(d.span, text.length)) problems.push(`${at}:date_span`);
      if (d.kind === "date" && !isISODate(d.date)) problems.push(`${at}:date_value`);
      if (d.kind === "ambiguous" && !d.candidates.every((x) => isISODate(x))) problems.push(`${at}:date_value`);
    }
    if (c.effectiveDate && c.effectiveDate.kind === "date" && !isISODate(c.effectiveDate.date)) problems.push(`${at}:effective_date`);
    // A capture's words must be the words said, inside the clause.
    if (c.capture) {
      const cap = c.capture;
      if (!isSpan(cap.span, text.length) || cap.span[0] < c.span[0] || cap.span[1] > c.span[1]) problems.push(`${at}:capture_span`);
      else if (cap.text && !text.slice(cap.span[0], cap.span[1]).includes(cap.text)) problems.push(`${at}:capture_text_not_in_input`);
    }
    if (!["past", "present", "future", "unknown"].includes(c.tense)) problems.push(`${at}:tense`);
    if (!Array.isArray(c.tokens) || !Array.isArray(c.markers) || !Array.isArray(c.security)) problems.push(`${at}:shape`);
  });
  return problems;
}
