import { buildContext, type ContextRefusal, type EchoContext, type EchoSnapshot, type OnDemand } from "../context";
import type { PersonalAlias } from "../personalization";
import type { AnchorKind, Clause, EchoRequest, NormalizedInput } from "../types";

/* ════════════════════════════════════════════════════════════════
   THE CONTEXT AGENT
   Builds the account context for one request from the snapshot the
   host passes in, and refuses a snapshot from any account but the
   request's own. It runs twice at most: first with only what naming
   records needs (subjects, topics, books, goals, habits, plans,
   revisions, the journal), to give the Language Agent the account's
   names; then with what the clauses turned out to be about, and no
   more: the Life Dashboard only when the request may read health data
   and a clause is about a reading or a night; mocks, mistakes, current
   affairs, reviews and the knowledge graph only when a clause is about
   them. The diary is never loaded.
   ════════════════════════════════════════════════════════════════ */

const HEALTH_ANCHORS: AnchorKind[] = ["run", "walk", "water", "exercise", "meditation", "screen", "weight", "deepWork", "sleep", "wake"];

/** Whether any clause is about a Life Dashboard reading or a night. */
export function needsHealth(input: NormalizedInput | null): boolean {
  return Boolean(input?.clauses.some((c) => c.anchors.some((a) => HEALTH_ANCHORS.includes(a.kind)) || c.capture?.kind === "life.note"));
}

function clauseNeeds(c: Clause): OnDemand[] {
  const out: OnDemand[] = [];
  const kinds = new Set(c.anchors.map((a) => a.kind));
  const words = new Set(c.tokens.map((t) => t.norm));
  const cap = c.capture?.kind ?? "";
  const any = (...w: string[]) => w.some((x) => words.has(x));
  if (kinds.has("mock") || any("mock", "mocks")) out.push("mocks");
  if (kinds.has("mistake") || cap === "create.mistake" || cap.startsWith("mistake.") || any("mistake", "mistakes")) out.push("mistakes");
  // A note named by its title: "bookmark my India-France note", "link the Repo Rate story to today's journal".
  const namedNote = any("note", "story", "item", "article") && any("bookmark", "bookmarked", "star", "tag", "label", "journal", "link", "attach");
  if (kinds.has("currentAffairs") || cap === "create.currentAffair" || cap.startsWith("currentAffair.") || (words.has("current") && words.has("affairs")) || namedNote) out.push("currentAffairs");
  if (cap === "review.answer") out.push("reviews");
  if (kinds.has("link") || any("prerequisite", "relationship", "connect", "relate", "leads", "contrast")) out.push("topicLinks");
  return out;
}

/** The on-demand collections the request's clauses are about. */
export function needsOf(input: NormalizedInput | null): Set<OnDemand> {
  return new Set((input?.clauses ?? []).flatMap(clauseNeeds));
}

export function contextFor(request: EchoRequest, snapshot: EchoSnapshot, personal: PersonalAlias[], input: NormalizedInput | null): EchoContext | ContextRefusal {
  return buildContext(request, snapshot, { needsHealth: needsHealth(input), personal, needs: needsOf(input) });
}
