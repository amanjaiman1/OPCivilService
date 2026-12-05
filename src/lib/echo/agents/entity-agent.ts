import type { ISODate } from "@/lib/types";
import type { EchoContext, IndexedEntity } from "../context";
import type { ComparisonBudget } from "../entities/match";
import { findMentions, rank, skipSet, statusOf, unmatchedNames, SCORE_WEIGHTS, TIER_RANK, type MentionMatch } from "../entities/resolve";
import type { Clause, ClauseIntent, EntityCandidate, EntityKind, EntityResolution, EntityRole, Span } from "../types";
import { PHASE03_INTENTS } from "../modules/map";
import { inSlot, resolvePhase03 } from "../modules/entities";

/* ════════════════════════════════════════════════════════════════
   THE ENTITY AGENT
   Finds the subjects, topics, books, goals, milestones, habits and
   planned items a clause names, among this account's records only,
   and gives each one a role. When a study clause names no subject it
   looks, in order, at a topic or book that implies one, at the subject
   an earlier clause of the same request named, and at the only subject
   the day already holds ("I studied another two hours"). It never
   picks between close candidates: those come back ambiguous, with the
   candidates, for the person to choose.
   ════════════════════════════════════════════════════════════════ */

export interface EarlierEntities {
  subject?: EntityCandidate;
  topic?: EntityCandidate;
  /** Phase 03: every topic named so far in the request, in order ("these two topics"). */
  topics?: EntityCandidate[];
}

export interface EntityAgentInput {
  clause: Clause;
  intent: ClauseIntent;
  ctx: EchoContext;
  /** The clause's date, when it is known: planned items and "the day's only subject" depend on it. */
  date: ISODate | null;
  earlier: EarlierEntities;
  budget: ComparisonBudget;
  /** Phase 03: the text the clause's offsets point into. */
  original?: string;
}

const PRONOUNS = new Set(["it", "that", "this", "them", "ise", "use", "wahi", "vahi", "same"]);

function resolution(role: EntityRole, m: MentionMatch): EntityResolution {
  return { role, mention: m.text, span: m.span, status: m.status, selected: m.status === "resolved" ? m.candidates[0] : null, candidates: m.candidates };
}

function contextual(role: EntityRole, candidate: EntityCandidate, evidence: string, span: Span): EntityResolution {
  const c: EntityCandidate = { ...candidate, tier: "context", score: SCORE_WEIGHTS.context, evidence: [evidence] };
  return { role, mention: "", span, status: "resolved", selected: c, candidates: [c] };
}

function missing(role: EntityRole, span: Span, options: EntityCandidate[] = []): EntityResolution {
  return { role, mention: "", span, status: "unknown", selected: null, candidates: options };
}

function asCandidate(e: IndexedEntity, evidence: string): EntityCandidate {
  return { kind: e.kind, id: e.id, label: e.label, ...(e.parentId ? { parentId: e.parentId } : {}), tier: "context", score: SCORE_WEIGHTS.context, evidence: [evidence] };
}

/** Subjects a day's journal already holds. */
function subjectsOnDay(ctx: EchoContext, date: ISODate | null): IndexedEntity[] {
  if (!date) return [];
  const day = ctx.records.journal.find((j) => j.date === date);
  const ids = [...new Set((day?.blocks ?? []).filter((b) => b.subjectId && Number(b.hours) > 0).map((b) => b.subjectId))];
  const subjects = ctx.entities("subject");
  return ids.map((id) => subjects.find((s) => s.id === id)).filter((s): s is IndexedEntity => Boolean(s));
}

function mentions(input: EntityAgentInput, kinds: EntityKind[], filter?: (e: IndexedEntity) => boolean): MentionMatch[] {
  return findMentions(input.clause, input.ctx, { kinds, skip: skipSet(input.clause), budget: input.budget, filter });
}

const hasPronoun = (clause: Clause) => clause.tokens.some((t) => PRONOUNS.has(t.norm));

/** The subject a topic or book belongs to, as a candidate. */
function subjectFrom(ctx: EchoContext, parentId: string | undefined, evidence: string): EntityCandidate | null {
  if (!parentId) return null;
  const s = ctx.entities("subject").find((e) => e.id === parentId);
  return s ? { ...asCandidate(s, evidence), tier: "exact", score: SCORE_WEIGHTS.exact } : null;
}

