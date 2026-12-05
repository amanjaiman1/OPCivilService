import type { EchoContext } from "../context";
import type { ComparisonBudget } from "../entities/match";
import { conjunctsOf, partClause } from "../language/coordination";
import { markersOf } from "../language/segment";
import { classifyClause } from "../agents/intent-agent";
import { resolveClauseEntities } from "../agents/entity-agent";
import type { AnchorKind, Clause, NormalizedInput } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — one verb, several kinds of record
   Before the agents read clauses one at a time, two cases are turned
   into one clause per record:

   - Coordinated objects: "Completed Federalism and my weekly Polity
     objective" holds a topic and a planned item. Split only when the
     parts classify as different kinds of record and every part names a
     record the account has; "Completed Fundamental Rights and DPSP"
     (two topics) stays one clause, which already proposes both.
   - A list carried over a comma: "Completed Fundamental Rights, DPSP and
     Parliament" puts "DPSP and Parliament" in a clause with no verb. It
     takes the verb before it when it has no amount and names records.

   Each part keeps its own span, so every proposal still points at the
   words it came from.
   ════════════════════════════════════════════════════════════════ */

/** Verbs that take a list of discrete records. */
const LIST_VERBS: AnchorKind[] = ["complete", "revision"];

function dateOf(clause: Clause, ctx: EchoContext) {
  return clause.effectiveDate?.kind === "date" ? clause.effectiveDate.date : clause.effectiveDate ? null : ctx.today;
}

function namesRecords(clause: Clause, ctx: EchoContext, budget: ComparisonBudget): { kind: string } | null {
  const intent = classifyClause(clause, ctx);
  if (intent.kind === "none" || intent.kind === "unsupported") return null;
  // The subject said beside a topic that isn't in it yet (PROJECT NEXUS) only goes with that topic: it names no record of its own here.
  const entities = resolveClauseEntities({ clause, intent, ctx, date: dateOf(clause, ctx), earlier: {}, budget }).filter((e) => !(intent.kind === "topic.complete" && e.role === "subject"));
  if (!entities.length || entities.every((e) => e.status === "unknown")) return null;
  return { kind: intent.kind };
}

function splitCoordinated(clause: Clause, original: string, ctx: EchoContext, budget: ComparisonBudget): Clause[] {
  if (!clause.anchors.some((a) => a.kind === "complete") || clause.security.length || clause.question || clause.negated) return [clause];
  const parts = conjunctsOf(clause, ctx.protectedNames);
  if (parts.length < 2) return [clause];
  const subs = parts.map((p) => partClause(clause, p, original, markersOf));
  const kinds = new Set<string>();
  for (const sub of subs) {
    const read = namesRecords(sub, ctx, budget);
    if (!read) return [clause];
    kinds.add(read.kind);
  }
  return kinds.size > 1 ? subs : [clause];
}

function inheritListVerb(clause: Clause, previous: Clause | undefined, ctx: EchoContext, budget: ComparisonBudget): Clause {
  const verb = previous?.anchor;
  if (!verb || !LIST_VERBS.includes(verb.kind) || clause.anchors.length || clause.quantities.length || clause.security.length || clause.question || clause.negated) return clause;
  const withVerb: Clause = { ...clause, anchor: { ...verb, inherited: true }, anchors: [{ ...verb, inherited: true }] };
  return namesRecords(withVerb, ctx, budget) ? withVerb : clause;
}

/** The clauses the agents read, renumbered. */
export function expandClauses(input: NormalizedInput, ctx: EchoContext, budget: ComparisonBudget): Clause[] {
  const out: Clause[] = [];
  let previous: Clause | undefined;
  for (const clause of input.clauses) {
    const carried = inheritListVerb(clause, previous, ctx, budget);
    out.push(...splitCoordinated(carried, input.original, ctx, budget));
    previous = carried;
  }
  return out.map((c, index) => ({ ...c, index }));
}
