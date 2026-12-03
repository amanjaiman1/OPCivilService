import type { EchoContext, IndexedEntity } from "../context";
import { allGoalEntities } from "../context";
import type { ComparisonBudget } from "../entities/match";
import { findMentions, matchAmong, rank, skipSet, statusOf, unmatchedNames, SCORE_WEIGHTS, type MentionMatch } from "../entities/resolve";
import { nameTokens } from "../language/tokens";
import type { Clause, ClauseIntent, EntityCandidate, EntityKind, EntityResolution, EntityRole, Span } from "../types";
import { subClause, textIn, tokensIn } from "./kit";

/* ════════════════════════════════════════════════════════════════
   THE ENTITY AGENT, PHASE 03 — the record a command names
   A command's parts are token ranges ("mark <x> as learning"), so the
   record is looked for in those words only, among the kinds the
   command is about. The whole phrase must be accounted for: "Judicial
   Review" is not the topic "Judiciary" because "review" is left over,
   and a phrase with words that name nothing comes back unknown, for
   the person to say again, never matched to the nearest record.
   ════════════════════════════════════════════════════════════════ */

export interface Phase03EntityInput {
  clause: Clause;
  intent: ClauseIntent;
  ctx: EchoContext;
  original: string;
  budget: ComparisonBudget;
  /** Topics named earlier in the request, in order ("these two topics"). */
  earlierTopics: EntityCandidate[];
}

function missing(role: EntityRole, span: Span, mention = "", candidates: EntityCandidate[] = []): EntityResolution {
  return { role, mention, span, status: "unknown", selected: null, candidates };
}

/** The record a slot names, among `kinds`. Unknown unless the slot's words are all explained by one record. */
export function inSlot(input: Phase03EntityInput, slot: [number, number] | undefined, kinds: EntityKind[], role: EntityRole, filter?: (e: IndexedEntity) => boolean): EntityResolution {
  const { clause, ctx, original } = input;
  const at: Span = [clause.span[0], clause.span[0]];
  if (!slot) return missing(role, at);
  const sub = subClause(clause, slot, original);
  const text = textIn(clause, slot, original);
  // First, the slot as one name: a record whose name holds every word said ("a brief history of
  // modern india" is the Spectrum book, though "modern india" alone would be Modern History).
  const words = sub.tokens.filter((t) => t.kind === "word" || t.kind === "number").map((t) => t.norm);
  const whole = rank(kinds.flatMap((k) => matchAmong(words, k, filter ? ctx.entities(k).filter(filter) : ctx.entities(k), ctx)));
  if (whole.length) {
    const status = statusOf(whole);
    return { role, mention: text, span: sub.span, status, selected: status === "resolved" ? whole[0] : null, candidates: whole };
  }
  const mentions = findMentions(sub, ctx, { kinds, skip: skipSet(sub), budget: input.budget, filter });
  if (!mentions.length) return missing(role, sub.span, text);
  // The best mention: the one with the best evidence, then the longest.
  const best = mentions.reduce((a, b) => (b.candidates.length && (!a.candidates.length || better(b, a)) ? b : a));
  const leftover = unmatchedNames(sub, skipSet(sub), [best]);
  if (leftover) return missing(role, sub.span, text, best.candidates);
  return { role, mention: best.text, span: best.span, status: best.status, selected: best.status === "resolved" ? best.candidates[0] : null, candidates: best.candidates };
}

function better(a: MentionMatch, b: MentionMatch): boolean {
  const ta = a.candidates[0];
  const tb = b.candidates[0];
  if (!tb) return true;
  if (!ta) return false;
  return ta.score > tb.score || (ta.score === tb.score && a.tokens[1] - a.tokens[0] > b.tokens[1] - b.tokens[0]);
}