function studySubjects(input: EntityAgentInput): EntityResolution[] {
  const { clause, ctx } = input;
  const found = mentions(input, ["subject"]);
  if (found.length) return found.map((m) => resolution("subject", m));
  const at: Span = [clause.span[0], clause.span[0]];
  // A topic implies its subject: "two hours of Fundamental Rights".
  const topics = mentions(input, ["topic"]);
  if (topics.length) {
    return topics.map((m) => {
      const r = resolution("subject", m);
      if (r.status !== "resolved" || !r.selected) return { ...r, role: "subject" as const, candidates: r.candidates.map((c) => subjectFrom(ctx, c.parentId, "subject_of_topic") ?? c) };
      const subject = subjectFrom(ctx, r.selected.parentId, `subject_of_topic:${r.selected.id}`);
      return subject ? { ...r, selected: subject, candidates: [subject] } : r;
    });
  }
  // A book implies its subject: "an hour of Laxmikanth".
  const books = mentions(input, ["book"]);
  for (const m of books) {
    if (m.status !== "resolved") continue;
    const book = ctx.records.books.find((b) => b.id === m.candidates[0].id);
    const subject = subjectFrom(ctx, book?.subjectId, `subject_of_book:${m.candidates[0].id}`);
    if (subject) return [{ role: "subject", mention: m.text, span: m.span, status: "resolved", selected: subject, candidates: [subject] }];
  }
  // Something was named that isn't a subject here: ask, don't fall back on context.
  const unknown = unmatchedNames(clause, skipSet(clause), [...topics, ...books]);
  const onDay = subjectsOnDay(ctx, input.date);
  if (unknown) return [{ ...missing("subject", at, onDay.map((s) => asCandidate(s, "context:on_day"))), mention: unknown }];
  if (input.earlier.subject) return [contextual("subject", input.earlier.subject, "context:earlier_clause", at)];
  if (onDay.length === 1) return [contextual("subject", asCandidate(onDay[0], "context:only_subject_on_day"), "context:only_subject_on_day", at)];
  return [missing("subject", at, onDay.map((s) => asCandidate(s, "context:on_day")))];
}

/** "Change my History entry to Polity", "Polity instead of History", "from History to Polity". */
function correctionSubjects(input: EntityAgentInput): EntityResolution[] {
  const { clause, ctx } = input;
  const found = mentions(input, ["subject"]);
  const at: Span = [clause.span[0], clause.span[0]];
  const toAt = clause.tokens.find((t) => t.norm === "to")?.i;
  const insteadAt = clause.tokens.find((t) => t.norm === "instead")?.i;
  let from: MentionMatch | undefined;
  let to: MentionMatch | undefined;
  if (insteadAt !== undefined) {
    to = found.find((m) => m.tokens[1] <= insteadAt);
    from = found.find((m) => m.tokens[0] > insteadAt);
  } else if (toAt !== undefined) {
    from = found.find((m) => m.tokens[1] <= toAt);
    to = found.find((m) => m.tokens[0] > toAt);
  } else if (found.length === 2) {
    [from, to] = found;
  }
  const out: EntityResolution[] = [];
  if (from) out.push(resolution("from_subject", from));
  else {
    // "Change it to Polity": the day's only subject is the one to change.
    const onDay = subjectsOnDay(ctx, input.date);
    out.push(onDay.length === 1 ? contextual("from_subject", asCandidate(onDay[0], "context:only_subject_on_day"), "context:only_subject_on_day", at) : missing("from_subject", at, onDay.map((s) => asCandidate(s, "context:on_day"))));
  }
  out.push(to ? resolution("to_subject", to) : missing("to_subject", at));
  return out;
}

const overlaps = (a: MentionMatch, b: MentionMatch) => a.tokens[0] < b.tokens[1] && b.tokens[0] < a.tokens[1];
/** `a` takes in all of `b` and more: "Social Justice" around the word "Social". */
const encloses = (a: MentionMatch, b: MentionMatch) => a.tokens[0] <= b.tokens[0] && b.tokens[1] <= a.tokens[1] && a.tokens[1] - a.tokens[0] > b.tokens[1] - b.tokens[0];

