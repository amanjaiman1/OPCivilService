import type { ISODate, Subject, Topic } from "../types";
import { STATUS_LABEL } from "../subjects";
import { formatDate } from "../utils";
import { completionIndex, dayKey, memo, passIndex, recallIndex, revisionWorkload, type DueRevision } from "./selectors";
import type { ContextSnapshot, EchoAction, EvidenceRef, LearningSummary, Measure, SubjectLearning, TopicLearning, TopicState } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — learning intelligence
   What the syllabus record says about each subject and topic, kept in
   its separate parts: completing a topic (a journal completion), its
   status in Subject Progress (Untouched, Learning, Revised, Mastered),
   its revision passes and schedule, recall as recorded, and the
   confidence figure Subject Progress keeps. They are never folded into
   one score, and there is no readiness or mastery estimate here.

   The measurements:
   · syllabus coverage: completed topics ÷ every topic in the student's
     syllabus. "Completed" is a journal completion, or a status of
     Revised or Mastered (each of which follows covering the topic);
     Learning alone is in progress. No syllabus, no percentage.
   · revision coverage: topics with at least one recorded revision ÷
     the same denominator, over all time (labelled as such).
   · due and overdue: the canonical schedule (bucketRevisions), for
     queue items whose topic is still in the syllabus.
   · recall: the journal's recorded outcomes and their days only.
   · confidence: Subject Progress's figure, said for what it is: the
     student sets it, revisions nudge it, no day is kept, and it is not
     a measure of mastery.
   ════════════════════════════════════════════════════════════════ */

export function ratio(numerator: number, denominator: number, basis: string, missing: string): Measure {
  if (!(denominator > 0)) return { status: "unavailable", reason: missing };
  return { status: "available", numerator, denominator, ratio: numerator / denominator, scope: "lifetime", basis };
}

/** A measure in words, never a bare zero per cent: "22 of 108 (20%)", "none of 20 yet", or why it can't be worked out. */
export function measureText(m: Measure): string {
  if (m.status === "unavailable") return m.reason;
  if (m.numerator === 0) return `none of ${m.denominator} yet`;
  const pct = Math.round(m.ratio * 100);
  return `${m.numerator} of ${m.denominator} (${pct === 0 ? "under 1" : pct}%)`;
}

export const COVERAGE_BASIS = "Topics completed in the journal, or marked Revised or Mastered in Subject Progress, out of every topic in the syllabus";
export const REVISION_BASIS = "Topics with at least one revision recorded, since you started, out of every topic in the syllabus";
const NO_SYLLABUS = "There are no topics in this syllabus yet, so there is nothing to measure against.";
const CONFIDENCE_BASIS = "Subject Progress's confidence: you set it and revisions adjust it. No day is kept, and it isn't a measure of mastery.";

interface Indexes {
  completions: ReturnType<typeof completionIndex>;
  passes: ReturnType<typeof passIndex>;
  recall: ReturnType<typeof recallIndex>;
  dueByTopic: Map<string, DueRevision>;
  upcomingByTopic: Map<string, { itemId: string; nextDue: ISODate }>;
  dueBySubject: Map<string, DueRevision[]>;
}

function indexes(ctx: ContextSnapshot): Indexes {
  const work = revisionWorkload(ctx);
  const dueByTopic = new Map<string, DueRevision>();
  const dueBySubject = new Map<string, DueRevision[]>();
  for (const d of work.due) {
    if (d.topicId && !dueByTopic.has(d.topicId)) dueByTopic.set(d.topicId, d);
    dueBySubject.set(d.subjectId, [...(dueBySubject.get(d.subjectId) ?? []), d]);
  }
  const upcomingByTopic = new Map<string, { itemId: string; nextDue: ISODate }>();
  for (const u of work.upcoming) {
    const id = u.item.topicId ?? null;
    if (id && !upcomingByTopic.has(id) && !dueByTopic.has(id)) upcomingByTopic.set(id, { itemId: u.item.id, nextDue: u.item.nextDue });
  }
  return { completions: completionIndex(ctx), passes: passIndex(ctx), recall: recallIndex(ctx), dueByTopic, upcomingByTopic, dueBySubject };
}

