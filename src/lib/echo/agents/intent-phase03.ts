import type { EchoContext } from "../context";
import { ComparisonBudget } from "../entities/match";
import { findMentions, TIER_RANK } from "../entities/resolve";
import { firstMatch, matchWords, type PatternMatch } from "../language/patterns";
import type { BookStatus, GoalStatus, MistakeStatus, PlanItemStatus, PlanPriority, TopicStatus } from "@/lib/types";
import type { AttributeKind, CaptureKind, Clause, ClauseIntent, EntityKind, IntentKind, IntentMode, JournalTextField } from "../types";

/* ════════════════════════════════════════════════════════════════
   THE INTENT AGENT, PHASE 03 — commands and dictated words
   Runs before the Phase 01 rules, after the refusals. A clause is a
   Phase 03 intent only when its words say so plainly:

     a capture's cue         "my biggest achievement was …", "add a book
                             titled …", "the correct answer is …"
     a command pattern       "mark Federalism as learning", "set my
                             confidence in Parliament to 80 percent",
                             "add Inflation to my revision queue",
                             "make the Economy activity high priority"

   and, for patterns that name a record, the record named is of the
   kind the command is about (a topic for a status, a book for a
   rating). Anything else is left to the Phase 01 rules, which leave
   what they don't understand unrecorded.
   ════════════════════════════════════════════════════════════════ */

const intent = (clause: Clause, kind: IntentKind, mode: IntentMode, evidence: string[], extra: Partial<ClauseIntent> = {}): ClauseIntent => ({
  clauseIndex: clause.index,
  kind,
  mode,
  category: categoryOf(kind),
  evidence,
  ...extra,
});

function categoryOf(kind: IntentKind): ClauseIntent["category"] {
  if (kind.endsWith(".create") || kind === "mock.record" || kind === "review.answer") return "create";
  if (kind === "journal.text" || kind === "life.note" || kind === "record.attribute") return "append";
  if (kind.endsWith(".link") || kind === "goal.link" || kind === "graph.link" || kind === "journal.link") return "link";
  return "update";
}

const JOURNAL_TEXT: Partial<Record<CaptureKind, JournalTextField>> = {
  "journal.wins": "wins",
  "journal.failures": "failures",
  "journal.lessons": "lessons",
  "journal.highlights": "highlights",
  "journal.reflection": "reflection",
  "journal.tags": "tags",
};

const CREATE: Partial<Record<CaptureKind, IntentKind>> = {
  "create.topic": "topic.create",
  "create.subject": "subject.create",
  "create.book": "book.create",
  "create.currentAffair": "ca.create",
  "create.mistake": "mistake.create",
  "create.habit": "habit.create",
  "create.goal": "goal.create",
  "create.planItem": "planItem.create",
  "create.plan": "plan.create",
};

const ATTRIBUTE: Partial<Record<CaptureKind, AttributeKind>> = {
  "mistake.question": "question",
  "mistake.userAnswer": "userAnswer",
  "mistake.correctAnswer": "correctAnswer",
  "mistake.explanation": "explanation",
  "mistake.source": "source",
  "currentAffair.summary": "summary",
  "currentAffair.source": "source",
};

/** Kinds of record a clause names, best evidence first, and how well. */
function bestKind(clause: Clause, ctx: EchoContext, range: [number, number] | undefined, kinds: EntityKind[]): { kind: EntityKind; strong: boolean } | null {
  if (!range) return null;
  const sub = { ...clause, tokens: clause.tokens.filter((t) => t.i >= range[0] && t.i < range[1]), anchors: [], quantities: [], dates: [] };
  const mentions = findMentions(sub, ctx, { kinds, skip: new Set(), budget: new ComparisonBudget(0) });
  let best: { kind: EntityKind; rank: number } | null = null;
  for (const m of mentions) for (const c of m.candidates) if (!best || TIER_RANK[c.tier] < best.rank) best = { kind: c.kind, rank: TIER_RANK[c.tier] };
  return best ? { kind: best.kind, strong: best.rank <= TIER_RANK.token } : null;
}

const has = (clause: Clause, word: string) => clause.tokens.some((t) => t.norm === word);