function topics(input: EntityAgentInput): EntityResolution[] {
  // A word that names both a subject and a topic ("Governance") is whichever
  // it names better; a subject said beside a topic narrows the topic down
  // ("Fundamental Rights in Polity"). ECHO CONTINUITY · LUCID: named equally
  // well, a subject's whole name beats a shorter topic name inside it ("in
  // Social Justice" is the subject, not also the Essay topic "Social").
  const anyTopic = mentions(input, ["topic"]);
  const subjects = mentions(input, ["subject"]).filter((s) => {
    if (s.status !== "resolved") return false;
    const rival = anyTopic.find((t) => overlaps(s, t));
    if (!rival) return true;
    const mine = TIER_RANK[s.candidates[0].tier];
    const theirs = TIER_RANK[rival.candidates[0].tier];
    return mine < theirs || (mine === theirs && encloses(s, rival));
  });
  const subjectIds = new Set(subjects.map((m) => m.candidates[0].id));
  const filter = subjectIds.size ? (e: IndexedEntity) => !e.parentId || subjectIds.has(e.parentId) : undefined;
  const found = (filter ? mentions(input, ["topic"], filter) : anyTopic).filter((m) => !subjects.some((s) => overlaps(s, m)));
  if (found.length) return found.map((m) => resolution("topic", m));
  const at: Span = [input.clause.span[0], input.clause.span[0]];
  if (input.earlier.topic && hasPronoun(input.clause)) return [contextual("topic", input.earlier.topic, "context:earlier_clause", at)];
  const unknown = unmatchedNames(input.clause, skipSet(input.clause), subjects);
  return [{ ...missing("topic", at), mention: unknown }];
}

/** A revision names a syllabus topic, or a queue item typed in freehand. */
function revisionTopics(input: EntityAgentInput): EntityResolution[] {
  const syllabus = topics(input);
  if (syllabus.some((r) => r.status !== "unknown")) return syllabus;
  const queued = mentions(input, ["revision_item"]);
  if (queued.length) return queued.map((m) => ({ ...resolution("topic", m) }));
  // "Kal maine Economy revise ki": a subject, not a topic. Offer what that subject has on the queue.
  const subjects = mentions(input, ["subject"]).filter((m) => m.status === "resolved");
  if (subjects.length === 1) {
    const subject = subjects[0].candidates[0];
    const due = input.ctx.records.revisions
      .filter((r) => r.subjectId === subject.id)
      .sort((a, b) => a.nextDue.localeCompare(b.nextDue))
      .slice(0, 5)
      .map((r): EntityCandidate => ({ kind: "revision_item", id: r.id, label: r.topic, parentId: r.subjectId, tier: "context", score: SCORE_WEIGHTS.context, evidence: [`queue_of_subject:${subject.id}`] }));
    return [{ role: "topic", mention: "", span: subjects[0].span, status: "unknown", selected: null, candidates: due }, { role: "subject", mention: subjects[0].text, span: subjects[0].span, status: "resolved", selected: subject, candidates: [subject] }];
  }
  return syllabus;
}