/** Covered: completed in the journal, or a status that follows covering it. */
const coveredBy = (topic: Topic, completed: boolean) => completed || topic.status === "revised" || topic.status === "mastered";

function topicLearning(ctx: ContextSnapshot, subject: Subject, topic: Topic, position: number, ix: Indexes): TopicLearning {
  const prov = ctx.sync.provenance;
  const completion = ix.completions.get(topic.id) ?? null;
  const marked = !completion && (topic.status === "revised" || topic.status === "mastered");
  const due = ix.dueByTopic.get(topic.id);
  const upcoming = ix.upcomingByTopic.get(topic.id);
  const revision = due
    ? { itemId: due.item.id, nextDue: due.item.nextDue, bucket: due.bucket, overdueDays: due.overdueDays }
    : upcoming
      ? { itemId: upcoming.itemId, nextDue: upcoming.nextDue, bucket: "upcoming" as const, overdueDays: 0 }
      : null;
  const days = [...(ix.passes.get(topic.id) ?? [])].sort();
  const recalls = ix.recall.get(topic.id) ?? [];
  const last = recalls[recalls.length - 1];
  const covered = coveredBy(topic, Boolean(completion));
  const state: TopicState = revision && revision.bucket !== "upcoming" ? "revisionDue" : covered ? "completed" : topic.status === "learning" ? "inProgress" : "notStarted";
  const evidence: EvidenceRef[] = [];
  const entity = { kind: "topic" as const, id: topic.id, label: topic.name };
  if (completion) evidence.push({ source: { collection: "journal", id: completion.entryId }, entity, date: completion.date, basis: "Daily Journal: recorded as completed", provenance: prov, current: true, href: `/journal/${completion.date}` });
  evidence.push({
    source: { collection: "subjects", id: subject.id },
    entity,
    basis: marked ? `Subject Progress: marked ${STATUS_LABEL[topic.status]}, which follows covering a topic` : `Subject Progress: ${STATUS_LABEL[topic.status]}`,
    provenance: prov,
    current: true,
    href: "/subjects",
  });
  if (revision) {
    evidence.push({
      source: { collection: "revisions", id: revision.itemId },
      entity,
      date: revision.nextDue,
      basis: revision.bucket === "overdue" ? `Revision Tracker: due ${formatDate(revision.nextDue)}, ${revision.overdueDays} ${revision.overdueDays === 1 ? "day" : "days"} ago` : revision.bucket === "dueToday" ? "Revision Tracker: due today" : `Revision Tracker: next due ${formatDate(revision.nextDue)}`,
      provenance: prov,
      current: true,
      href: "/revision",
    });
  }
  if (days.length) evidence.push({ source: { collection: "revisions", id: revision?.itemId ?? topic.id }, entity, measure: { value: days.length, unit: days.length === 1 ? "revision day" : "revision days" }, date: days[days.length - 1], basis: "Revision passes: one per day, from the queue's history and the journal's sessions", provenance: prov, current: true, href: "/revision" });
  if (last) evidence.push({ source: { collection: "journal", id: last.entryId }, entity, date: last.date, basis: last.recalled ? "Daily Journal: recalled" : "Daily Journal: not recalled", provenance: prov, current: true, href: `/journal/${last.date}` });
  return {
    action: topicAction(ctx, subject, topic, state, revision?.itemId ?? null),
    topicId: topic.id,
    subjectId: subject.id,
    name: topic.name,
    position,
    status: topic.status,
    state,
    completion,
    marked,
    revision,
    passes: { days, undated: days.length ? 0 : Math.max(0, topic.revisionCount) },
    recall: { last: last ? { date: last.date, recalled: last.recalled } : null, recorded: recalls.length, notRecalled: recalls.filter((r) => !r.recalled).length },
    confidence: { value: topic.confidence, basis: CONFIDENCE_BASIS },
    lastTouched: topic.lastTouched,
    evidence,
  };
}