const TOPIC_STATUS: Record<string, TopicStatus> = { untouched: "untouched", "not started": "untouched", learning: "learning", revised: "revised", mastered: "mastered" };
const BOOK_STATUS: Record<string, BookStatus> = { reading: "Reading", "currently reading": "Reading", "to read": "To Read", reference: "Reference" };
const GOAL_STATUS: Record<string, GoalStatus> = { completed: "Completed", complete: "Completed", done: "Completed", achieved: "Completed", missed: "Missed", paused: "Paused", active: "Active", resumed: "Active" };
const MISTAKE_STATUS: Record<string, MistakeStatus> = { mastered: "Mastered", reviewing: "Reviewing", open: "Open" };
const PLAN_STATUS: Record<string, PlanItemStatus> = { "in progress": "inProgress", started: "inProgress", "not started": "notStarted", deferred: "deferred", postponed: "deferred" };
const PRIORITY: Record<string, PlanPriority> = { high: "High", medium: "Medium", low: "Low" };

const NUM = String.raw`(?<value>[\w.%-]+(?: [\w.%-]+){0,5}?)`;
/** A pronoun standing for a record named earlier in the request. */
const PRONOUN = /^(?:it|this|that|this topic|that topic|the same|use|ise|isko|usko)$/;
const ITEM_NOUN = String.raw`(?:activity|objective|milestone|task|target)`;

/** Negated habit corrections: "I didn't complete my meditation habit yesterday". Checked before negations are refused. */
export function classifyNegatedHabit(clause: Clause): ClauseIntent | null {
  if (!clause.negated || !has(clause, "habit")) return null;
  const m = firstMatch(clause.tokens, [
    /^(?:i )?(?:did not|didnt|have not|havent|had not|hadnt|could not|couldnt|never) (?:complete|completed|do|did|finish|finished|tick|keep|kept|follow|followed|manage|managed)?(?: to (?:complete|do|finish|keep|follow))? (?:my |the )?(?<x>.+?) habit(?: (?:today|yesterday|this morning|last night|on .+))?$/,
  ]);
  if (!m?.groups.x) return null;
  return intent(clause, "habit.correct", "mark", ["negated_habit_check_in"], { slots: { x: m.groups.x } });
}

/** Unticking or marking missed, said without a negation. */
const HABIT_MISSED = [/^(?:untick|uncheck) (?:my |the )?(?<x>.+?) habit(?: .+)?$/, /^mark (?:my |the )?(?<x>.+?) habit (?:as )?(?:missed|not done|undone)(?: .+)?$/];