function planItems(input: EntityAgentInput): EntityResolution[] {
  const { clause, ctx, date } = input;
  const at: Span = [clause.span[0], clause.span[0]];
  if (!date) return [missing("plan_item", at)];
  const weeks = ctx.records.plans.filter((p) => p.level === "week" && !p.archivedAt && p.start <= date && date <= p.end);
  const inWeek = new Set(weeks.flatMap((p) => (p.items ?? []).map((i) => i.id)));
  const words = new Set(clause.tokens.map((t) => t.norm));
  const wantKind = words.has("objective") || words.has("objectives") ? "objective" : words.has("milestone") ? "milestone" : words.has("activity") || words.has("task") ? "activity" : null;
  const items = weeks.flatMap((p) => (p.items ?? []).map((item) => ({ plan: p, item })));
  const kindOk = (id: string) => {
    if (!wantKind) return true;
    return items.find((x) => x.item.id === id)?.item.kind === wantKind;
  };

  const byTitle = mentions(input, ["plan_item"], (e) => inWeek.has(e.id) && kindOk(e.id));
  const hits: EntityCandidate[] = byTitle.flatMap((m) => m.candidates);
  // The subject an item is for: "my weekly History objective".
  const bySubject = (subjectId: string): EntityCandidate[] =>
    items
      .filter(({ item }) => item.subjectId === subjectId && kindOk(item.id))
      .map(({ plan, item }) => ({ kind: "plan_item", id: item.id, label: item.title, parentId: plan.id, tier: "token", score: SCORE_WEIGHTS.tokenBase + SCORE_WEIGHTS.tokenSpan, evidence: [`item_subject:${subjectId}`] }));
  const subjects = mentions(input, ["subject"]).filter((m) => m.status === "resolved");
  // "my weekly Polity and History objectives": one item for each subject named.
  if (!byTitle.length && subjects.length > 1) {
    return subjects.map((m) => {
      const ranked = rank(bySubject(m.candidates[0].id));
      const status = ranked.length ? statusOf(ranked) : "unknown";
      return { role: "plan_item" as const, mention: m.text, span: m.span, status, selected: status === "resolved" ? ranked[0] : null, candidates: ranked };
    });
  }
  for (const m of subjects) for (const c of bySubject(m.candidates[0].id)) if (!hits.some((h) => h.id === c.id)) hits.push(c);
  if (!hits.length) {
    // One item of the asked kind in the week, and nothing else said: it's the one.
    const only = items.filter((x) => kindOk(x.item.id));
    if (wantKind && only.length === 1 && byTitle.length === 0) {
      const { plan, item } = only[0];
      const c: EntityCandidate = { kind: "plan_item", id: item.id, label: item.title, parentId: plan.id, tier: "context", score: SCORE_WEIGHTS.context, evidence: [`only_${wantKind}_this_week`] };
      return [{ role: "plan_item", mention: "", span: at, status: "resolved", selected: c, candidates: [c] }];
    }
    return [missing("plan_item", at)];
  }
  const ranked = rank(hits);
  const status = statusOf(ranked);
  const span = byTitle[0]?.span ?? at;
  return [{ role: "plan_item", mention: byTitle[0]?.text ?? "", span, status, selected: status === "resolved" ? ranked[0] : null, candidates: ranked }];
}

function simple(input: EntityAgentInput, kind: EntityKind, role: EntityRole, filter?: (e: IndexedEntity) => boolean): EntityResolution[] {
  const found = mentions(input, [kind], filter);
  if (found.length) return found.map((m) => resolution(role, m));
  // "page 300 of Laxmi" in an account with no such book: name what wasn't found.
  return [{ ...missing(role, [input.clause.span[0], input.clause.span[0]]), mention: unmatchedNames(input.clause, skipSet(input.clause), []) }];
}

const PHRASE_STARTS = new Set(["my", "the", "a", "an", "mera", "meri", "apna", "apni", "completed", "complete", "did", "done", "finished", "kept", "ticked", "tick", "and", ",", "aaj", "today", "yesterday", "kal"]);

/** The words between a possessive and a noun ("my <meditation> habit"), as a global token range. */
function phraseBefore(clause: Clause, nouns: string[]): [number, number] | null {
  const at = clause.tokens.findIndex((t) => nouns.includes(t.norm));
  if (at <= 0) return null;
  let start = at;
  while (start > 0 && !PHRASE_STARTS.has(clause.tokens[start - 1].norm) && clause.tokens[start - 1].kind !== "punct") start--;
  if (start === at) return null;
  return [clause.tokens[start].i, clause.tokens[at].i];
}

/** "first", "2nd", "doosra": the position an ordinal word says, 1-based. */
const ORDINALS: Record<string, number> = {
  first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, fifth: 5, "5th": 5, sixth: 6, "6th": 6, seventh: 7, "7th": 7, eighth: 8, "8th": 8, ninth: 9, "9th": 9, tenth: 10, "10th": 10,
  pehla: 1, pehli: 1, pahla: 1, pahli: 1, doosra: 2, doosri: 2, dusra: 2, dusri: 2, teesra: 3, teesri: 3, tisra: 3, tisri: 3, chautha: 4, chauthi: 4,
};

/**
 * "The second milestone of my Economy goal": the goal named, and its
 * milestones in the order the goal lists them. Only when exactly one goal
 * is named and it has that many milestones; never a guess.
 */