/** A topic's own next step: revise it when due, continue it in progress, start it when it hasn't been. */
function topicAction(ctx: ContextSnapshot, subject: Subject, topic: Topic, state: TopicState, itemId: string | null): EchoAction | null {
  const verb = state === "revisionDue" ? "revise" : state === "inProgress" ? "continue" : state === "notStarted" ? "start" : null;
  if (!verb) return null;
  const minutes = ctx.availability?.minutes ?? (verb === "revise" ? 25 : 45);
  const id = `topic-${verb}:${itemId ?? topic.id}`;
  if (ctx.features.focus) return { id, label: `Prepare Focus: ${verb} ${topic.name}`, kind: "focus", focus: { subjectId: subject.id, topicId: topic.id, minutes, objective: `${verb[0].toUpperCase()}${verb.slice(1)} ${topic.name}` } };
  return verb === "revise"
    ? { id, label: `Record a revision of ${topic.name}`, kind: "compose", text: `I revised ${topic.name} today` }
    : { id, label: `Record study of ${topic.name}`, kind: "compose", text: `Today I studied ${subject.name} for ` };
}

/** The next thing worth doing in a subject, from its own records. */
function nextFor(ctx: ContextSnapshot, subject: Subject, topics: TopicLearning[], due: DueRevision[]): SubjectLearning["next"] {
  const focus = ctx.features.focus;
  const minutes = (fallback: number) => ctx.availability?.minutes ?? fallback;
  const first = due[0];
  if (first) {
    const action: EchoAction = focus
      ? { id: `map-revise:${first.item.id}`, label: `Prepare Focus: revise ${first.topic}`, kind: "focus", focus: { subjectId: subject.id, topicId: first.topicId, minutes: minutes(25), objective: `Revise ${first.topic}` } }
      : { id: `map-revise:${first.item.id}`, label: `Record a revision of ${first.topic}`, kind: "compose", text: `I revised ${first.topic} today` };
    return {
      verb: "revise",
      topic: { id: first.topicId, name: first.topic },
      action,
      reason: first.bucket === "overdue" ? `Due in your revision schedule since ${formatDate(first.item.nextDue)}.` : "Due today in your revision schedule.",
    };
  }
  const inProgress = topics.filter((t) => t.state === "inProgress").sort((a, b) => (b.lastTouched ?? "").localeCompare(a.lastTouched ?? ""))[0];
  const pick = inProgress ?? topics.find((t) => t.state === "notStarted");
  if (!pick) return null;
  const verb = inProgress ? "Continue" : "Start";
  const action: EchoAction = focus
    ? { id: `map-${verb.toLowerCase()}:${pick.topicId}`, label: `Prepare Focus: ${verb.toLowerCase()} ${pick.name}`, kind: "focus", focus: { subjectId: subject.id, topicId: pick.topicId, minutes: minutes(45), objective: `${verb} ${pick.name}` } }
    : { id: `map-${verb.toLowerCase()}:${pick.topicId}`, label: `Record study of ${pick.name}`, kind: "compose", text: `Today I studied ${subject.name} for ` };
  return {
    verb: inProgress ? "continue" : "start",
    topic: { id: pick.topicId, name: pick.name },
    action,
    reason: inProgress ? "Marked Learning in Subject Progress." : `The next topic in your ${subject.name} syllabus list that hasn't been started.`,
  };
}

function lastStudiedBy(ctx: ContextSnapshot): Map<string, ISODate> {
  const out = new Map<string, ISODate>();
  const set = (id: string | undefined, date: ISODate) => {
    if (id && date <= ctx.day.today && (out.get(id) ?? "") < date) out.set(id, date);
  };
  for (const e of ctx.records.journal) {
    for (const b of e.blocks ?? []) if (b?.subjectId && Number(b.hours) > 0) set(b.subjectId, e.date);
    for (const c of e.completedTopics ?? []) set(c.subjectId, e.date);
    for (const s of e.revisionSessions ?? []) set(s.subjectId, e.date);
  }
  return out;
}