/** Every goal, by name, for changing its status, target or deadline. */
function anyGoal(input: Phase03EntityInput, slot: [number, number] | undefined): EntityResolution {
  const { clause, ctx, original } = input;
  const at: Span = [clause.span[0], clause.span[0]];
  if (!slot) return missing("goal", at);
  const words = nameTokens(textIn(clause, slot, original)).filter((w) => !["goal", "goals", "my", "the", "existing"].includes(w));
  if (!words.length) return missing("goal", at);
  const candidates = matchAmong(words, "goal", allGoalEntities(ctx.records.goals), ctx);
  const text = textIn(clause, slot, original);
  if (!candidates.length) return missing("goal", at, text);
  const status = statusOf(candidates);
  return { role: "goal", mention: text, span: [tokensIn(clause, slot)[0]?.start ?? at[0], tokensIn(clause, slot).at(-1)?.end ?? at[0]], status, selected: status === "resolved" ? candidates[0] : null, candidates };
}

/** A planned item, by its title or the subject it is for ("the Economy activity"), in any plan that isn't archived. */
function planItem(input: Phase03EntityInput, slot: [number, number] | undefined): EntityResolution {
  const { clause, ctx, original } = input;
  const byTitle = inSlot(input, slot, ["plan_item"], "plan_item");
  if (byTitle.status !== "unknown") return byTitle;
  if (!slot) return byTitle;
  // By subject: the items for the subject named, excluding the generic noun.
  const subject = inSlot({ ...input }, trimNoun(clause, slot), ["subject"], "subject");
  if (subject.status !== "resolved" || !subject.selected) return byTitle;
  const wanted = itemKindOf(clause, slot);
  const items = ctx.records.plans
    .filter((p) => !p.archivedAt)
    .flatMap((p) => (p.items ?? []).filter((i) => i.subjectId === subject.selected!.id && (!wanted || i.kind === wanted) && i.status !== "completed").map((i) => ({ p, i })));
  const candidates = rank(items.map(({ p, i }): EntityCandidate => ({ kind: "plan_item", id: i.id, label: i.title, parentId: p.id, tier: "token", score: SCORE_WEIGHTS.tokenBase + SCORE_WEIGHTS.tokenSpan, evidence: [`item_subject:${subject.selected!.id}`] })));
  if (!candidates.length) return { ...byTitle, mention: textIn(clause, slot, original) };
  const status = statusOf(candidates);
  return { role: "plan_item", mention: textIn(clause, slot, original), span: subject.span, status, selected: status === "resolved" ? candidates[0] : null, candidates };
}

const ITEM_NOUNS = new Set(["activity", "objective", "milestone", "task", "target"]);
const LINK_NOUNS = new Set(["mock", "test", "book", "note", "item", "story", "article", "news"]);

/** A slot without the trailing nouns that say what kind of record it is. */
function trimNouns(clause: Clause, slot: [number, number], nouns: ReadonlySet<string>): [number, number] {
  let end = slot[1];
  while (end - 1 > slot[0] && nouns.has(clause.tokens.find((t) => t.i === end - 1)?.norm ?? "")) end--;
  return [slot[0], end];
}

function itemKindOf(clause: Clause, slot: [number, number]): "activity" | "objective" | "milestone" | null {
  for (const t of tokensIn(clause, [slot[0], slot[1] + 1])) {
    if (t.norm === "objective") return "objective";
    if (t.norm === "milestone") return "milestone";
    if (t.norm === "activity" || t.norm === "task") return "activity";
  }
  return null;
}

/** The slot without a trailing "activity", "objective"… */
function trimNoun(clause: Clause, slot: [number, number]): [number, number] {
  const ts = tokensIn(clause, slot);
  let end = slot[1];
  while (ts.length && end > slot[0] && ITEM_NOUNS.has(clause.tokens.find((t) => t.i === end - 1)?.norm ?? "")) end--;
  return [slot[0], end];
}