function ordinalMilestone(input: EntityAgentInput): EntityResolution | null {
  const { clause, ctx } = input;
  const at = clause.tokens.findIndex((t) => ORDINALS[t.norm] !== undefined && clause.tokens.slice(clause.tokens.indexOf(t) + 1, clause.tokens.indexOf(t) + 3).some((x) => x.norm === "milestone"));
  if (at < 0) return null;
  const n = ORDINALS[clause.tokens[at].norm];
  const goals = mentions(input, ["goal"]).filter((m) => m.status === "resolved");
  if (goals.length !== 1) return null;
  const goal = ctx.records.goals.find((g) => g.id === goals[0].candidates[0].id);
  const ms = goal?.milestones ?? [];
  const span: Span = [clause.tokens[at].start, goals[0].span[1]];
  if (!goal || n > ms.length) return { role: "milestone", mention: clause.text.slice(span[0] - clause.span[0], span[1] - clause.span[0]), span, status: "unknown", selected: null, candidates: [] };
  const m = ms[n - 1];
  const c: EntityCandidate = { kind: "milestone", id: m.id, label: m.title, parentId: goal.id, tier: "context", score: SCORE_WEIGHTS.context, evidence: [`ordinal:${n}`, `goal:${goal.id}`] };
  return { role: "milestone", mention: clause.text.slice(span[0] - clause.span[0], span[1] - clause.span[0]), span, status: "resolved", selected: c, candidates: [c] };
}

export function resolveClauseEntities(input: EntityAgentInput): EntityResolution[] {
  // Phase 03 commands name their records in their own parts (modules/entities.ts).
  if (PHASE03_INTENTS.has(input.intent.kind)) {
    return resolvePhase03({ clause: input.clause, intent: input.intent, ctx: input.ctx, original: input.original ?? input.clause.text, budget: input.budget, earlierTopics: input.earlier.topics ?? [] });
  }
  switch (input.intent.kind) {
    case "study.log":
      return studySubjects(input);
    case "study.correct":
      return correctionSubjects(input);
    case "topic.complete": {
      // PROJECT NEXUS: a topic the subject doesn't have yet can be added as it is completed: the subject
      // said beside it ("… under Modern History") goes with it, so the review can offer that.
      const found = topics(input);
      if (found.some((r) => r.role === "topic" && r.status === "resolved")) return found;
      const subjects = mentions(input, ["subject"]).filter((m) => m.status === "resolved" && !found.some((t) => t.status !== "unknown" && t.span[0] < m.span[1] && m.span[0] < t.span[1]));
      return subjects.length === 1 ? [...found, resolution("subject", subjects[0])] : found;
    }
    case "revision.record":
      return revisionTopics(input);
    case "roadmap.complete":
      return planItems(input);
    case "goal.progress":
      // "Add another twenty pages to my reading goal": the goal is the words the command names it with.
      if (input.intent.slots?.x) return [inSlot({ clause: input.clause, intent: input.intent, ctx: input.ctx, original: input.original ?? input.clause.text, budget: input.budget, earlierTopics: [] }, input.intent.slots.x, ["goal"], "goal")];
      return simple(input, "goal", "goal");
    case "goal.milestone": {
      const ordinal = ordinalMilestone(input);
      if (ordinal) return [ordinal];
      const goals = mentions(input, ["goal"]).filter((m) => m.status === "resolved");
      const goalIds = new Set(goals.map((g) => g.candidates[0].id));
      const out = simple(input, "milestone", "milestone", goalIds.size ? (e) => Boolean(e.parentId && goalIds.has(e.parentId)) : undefined);
      return out.filter((r) => !goals.some((g) => g.span[0] === r.span[0] && g.span[1] === r.span[1]));
    }
    case "habit.check": {
      const found = simple(input, "habit", "habit");
      if (found.some((r) => r.status !== "unknown")) return found;
      // "my meditation habit": the words before "habit" name it, even when one of them is a reading's word.
      const range = phraseBefore(input.clause, ["habit", "habits"]);
      if (!range) return found;
      const r = inSlot({ clause: input.clause, intent: input.intent, ctx: input.ctx, original: input.original ?? input.clause.text, budget: input.budget, earlierTopics: [] }, range, ["habit"], "habit");
      return r.status === "unknown" ? found : [r];
    }
    case "book.progress":
      return simple(input, "book", "book");
    default:
      return [];
  }
}