function subjectLearningOf(ctx: ContextSnapshot, subject: Subject, position: number, ix: Indexes, studied: Map<string, ISODate>): SubjectLearning {
  const topics = subject.topics.map((t, i) => topicLearning(ctx, subject, t, i, ix));
  const covered = topics.filter((t) => t.completion || t.marked).length;
  const inProgress = topics.filter((t) => !t.completion && !t.marked && t.status === "learning").length;
  const revised = topics.filter((t) => t.passes.days.length > 0 || t.passes.undated > 0).length;
  const due = ix.dueBySubject.get(subject.id) ?? [];
  return {
    subjectId: subject.id,
    name: subject.name,
    paper: subject.paper,
    position,
    eligible: topics.length,
    completed: covered,
    inProgress,
    notStarted: topics.length - covered - inProgress,
    coverage: ratio(covered, topics.length, COVERAGE_BASIS, NO_SYLLABUS),
    revisionCoverage: ratio(revised, topics.length, REVISION_BASIS, NO_SYLLABUS),
    due: due.length,
    overdue: due.filter((d) => d.bucket === "overdue").length,
    lastStudied: studied.get(subject.id) ?? null,
    topics,
    next: nextFor(ctx, subject, topics, due),
  };
}

/** Every subject's learning record, worked out once for the same records and day. */
export function learningSummary(ctx: ContextSnapshot): LearningSummary {
  const r = ctx.records;
  return memo("learning", [ctx.phase === "loading" ? LOADING : READY, r.subjects, r.journal, r.revisions, dayKey(ctx.day.today), ctx.features.focus ? FOCUS_ON : FOCUS_OFF, ctx.availability ? availabilityKey(ctx.availability.minutes) : NO_AVAILABILITY, provenanceKey(ctx.sync.provenance)], () => {
    const work = revisionWorkload(ctx);
    if (ctx.phase === "loading") return blankSummary("loading", ctx);
    if (!r.subjects.length) return blankSummary("noSubjects", ctx);
    const ix = indexes(ctx);
    const studied = lastStudiedBy(ctx);
    const subjects = r.subjects.map((s, i) => subjectLearningOf(ctx, s, i, ix, studied));
    const eligible = subjects.reduce((n, s) => n + s.eligible, 0);
    const completed = subjects.reduce((n, s) => n + s.completed, 0);
    const revised = subjects.reduce((n, s) => n + s.topics.filter((t) => t.passes.days.length > 0 || t.passes.undated > 0).length, 0);
    return {
      status: eligible ? "ready" : "noTopics",
      subjects,
      totals: {
        eligible,
        completed,
        coverage: ratio(completed, eligible, COVERAGE_BASIS, NO_SYLLABUS),
        revisionCoverage: ratio(revised, eligible, REVISION_BASIS, NO_SYLLABUS),
        due: work.due.length,
        overdue: work.overdue,
      },
      unlinkedRevisions: work.unlinked.length,
      revisionItems: work.due.length + work.upcoming.length,
      provenance: ctx.sync.provenance,
    };
  });
}

/** One subject, or null when it isn't in the syllabus. */
export function subjectLearning(ctx: ContextSnapshot, subjectId: string): SubjectLearning | null {
  return learningSummary(ctx).subjects.find((s) => s.subjectId === subjectId) ?? null;
}

const LOADING = {};
const READY = {};
const FOCUS_ON = {};
const FOCUS_OFF = {};
const NO_AVAILABILITY = {};
const availabilityKeys = new Map<number, object>();
function availabilityKey(minutes: number): object {
  let k = availabilityKeys.get(minutes);
  if (!k) availabilityKeys.set(minutes, (k = {}));
  return k;
}
const provenanceKeys = new Map<string, object>();
function provenanceKey(p: string): object {
  let k = provenanceKeys.get(p);
  if (!k) provenanceKeys.set(p, (k = {}));
  return k;
}

function blankSummary(status: LearningSummary["status"], ctx: ContextSnapshot): LearningSummary {
  const none: Measure = { status: "unavailable", reason: status === "loading" ? "Your records are still loading." : NO_SYLLABUS };
  return { status, subjects: [], totals: { eligible: 0, completed: 0, coverage: none, revisionCoverage: none, due: 0, overdue: 0 }, unlinkedRevisions: status === "loading" ? 0 : revisionWorkload(ctx).unlinked.length, revisionItems: 0, provenance: ctx.sync.provenance };
}
