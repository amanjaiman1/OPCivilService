import type { LifeNumberKey } from "@/lib/life-entry";
import type { EchoContext } from "../context";
import { ComparisonBudget } from "../entities/match";
import { findMentions, skipSet, TIER_RANK } from "../entities/resolve";
import { readPageNumber } from "../language/quantities";
import { PLAN_ITEM_WORDS, RATING_WORDS, COMMAND_VERBS } from "../language/lexicon";
import { INTENTION_LEADS, REQUEST_STARTS } from "../language/capture";
import { classifyNegatedHabit, classifyPhase03 } from "./intent-phase03";
import type { AnchorKind, Clause, ClauseIntent, EntityKind, IntentCategory, IntentKind, IntentMode, MatchTier, ModuleId, ReasonCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   THE INTENT AGENT
   Decides what each clause asks for: which kind of record, and how
   its amount relates to what is already there.

     "Add two hours of Polity."            study.log, add
     "Set Polity study time to two hours." study.log, set
     "Change my History entry to Polity."  study.correct
     "I studied another two hours."        study.log, add
     "I studied two hours in total."       study.log, set
     "I studied Polity for two hours."     study.log, unspecified:
                                           reconciliation decides, or asks

   Refusals come first: a clause that names another account, carries
   an instruction to software, or asks to delete or bulk-change records
   refuses the whole request (the orchestrator fails closed on these);
   a question or a denial is simply not a record. Diary writing is the
   one exception, checked before all of them: it is the person's own
   words, stored as text and never read as a request.
   ════════════════════════════════════════════════════════════════ */

const LIFE_KEYS: Partial<Record<AnchorKind, LifeNumberKey>> = {
  run: "runKm",
  walk: "walkKm",
  water: "waterLiters",
  exercise: "exerciseMinutes",
  meditation: "meditationMin",
  screen: "screenTimeMin",
  weight: "weightKg",
  deepWork: "deepWorkHours",
};

const UNSUPPORTED_MODULES: Partial<Record<AnchorKind, ModuleId>> = { mock: "mocks", mistake: "mistakes", currentAffairs: "currentAffairs" };

/** Anchors that say what to do rather than which record. */
const ACTION_ANCHORS = new Set<AnchorKind>(["correction", "destructive", "link", "complete", "goal", "milestone", "habit"]);

function moduleOfAnchor(kind: AnchorKind | undefined): ModuleId | null {
  if (!kind) return null;
  if (kind in LIFE_KEYS || kind === "sleep" || kind === "wake") return "life";
  if (kind === "study" || kind === "rating" || kind === "revision") return "journal";
  if (kind === "goal" || kind === "milestone") return "goals";
  if (kind === "habit") return "habits";
  if (kind === "diary") return "diary";
  if (kind === "read") return "library";
  return UNSUPPORTED_MODULES[kind] ?? null;
}

function modeOf(clause: Clause, forced?: IntentMode): IntentMode {
  if (forced) return forced;
  if (clause.markers.includes("total")) return "set";
  if (clause.markers.includes("incremental") || clause.quantities.some((q) => q.incremental)) return "add";
  // PROJECT NEXUS: "Actually, I ran 3 km today" corrects what is there: the amount is the new total.
  if (clause.markers.includes("actually") && clause.quantities.length) return "set";
  return "unspecified";
}

/** Day words and fillers that may come before an aim's first words: "Tomorrow I'll …", "So this week I want to …". */
const LEAD_IN: ReadonlySet<string> = new Set(["today", "tomorrow", "tonight", "this", "next", "week", "month", "so", "and", "also", "then", "now", "kal", "aaj", "actually", "ok", "okay"]);

/**
 * PROJECT NEXUS: whether the clause states an aim ("I want to run 5 km", "Tomorrow I'll revise
 * Parliament"). An aim is never recorded as done; one with an amount is captured as a goal to set
 * before this is asked. A request phrased as a wish ("I want to add a topic") is still a request.
 */
export function saysIntention(clause: Clause): boolean {
  const words = clause.tokens.filter((t) => t.kind !== "punct").map((t) => t.norm);
  for (let start = 0; start < Math.min(4, words.length); start++) {
    for (const lead of INTENTION_LEADS) {
      if (lead.every((w, k) => words[start + k] === w)) {
        const next = words[start + lead.length];
        return !next || !REQUEST_STARTS.has(next);
      }
    }
    if (!LEAD_IN.has(words[start])) return false;
  }
  return false;
}

function categoryOf(kind: IntentKind, mode: IntentMode): IntentCategory {
  switch (kind) {
    case "study.log":
      return mode === "add" ? "add" : mode === "set" ? "set" : "create";
    case "study.correct":
      return "correct";
    case "topic.complete":
    case "roadmap.complete":
    case "goal.milestone":
    case "habit.check":
      return "mark_completed";
    case "revision.record":
      return "record_revision";
    case "life.measure":
    case "goal.progress":
      return mode === "add" ? "add" : mode === "set" ? "set" : "log_measurement";
    case "sleep.record":
      return "log_measurement";
    case "journal.rating":
      return "set";
    case "book.progress":
      return mode === "set" ? "set" : mode === "add" ? "add" : "update";
    case "diary.write":
      return "append";
    default:
      return "update";
  }
}

/** "page 250", "on page 250": an absolute page. */
function pageOf(clause: Clause): number | null {
  return readPageNumber(clause.tokens, 0, clause.tokens.length)?.page ?? null;
}

const intent = (clause: Clause, kind: IntentKind, mode: IntentMode, evidence: string[], extra: Partial<ClauseIntent> = {}): ClauseIntent => ({
  clauseIndex: clause.index,
  kind,
  mode,
  category: categoryOf(kind, mode),
  evidence,
  ...extra,
});

const refuse = (clause: Clause, module: ModuleId | null, reason: ReasonCode, evidence: string[]): ClauseIntent =>
  intent(clause, "unsupported", "unspecified", evidence, { unsupported: { module, reason } });

const nothing = (clause: Clause, reason: ReasonCode, evidence: string[]): ClauseIntent =>
  intent(clause, "none", "unspecified", evidence, { unsupported: { module: null, reason } });

/**
 * Which kinds of record the clause names, and by how strong a match: a
 * book's own name or alias ("Laxmikanth") is strong, a word of its title
 * ("Polity" in "Indian Polity") is not.
 */
class Named {
  constructor(private readonly best: Map<EntityKind, MatchTier>) {}
  has(kind: EntityKind): boolean {
    return this.best.has(kind);
  }
  strongly(kind: EntityKind): boolean {
    const t = this.best.get(kind);
    return t !== undefined && TIER_RANK[t] <= TIER_RANK.alias;
  }
  /** `kind` is named, by better evidence than any of `others`. */
  beats(kind: EntityKind, ...others: EntityKind[]): boolean {
    const t = this.best.get(kind);
    if (t === undefined) return false;
    return others.every((o) => {
      const u = this.best.get(o);
      return u === undefined || TIER_RANK[t] < TIER_RANK[u];
    });
  }
}

function namedKinds(clause: Clause, ctx: EchoContext, kinds: EntityKind[]): Named {
  const best = new Map<EntityKind, MatchTier>();
  const mentions = findMentions(clause, ctx, { kinds, skip: skipSet(clause), budget: new ComparisonBudget(0) });
  for (const m of mentions) {
    for (const c of m.candidates) {
      if (c.tier === "fuzzy") continue;
      const was = best.get(c.kind);
      if (!was || TIER_RANK[c.tier] < TIER_RANK[was]) best.set(c.kind, c.tier);
    }
  }
  return new Named(best);
}

export function classifyClause(clause: Clause, ctx: EchoContext): ClauseIntent {
  const kinds = clause.anchors.map((a) => a.kind);
  const has = (k: AnchorKind) => kinds.includes(k);
  const record = clause.anchors.find((a) => !ACTION_ANCHORS.has(a.kind))?.kind;
  const q = clause.quantities;
  const hasQ = (k: string) => q.some((x) => x.kind === k);
  const words = new Set(clause.tokens.map((t) => t.norm));
  const ev = (...e: string[]) => [...e, ...clause.anchors.map((a) => `anchor:${a.kind}`)];

  // ── diary writing: the person's own words, kept as they are ──
  // Nothing in it is read as a request or an instruction: it is stored as
  // text and never interpreted, so it is checked before the refusals.
  if (clause.anchor?.kind === "diary") return intent(clause, "diary.write", "append", ["explicit_diary_request"]);
  if (clause.capture?.kind === "create.diary") return intent(clause, "diary.write", "append", ["explicit_diary_request", "capture:create.diary"]);

  // ── refusals ────────────────────────────────────────────────
  if (clause.security.includes("embedded_instruction") || clause.security.includes("markup")) return refuse(clause, null, "embedded_instruction_ignored", ["security:embedded_instruction"]);
  if (clause.security.includes("account_reference")) return refuse(clause, null, "account_reference_refused", ["security:account_reference"]);
  if (has("destructive")) return refuse(clause, moduleOfAnchor(record), "destructive_operation_unsupported", ev());
  // Phase 03: a command ("set my confidence in all topics …") changes records too.
  const lead = clause.tokens[0]?.norm === "please" ? clause.tokens[1]?.norm : clause.tokens[0]?.norm;
  const changing = has("complete") || has("correction") || has("habit") || has("goal") || has("milestone") || has("link") || words.has("mark") || COMMAND_VERBS.has(lead ?? "");
  if (clause.security.includes("bulk_request") && changing) return refuse(clause, null, "bulk_operation_unsupported", ["security:bulk_request"]);
  if (clause.question) return nothing(clause, "question_not_a_record", ["question"]);
  // "I didn't complete my meditation habit yesterday" corrects a check-in; every other denial records nothing.
  const correction = classifyNegatedHabit(clause);
  if (correction) return correction;
  if (clause.negated) return nothing(clause, "negated_statement", ["negation"]);

  // ── Phase 03: dictated words and commands ───────────────────
  const phase03 = classifyPhase03(clause, ctx);
  if (phase03) return phase03;
  // An aim isn't something done: "I want to run 30 km" never records a run. One for a day still to
  // come is left to the record's own checks, which never write a day that hasn't happened.
  const ahead = clause.effectiveDate?.kind === "date" && clause.effectiveDate.date > ctx.today;
  if (!ahead && saysIntention(clause)) return nothing(clause, "intention_not_a_record", ["intention"]);
  if (has("mock") && ![...words].some((w) => PLAN_ITEM_WORDS.has(w))) return intent(clause, "mock.record", "set", ev("mock_record"));

  for (const k of kinds) {
    const other = UNSUPPORTED_MODULES[k];
    if (other) return refuse(clause, other, "operation_unsupported_in_phase", ev());
  }
  if (has("link")) return refuse(clause, null, "operation_unsupported_in_phase", ev());

  // ── a correction: a new amount, or another subject ──────────
  if (has("correction")) {
    if (q.some((x) => x.kind !== "count")) {
      // "change it to three hours": the amount says which record.
      const implied: AnchorKind | undefined = record ?? (hasQ("duration") ? "study" : hasQ("volume") ? "water" : hasQ("weight") ? "weight" : undefined);
      return classifyRecord(clause, ctx, implied, "set", ev("correction_with_amount"));
    }
    if (!record || record === "study") return intent(clause, "study.correct", "correct", ev("subject_correction"));
    return refuse(clause, moduleOfAnchor(record), "operation_unsupported_in_phase", ev("correction_without_amount"));
  }

  // "Complete my Parliament objective and record a revision of Fundamental Rights": the second part
  // says itself what it is (a revision); the "complete" it shares came from the first part.
  const sharedComplete = clause.anchors.some((a) => a.kind === "complete" && a.inherited) && !clause.anchors.some((a) => a.kind === "complete" && !a.inherited);
  if (sharedComplete && clause.anchors.some((a) => a.kind === "revision" && !a.inherited)) return intent(clause, "revision.record", "mark", ev("own_revision_over_shared_verb"));

  // ── completing something ────────────────────────────────────
  if (has("complete")) {
    const named = namedKinds(clause, ctx, ["habit", "book", "topic"]);
    // "Completed the second milestone of my answer writing goal": the goal's name is also a habit's; the milestone decides.
    if (has("milestone") && !clause.anchors.some((a) => a.kind === "habit" && !a.named)) return intent(clause, "goal.milestone", "mark", ev("completed_milestone"));
    if (has("habit") || named.strongly("habit")) return intent(clause, "habit.check", "mark", ev("completed_habit"));
    // "Mark reading the newspaper completed": a habit named by its words, and nothing else named.
    if (named.has("habit") && !named.has("book") && !named.has("topic") && !has("study") && !hasQ("duration") && !hasQ("pages")) return intent(clause, "habit.check", "mark", ev("completed_habit_by_words"));
    if (has("milestone")) return intent(clause, "goal.milestone", "mark", ev("completed_milestone"));
    if (has("goal")) {
      if (hasQ("count")) return intent(clause, "goal.progress", modeOf(clause, "add"), ev("goal_amount"));
      return refuse(clause, "goals", "operation_unsupported_in_phase", ev("goal_status"));
    }
    if ([...words].some((w) => PLAN_ITEM_WORDS.has(w)) || clause.markers.includes("week:this")) return intent(clause, "roadmap.complete", "mark", ev("plan_item_words"));
    const reading = has("read") || hasQ("pages") || pageOf(clause) !== null;
    // "Mark my NCERT Geography book completed": the word "book" with a book named.
    const bookWord = words.has("book") && named.has("book") && !named.strongly("topic");
    if (reading || bookWord || (named.strongly("book") && !named.strongly("topic"))) return intent(clause, "book.progress", hasQ("pages") ? "add" : "set", ev("completed_reading"));
    if (hasQ("duration") && !record) return intent(clause, "study.log", modeOf(clause), ev("duration"));
    if (record && record !== "read" && record !== "study" && record !== "revision") return classifyRecord(clause, ctx, record, undefined, ev());
    return intent(clause, "topic.complete", "mark", ev("completed_topic"));
  }

  if (record) return classifyRecord(clause, ctx, record, undefined, ev());

  // ── a goal or a habit named without a record word ──────────
  if (has("milestone")) return intent(clause, "goal.milestone", "mark", ev());
  if (has("goal") && hasQ("count")) return intent(clause, "goal.progress", modeOf(clause), ev("goal_amount"));
  if (has("habit")) return intent(clause, "habit.check", "mark", ev());

  // ── no anchor: what the clause names decides ───────────────
  const named = namedKinds(clause, ctx, ["subject", "topic", "habit", "book", "goal"]);
  // A time beside a subject or topic is study, unless a habit is named by better evidence.
  const study = !named.has("habit") || named.beats("subject", "habit") || named.beats("topic", "habit");
  if (hasQ("duration") && study) return intent(clause, "study.log", modeOf(clause), ["duration_without_verb"]);
  if (hasQ("pages") || pageOf(clause) !== null) return intent(clause, "book.progress", pageOf(clause) !== null ? "set" : modeOf(clause, "add"), ["book_pages"]);
  if (named.has("habit")) return intent(clause, "habit.check", "mark", ["habit_named"]);
  // A bare number is a goal's progress only when the goal is what the words name best: "Economy 8"
  // names the subject Economy before the goal "Economy lectures", and says nothing to record.
  if (named.has("goal") && hasQ("count") && (named.strongly("goal") || named.beats("goal", "subject", "topic", "book"))) return intent(clause, "goal.progress", modeOf(clause), ["goal_named_with_amount"]);
  return nothing(clause, "no_recordable_information", ["no_record_words"]);
}

/** A clause about one kind of record, by the anchor that names it. */
function classifyRecord(clause: Clause, ctx: EchoContext, record: AnchorKind | undefined, forced: IntentMode | undefined, evidence: string[]): ClauseIntent {
  const q = clause.quantities;
  const hasQ = (k: string) => q.some((x) => x.kind === k);
  const lifeKey = record ? LIFE_KEYS[record] : undefined;
  if (lifeKey) {
    // "ran for 30 minutes": time running, kept as exercise.
    const key = (record === "run" || record === "walk") && !hasQ("distance") && hasQ("duration") ? "exerciseMinutes" : lifeKey;
    return intent(clause, "life.measure", modeOf(clause, forced), evidence, { lifeKey: key });
  }
  switch (record) {
    case "study":
      if ((hasQ("pages") || pageOf(clause) !== null) && !hasQ("duration")) return intent(clause, "book.progress", pageOf(clause) !== null ? "set" : modeOf(clause, forced ?? "add"), evidence);
      return intent(clause, "study.log", modeOf(clause, forced), evidence);
    case "read": {
      if (hasQ("duration")) return intent(clause, "study.log", modeOf(clause, forced), evidence);
      if (hasQ("pages") || pageOf(clause) !== null) return intent(clause, "book.progress", pageOf(clause) !== null ? "set" : modeOf(clause, forced ?? "add"), evidence);
      const named = namedKinds(clause, ctx, ["habit", "book"]);
      if (named.has("habit")) return intent(clause, "habit.check", "mark", evidence);
      if (named.has("book")) return intent(clause, "book.progress", modeOf(clause, forced), evidence);
      return nothing(clause, "no_recordable_information", evidence);
    }
    case "revision":
      return intent(clause, "revision.record", "mark", evidence);
    case "sleep":
    case "wake":
      return intent(clause, "sleep.record", "set", evidence);
    case "rating": {
      const word = clause.anchors.find((a) => a.kind === "rating")?.text.toLowerCase() ?? "";
      const ratingKey = RATING_WORDS[word];
      return intent(clause, "journal.rating", "set", evidence, ratingKey ? { ratingKey } : {});
    }
    default:
      return nothing(clause, "no_recordable_information", evidence);
  }
}