export function classifyPhase03(clause: Clause, ctx: EchoContext): ClauseIntent | null {
  const cap = clause.capture;
  if (cap) {
    const textField = JOURNAL_TEXT[cap.kind];
    if (textField) return intent(clause, "journal.text", "append", [`capture:${cap.kind}`], { textField });
    if (cap.kind === "life.note") return intent(clause, "life.note", "append", ["capture:life.note"]);
    if (cap.kind === "create.diary") return intent(clause, "diary.write", "append", ["explicit_diary_request", "capture:create.diary"]);
    const create = CREATE[cap.kind];
    if (create) return intent(clause, create, "set", [`capture:${cap.kind}`]);
    const attribute = ATTRIBUTE[cap.kind];
    if (attribute) return intent(clause, "record.attribute", "set", [`capture:${cap.kind}`], { attribute });
    if (cap.kind === "review.answer") return intent(clause, "review.answer", "append", ["capture:review.answer"]);
    if (cap.kind === "goal.note") return intent(clause, "goal.update", "append", ["capture:goal.note"]);
    if (cap.kind === "plan.notes") return intent(clause, "plan.update", "append", ["capture:plan.notes"]);
  }
  const t = clause.tokens;
  const ev = (...e: string[]) => e;
  let m: PatternMatch | null;

  /* ── things said about a record made earlier in the request ── */
  m = firstMatch(t, [/^(?:please )?(?:put|file|move|place|keep|categori[sz]e|classify) (?:it|this|that) (?:under|in|into|as) (?<value>.+)$/]);
  if (m) return intent(clause, "record.attribute", "set", ev("attribute:category"), { attribute: "category", slots: { value: m.groups.value } });
  m = firstMatch(t, [/^(?:and )?(?:tag|label) (?:it|this|that)(?: as| with)? (?<value>.+)$/]);
  if (m) return intent(clause, "record.attribute", "append", ev("attribute:tags"), { attribute: "tags", slots: { value: m.groups.value } });
  if (matchWords(t, /^(?:and )?(?:bookmark|star|save) (?:it|this|that)(?: for later)?$/)) return intent(clause, "record.attribute", "set", ev("attribute:bookmark"), { attribute: "bookmark" });
  // Mock sections: "In Polity, I attempted twenty questions and got sixteen correct."
  m = firstMatch(t, [
    /^(?:in|for) (?:the )?(?<section>.+?)(?: section)?(?: ,)? (?:i )?(?:attempted|did|answered|tried|solved) (?<value>.+)$/,
    /^(?:in|for) (?:the )?(?<section>.+?)(?: section)?(?: ,)? (?:i )?(?:got|had|scored) (?<value>.+)$/,
  ]);
  if (m && clause.quantities.length) return intent(clause, "record.attribute", "set", ev("attribute:mock_section"), { attribute: "mockSection", slots: { section: m.groups.section, value: m.groups.value } });
  m = firstMatch(t, [/^(?:i )?(?:spent|took|used|gave) (?<value>.+?) (?:on|for|in) (?:the )?(?<section>.+?) section$/]);
  if (m) return intent(clause, "record.attribute", "set", ev("attribute:mock_section_time"), { attribute: "mockSectionTime", slots: { section: m.groups.section, value: m.groups.value } });

  /* ── the syllabus ───────────────────────────────────────── */
  m = firstMatch(t, [
    /^(?:please )?(?:mark|set|move|put) (?:my |the )?(?<x>.+?) (?:topic )?(?:as|to|at) (?<s>untouched|not started|learning|revised|mastered)$/,
    /^(?<x>.+?) is (?:now )?(?<s>untouched|learning|revised|mastered)$/,
    // Hindi word order: "Federalism ko learning mark kar do".
    /^(?<x>.+?) ko (?<s>untouched|learning|revised|mastered) (?:mark|set) (?:kar do|kardo|kar dijiye|kijiye|karo|kar)$/,
  ]);
  if (m?.groups.x) {
    // "… and mark it as revised": the topic named just before (entity agent: earlier topics).
    if (PRONOUN.test(m.words.x)) return intent(clause, "topic.progress", "set", ev("topic_status", "pronoun"), { topicStatus: TOPIC_STATUS[m.words.s], slots: { x: m.groups.x } });
    const k = bestKind(clause, ctx, m.groups.x, ["topic", "subject", "book", "habit"]);
    if (k?.kind === "topic") return intent(clause, "topic.progress", "set", ev("topic_status"), { topicStatus: TOPIC_STATUS[m.words.s], slots: { x: m.groups.x } });
  }
  m = firstMatch(t, [
    new RegExp(String.raw`^(?:please )?(?:set|change|update|put|make|mark|raise|lower) (?:my )?confidence (?:in|for|of|on|about) (?<x>.+?) (?:to|at|as) ${NUM}$`, "d"),
    new RegExp(String.raw`^(?:my )?confidence (?:in|for|of|on|about) (?<x>.+?) is (?:now )?${NUM}$`, "d"),
  ]);
  if (m?.groups.x) return intent(clause, "topic.progress", "set", ev("topic_confidence"), { slots: { x: m.groups.x, value: m.groups.value } });
  if (!clause.quantities.some((q) => q.kind === "duration")) {
    m = firstMatch(t, [/^(?:i )?(?:have |just |finally )?(?:started|began|begun|start|begin) (?:studying |learning |reading |on |with )?(?<x>.+)$/]);
    if (m?.groups.x) {
      const k = bestKind(clause, ctx, m.groups.x, ["topic", "subject", "book", "habit", "plan_item"]);
      if (k?.kind === "topic" && k.strong) return intent(clause, "topic.progress", "mark", ev("topic_started"), { topicStatus: "learning", slots: { x: m.groups.x } });
      if (k?.kind === "plan_item" && k.strong && t.some((x) => /^(activity|objective|milestone|task)$/.test(x.norm))) return intent(clause, "planItem.update", "set", ev("plan_item_started"), { planItemStatus: "inProgress", slots: { x: m.groups.x } });
    }
  }

  /* ── revision ───────────────────────────────────────────── */
  m = firstMatch(t, [
    /^(?:please )?(?:add|put) (?<x>.+?) (?:to|on|in|into) (?:my |the )?revision(?: queue| list| schedule| tracker)?$/,
    // "Inflation ko revision queue mein add karo".
    /^(?<x>.+?) ko (?:meri |apni |my )?revision(?: queue| list)? (?:mein|me|main|par) (?:add|daal|dal|daalo|dalo|daal do|dal do)(?: karo| kar do| kardo| kijiye| do)?$/,
  ]);
  if (m?.groups.x) return intent(clause, "revision.add", "set", ev("revision_queue_add"), { slots: { x: m.groups.x } });
  m = firstMatch(t, [
    /^(?:please )?(?:schedule|reschedule|move|set|shift|push|plan) (?:my |the )?(?:next )?revision (?:of|for|on) (?<x>.+?) (?:for|to|on) (?<date>.+)$/,
    /^(?:please )?(?:schedule|reschedule) (?<x>.+?) (?:for )?revision (?:for|to|on) (?<date>.+)$/,
    /^(?:please )?(?:reschedule|move|shift|push|change) (?:my |the )?(?<x>.+?) revision (?:for|to|on) (?<date>.+)$/,
  ]);
  if (m?.groups.x && m.groups.date) return intent(clause, "revision.schedule", "set", ev("revision_reschedule"), { slots: { x: m.groups.x, date: m.groups.date } });

  /* ── the Roadmap ────────────────────────────────────────── */
  m = firstMatch(t, [
    new RegExp(String.raw`^(?:please )?(?:make|set|mark|change|put) (?:the |my )?(?<x>.+?) (?:${ITEM_NOUN} )?(?:to |as )?(?<p>high|medium|low) priority$`, "d"),
    /^(?:please )?(?:set|change|make) (?:the )?priority (?:of|for) (?:the |my )?(?<x>.+?) (?:to|as) (?<p>high|medium|low)$/,
  ]);
  if (m?.groups.x) return intent(clause, "planItem.update", "set", ev("plan_item_priority"), { priority: PRIORITY[m.words.p], slots: { x: m.groups.x } });
  m = firstMatch(t, [/^(?:please )?(?:move|change|set|shift|push|update) (?:the )?(?:target |due )?date (?:of|for) (?:the |my )?(?<x>.+?) to (?<date>.+)$/, /^(?:please )?(?:move|shift|push) (?:the |my )?(?<x>.+?) (?:activity|objective|milestone|task) to (?<date>.+)$/]);
  if (m?.groups.x && m.groups.date) return intent(clause, "planItem.update", "set", ev("plan_item_target_date"), { slots: { x: m.groups.x, date: m.groups.date } });
  m = firstMatch(t, [new RegExp(String.raw`^(?:please )?mark (?:the |my )?(?<x>.+?) ${ITEM_NOUN} (?:as )?(?<s>in progress|started|not started|deferred|postponed)$`, "d"), new RegExp(String.raw`^(?:please )?(?:defer|postpone) (?:the |my )?(?<x>.+?) ${ITEM_NOUN}$`, "d")]);
  if (m?.groups.x) return intent(clause, "planItem.update", "set", ev("plan_item_status"), { planItemStatus: PLAN_STATUS[m.words.s ?? "deferred"] ?? "deferred", slots: { x: m.groups.x } });

  /* ── goals ──────────────────────────────────────────────── */
  if (!has(clause, "milestone") && !has(clause, "milestones")) {
    m = firstMatch(t, [
      new RegExp(String.raw`^(?:please )?(?:increase|raise|set|change|update|lower|reduce|make|move) (?:my |the )?(?:existing )?(?<x>.+?) (?:goal )?target (?:to|at) ${NUM}$`, "d"),
      new RegExp(String.raw`^(?:please )?(?:set|change|update) (?:the )?target (?:of|for) (?:my |the )?(?<x>.+?) (?:goal )?to ${NUM}$`, "d"),
    ]);
    if (m?.groups.x) return intent(clause, "goal.update", "set", ev("goal_target"), { slots: { x: m.groups.x, value: m.groups.value } });
    m = firstMatch(t, [/^(?:please )?mark (?:my |the )?(?<x>.+?) goal (?:as )?(?<s>completed|complete|done|achieved|missed|paused|active)$/, /^(?:please )?(?<s>pause|resume) (?:my |the )?(?<x>.+?) goal$/]);
    if (m?.groups.x) return intent(clause, "goal.update", "set", ev("goal_status"), { goalStatus: GOAL_STATUS[m.words.s === "pause" ? "paused" : m.words.s === "resume" ? "resumed" : m.words.s], slots: { x: m.groups.x } });
    m = firstMatch(t, [/^(?:please )?(?:move|change|set|push|extend|shift) (?:my |the )?(?<x>.+?) goal (?:deadline|target date|due date) to (?<date>.+)$/, /^(?:please )?(?:move|change|set|push|extend|shift) (?:the )?(?:deadline|target date|due date) (?:of|for) (?:my |the )?(?<x>.+?) goal to (?<date>.+)$/]);
    if (m?.groups.x && m.groups.date) return intent(clause, "goal.update", "set", ev("goal_deadline"), { slots: { x: m.groups.x, date: m.groups.date } });
  }
  // "Add another twenty pages to my reading goal": a reading for the goal named, in its own unit.
  m = firstMatch(t, [/^(?:please )?(?:add|log|record|put) (?<value>.+?) (?:to|for|towards|on) (?:my |the )?(?<x>.+?) goal$/]);
  if (m?.groups.x && clause.quantities.length) return intent(clause, "goal.progress", "add", ev("goal_amount_added"), { slots: { x: m.groups.x, value: m.groups.value } });
  m = firstMatch(t, [/^(?:please )?(?:link|connect|attach) (?:today|yesterday|this day|the day|today journal|today entry|yesterday journal|yesterday entry) (?:to|with) (?:my |the )?(?<x>.+?) goal$/]);
  if (m?.groups.x) return intent(clause, "goal.link", "set", ev("goal_journal_day"), { slots: { x: m.groups.x } });

  /* ── habits ─────────────────────────────────────────────── */
  m = firstMatch(t, [
    /^(?:please )?(?:change|set|make|update|move) (?:my |the )?(?<x>.+?) habit (?:to )?(?<value>.+?) (?:days|times) (?:a|per|each|every) week(?: only)?$/,
    /^(?:please )?(?:change|set|make|update|move) (?:my |the )?(?<x>.+?) habit (?:to )?(?<value>daily|every day|weekdays|on weekdays|every weekday)(?: only)?$/,
  ]);
  if (m?.groups.x) return intent(clause, "habit.update", "set", ev("habit_schedule"), { slots: { x: m.groups.x, value: m.groups.value } });
  m = firstMatch(t, [/^(?:please )?rename (?:my |the )?(?<x>.+?) habit (?:to|as) (?<name>.+)$/]);
  if (m?.groups.x && m.groups.name) return intent(clause, "habit.update", "set", ev("habit_rename"), { slots: { x: m.groups.x, name: m.groups.name } });
  m = firstMatch(t, [new RegExp(String.raw`^(?:please )?(?:set|change|make|raise|lower) (?:my |the )?(?<x>.+?) habit (?:target|goal) to ${NUM}$`, "d")]);
  if (m?.groups.x) return intent(clause, "habit.update", "set", ev("habit_target"), { slots: { x: m.groups.x, value: m.groups.value } });
  m = firstMatch(t, HABIT_MISSED);
  if (m?.groups.x) return intent(clause, "habit.correct", "mark", ev("habit_missed"), { slots: { x: m.groups.x } });

  /* ── mistakes, current affairs, books ───────────────────── */
  m = firstMatch(t, [/^(?:please )?mark (?:my |the )?(?<x>.+?) mistake (?:as )?(?<s>mastered|reviewing|open)$/]);
  if (m?.groups.x) return intent(clause, "mistake.update", "set", ev("mistake_status"), { mistakeStatus: MISTAKE_STATUS[m.words.s], slots: { x: m.groups.x } });
  m = firstMatch(t, [/^(?:please )?(?:bookmark|star|save) (?:my |the )?(?<x>.+?) (?:current affairs )?(?:note|item|story|entry)$/]);
  if (m?.groups.x) return intent(clause, "ca.update", "set", ev("ca_bookmark"), { attribute: "bookmark", slots: { x: m.groups.x } });
  m = firstMatch(t, [/^(?:please )?(?:tag|label) (?:my |the )?(?<x>.+?) (?:current affairs )?(?:note|item|story|entry) (?:as|with) (?<value>.+)$/]);
  if (m?.groups.x) return intent(clause, "ca.update", "append", ev("ca_tags"), { attribute: "tags", slots: { x: m.groups.x, value: m.groups.value } });
  m = firstMatch(t, [/^(?:please )?(?:mark|set|move|put) (?:my |the )?(?<x>.+?) (?:book )?(?:as|to) (?<s>reading|currently reading|to read|reference)$/]);
  if (m?.groups.x) {
    const k = bestKind(clause, ctx, m.groups.x, ["book", "topic", "habit"]);
    if (k?.kind === "book") return intent(clause, "book.update", "set", ev("book_status"), { bookStatus: BOOK_STATUS[m.words.s], slots: { x: m.groups.x } });
  }
  m = firstMatch(t, [/^(?:please )?(?:rate|give) (?:my |the )?(?<x>.+?) (?:book )?(?:a rating of |rating |a )?(?<value>\w+)(?: stars?| out of (?:five|5))?$/]);
  if (m?.groups.x && (has(clause, "rate") || has(clause, "star") || has(clause, "stars") || has(clause, "rating"))) {
    const k = bestKind(clause, ctx, m.groups.x, ["book"]);
    if (k?.kind === "book") return intent(clause, "book.update", "set", ev("book_rating"), { slots: { x: m.groups.x, value: m.groups.value } });
  }

  /* ── the knowledge graph and the journal's links ────────── */
  m = firstMatch(t, [
    /^(?:please )?(?:create|add|make) (?:a |an )?(?<r>prerequisite|related|contrast|leads to)? ?(?:relationship|link|connection|edge) between (?<x>.+?) and (?<b>.+)$/,
    /^(?:please )?(?:connect|link|relate) (?<x>.+?) (?:with|to|and) (?<b>.+?)(?: as (?:a |an )?(?<r>prerequisite|related|contrast|leads to))?$/,
    /^(?<x>.+?) is (?:a )?(?<r>prerequisite) (?:for|of|to) (?<b>.+)$/,
    /^(?<x>.+?) (?<r>leads to) (?<b>.+)$/,
  ]);
  if (m?.groups.x && m.groups.b) {
    const a = bestKind(clause, ctx, m.groups.x, ["topic", "mock", "book", "current_affair", "goal", "subject"]);
    const b = bestKind(clause, ctx, m.groups.b, ["topic", "subject"]);
    const toJournal = /^(?:today|yesterday|the day|this day|today journal|today entry|the journal|my journal|journal)$/.test(m.words.b ?? "");
    if (toJournal) return intent(clause, "journal.link", "set", ev("journal_link"), { slots: { x: m.groups.x } });
    if ((a?.kind === "topic" || m.words.x === "these two topics") && (b?.kind === "topic" || !b)) {
      return intent(clause, "graph.link", "set", ev(`relation:${m.words.r ?? "related"}`), { slots: { x: m.groups.x, b: m.groups.b } });
    }
  }
  m = firstMatch(t, [/^(?:please )?(?:create|add|make) (?:a |an )?(?<r>prerequisite|related|contrast) (?:relationship|link|connection) between (?:these|those|the) (?:two )?topics$/]);
  if (m) return intent(clause, "graph.link", "set", ev(`relation:${m.words.r}`, "these_two_topics"), {});
  m = firstMatch(t, [/^(?:please )?(?:add|link) (?:my |the )?(?<x>.+?) to (?:today|yesterday|the day|my|the)? ?(?:journal|entry|day)$/]);
  if (m?.groups.x) return intent(clause, "journal.link", "set", ev("journal_link"), { slots: { x: m.groups.x } });

  /* ── personal words ─────────────────────────────────────── */
  m = firstMatch(t, [/^(?:please )?remember (?:that )?(?<x>.+?) (?:means|is|refers to|stands for) (?:my |the )?(?<b>.+)$/, /^(?:when i say )(?<x>.+?)(?: ,)? i mean (?:my |the )?(?<b>.+)$/]);
  if (m?.groups.x && m.groups.b) return intent(clause, "alias.set", "set", ev("personal_alias"), { slots: { x: m.groups.x, b: m.groups.b } });

  return null;
}

/** Whether a mock clause should be read as a mock record: its anchor says so. */
export function isMockClause(clause: Clause): boolean {
  return clause.anchors.some((a) => a.kind === "mock") || clause.tokens.some((t) => t.norm === "mock" || t.norm === "mocks");
}