export function resolvePhase03(input: Phase03EntityInput): EntityResolution[] {
  const s = input.intent.slots ?? {};
  switch (input.intent.kind) {
    case "topic.progress":
    case "revision.add": {
      // "… and mark it as revised": the topic named last, earlier in the request.
      const said = s.x ? tokensIn(input.clause, s.x).map((t) => t.norm).join(" ") : "";
      if (/^(?:it|this|that|this topic|that topic|the same|use|ise|isko|usko)$/.test(said)) {
        const last = input.earlierTopics[input.earlierTopics.length - 1];
        const at: Span = [input.clause.span[0], input.clause.span[0]];
        if (!last) return [missing("topic", at, said)];
        const c: EntityCandidate = { ...last, tier: "context", evidence: ["context:named_earlier"] };
        return [{ role: "topic", mention: said, span: at, status: "resolved", selected: c, candidates: [c] }];
      }
      return [inSlot(input, s.x, ["topic"], "topic")];
    }
    case "revision.schedule": {
      const queued = inSlot(input, s.x, ["revision_item"], "revision_item");
      if (queued.status !== "unknown") return [queued];
      return [inSlot(input, s.x, ["topic"], "topic")];
    }
    case "planItem.update":
      return [planItem(input, s.x)];
    case "goal.update":
      if (!s.x) return input.clause.capture?.kind === "goal.note" ? [goalOfNote(input)] : [missing("goal", [input.clause.span[0], input.clause.span[0]])];
      return [anyGoal(input, s.x)];
    case "goal.link":
      return [inSlot(input, s.x, ["goal"], "goal")];
    case "habit.update":
    case "habit.correct":
      return [inSlot(input, s.x, ["habit"], "habit")];
    case "mistake.update":
      return [inSlot(input, s.x, ["mistake"], "mistake")];
    case "ca.update":
      return [inSlot(input, s.x, ["current_affair"], "current_affair")];
    case "book.update":
      return [inSlot(input, s.x, ["book"], "book")];
    case "journal.link": {
      // "my Vision IAS Prelims Test 12 mock": the noun says the kind, the words before it the record.
      const slot = s.x ? trimNouns(input.clause, s.x, LINK_NOUNS) : s.x;
      const r = inSlot(input, slot, ["mock", "book", "current_affair"], "mock");
      const role: EntityRole = r.selected?.kind === "book" ? "book" : r.selected?.kind === "current_affair" ? "current_affair" : "mock";
      return [{ ...r, role }];
    }
    case "graph.link": {
      if (!s.x || !s.b) {
        // "these two topics": the last two topics named before, in this request.
        const two = input.earlierTopics.slice(-2);
        const at: Span = [input.clause.span[0], input.clause.span[0]];
        if (two.length < 2) return [missing("source_topic", at, "these two topics"), missing("target_topic", at)];
        const ctxRes = (role: EntityRole, c: EntityCandidate): EntityResolution => ({ role, mention: "", span: at, status: "resolved", selected: { ...c, tier: "context", evidence: ["context:named_earlier"] }, candidates: [c] });
        return [ctxRes("source_topic", two[0]), ctxRes("target_topic", two[1])];
      }
      return [inSlot(input, s.x, ["topic"], "source_topic"), inSlot(input, s.b, ["topic"], "target_topic")];
    }
    case "alias.set": {
      const kinds: EntityKind[] = ["book", "subject", "topic", "habit", "goal"];
      const r = inSlot(input, s.b, kinds, "book");
      const kind = r.selected?.kind ?? r.candidates[0]?.kind ?? "book";
      return [{ ...r, role: (kind === "plan_item" || kind === "revision_item" || kind === "milestone" || kind === "mock" || kind === "mistake" || kind === "current_affair" ? "book" : kind) as EntityRole }];
    }
    default:
      return [];
  }
}

/** "Add a note to my Economy goal: …": the goal is named in the cue, between "to my" and "goal". */
function goalOfNote(input: Phase03EntityInput): EntityResolution {
  const cap = input.clause.capture!;
  const cue = input.clause.tokens.filter((t) => t.i >= cap.cue[0] && t.i < cap.cue[1]);
  const end = cue.findIndex((t) => t.norm === "goal");
  let start = end;
  while (start > 0 && !["to", "on", "for", "my", "the"].includes(cue[start - 1].norm)) start--;
  if (end <= start) return missing("goal", [input.clause.span[0], input.clause.span[0]]);
  return anyGoal(input, [cue[start].i, cue[end].i]);
}
