import type { ISODate } from "@/lib/types";
import { readingOn } from "@/lib/daily-capture";
import { bucketRevisions } from "@/lib/revision";
import { isCarried, weeklyTargets, type WeeklyTargetIntent } from "@/lib/roadmap";
import { completedTopicsOf, customTopicId, normName } from "@/lib/topics";
import { isPaused } from "@/lib/habit-engine";
import { applyJournalParams, applyLifeParams, lifeValue, sameRows, studyRowsOf, subjectMinutes } from "../actions/apply";
import { formatAmount, formatValue } from "../format";
import { hashText, stableId } from "../hash";
import { fieldById } from "../registry";
import type { ActionParams, ActionType, CanonicalUnit, ClarificationOption, EchoRequest, IntentMode, MappedChange, Value } from "../types";
import { blankItem, type VirtualState, type WorkItem } from "./work";
import { isManualGoal, takesManualCheckin } from "../context";
import { handlerOf } from "../modules";
import { shownText } from "../modules/kit";
import type { BookRead, CARef, JournalEntry, MockRef } from "@/lib/types";
import { formatDate, weekday } from "@/lib/utils";

/** "Tue 01 Dec 2026": a day in a choice the student reads, as the review shows dates. */
const dayText = (iso: ISODate) => `${weekday(iso)} ${formatDate(iso)}`;

/* ════════════════════════════════════════════════════════════════
   THE RECONCILIATION AGENT
   Measures each change against the record as it stands (with the
   request's earlier changes applied) and decides what it does:

     existing 180 min, "two more hours"        → increment, 300
     existing 180 min, "make my total 2 hours" → replace, 120, and the
                                                  reduction is flagged
     nothing yet, "two hours of Polity"         → create, 120
     existing 120, "two hours of Polity"        → already recorded
     existing 180, "two hours of Polity"        → add or set? it asks

   It never deletes, never overwrites silently, and never merges two
   rows into one: a total over several rows for one subject is left
   for the journal, where the rows can be seen.
   ════════════════════════════════════════════════════════════════ */

const EPSILON = 0.01;

const num = (value: number, unit: CanonicalUnit): Value => ({ kind: "number", value: Math.round(value * 1e6) / 1e6, unit });
const same = (a: number, b: number) => Math.abs(a - b) < EPSILON;

function modeOptions(key: string, existing: number, amount: number, unit: CanonicalUnit): ClarificationOption[] {
  return [
    { id: `${key}:mode:add`, label: `Add ${formatAmount(amount, unit)} to the ${formatAmount(existing, unit)} already recorded (${formatAmount(existing + amount, unit)})`, choice: { kind: "mode", mode: "add" } },
    { id: `${key}:mode:set`, label: `Make it ${formatAmount(amount, unit)} in total (it is ${formatAmount(existing, unit)} now)`, choice: { kind: "mode", mode: "set" } },
  ];
}

interface Amounts {
  item: WorkItem;
  key: string;
  existing: number | null;
  amount: number;
  unit: CanonicalUnit;
  mode: IntentMode;
  /** Only one value is kept (weight): adding makes no sense. */
  setOnly?: boolean;
  /** Rows a set would have to replace (study); more than one can't be replaced safely. */
  rows?: number;
}

/** The add / set / unspecified decision, shared by every amount. */
function decide(a: Amounts): { proposed: number; mode: "add" | "set" } | null {
  const { item, existing, amount, unit } = a;
  const has = existing !== null && (a.rows === undefined || a.rows > 0);
  const base = existing ?? 0;
  let mode: "add" | "set";
  if (a.mode === "add") {
    if (a.setOnly) {
      item.state = "invalid";
      item.reasons.push("operation_not_allowed");
      return null;
    }
    mode = "add";
  } else if (a.mode === "set" || a.setOnly) mode = "set";
  else if (!has) mode = "set";
  else if (same(base, amount)) {
    item.state = "noop";
    item.reasons.push("already_recorded");
    item.existing = num(base, unit);
    item.proposed = num(base, unit);
    return null;
  } else {
    item.state = "ambiguous";
    item.reasons.push("ambiguous_add_or_set");
    item.options.push(...modeOptions(a.key, base, amount, unit));
    item.existing = num(base, unit);
    return null;
  }
  const proposed = mode === "add" ? base + amount : amount;
  item.existing = has ? num(base, unit) : null;
  item.proposed = num(proposed, unit);
  item.delta = num(proposed - base, unit);
  if (has && same(base, proposed)) {
    item.state = "noop";
    item.reasons.push("already_recorded");
    return null;
  }
  item.operation = !has ? "create" : mode === "add" ? "increment" : "replace";
  if (has && proposed < base) item.warnings.push("reduces_existing_value");
  return { proposed, mode };
}

function dateOf(c: MappedChange): ISODate | null {
  return c.date?.kind === "date" ? c.date.date : null;
}

function downstreamOf(fieldId: string) {
  const f = fieldById(fieldId);
  return (f?.downstream ?? []).map((effect) => ({ module: f!.module, effect }));
}

const ACTION_OF: Record<string, ActionType> = {
  journal: "journal.day.apply",
  life: "life.day.apply",
};

/**
 * What one change does to the records as they would be. Pure with
 * respect to `virtual`: nothing is committed here.
 */
export function reconcile(change: MappedChange, virtual: VirtualState, request: EchoRequest): WorkItem {
  const item = blankItem(change);
  item.downstream = downstreamOf(change.fieldId);
  const date = dateOf(change);
  const t = change.target;
  const blocked = change.issues.length > 0;
  const ctx = virtual.ctx;

  switch (t.kind) {
    case "journal.study": {
      item.action = ACTION_OF.journal;
      item.unit = "minute";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      if (!t.subjectId) return item;
      item.scopes = [`journal:${date}|study:${t.subjectId}`];
      const draft = virtual.journalDay(date);
      const { minutes, rows } = subjectMinutes(draft, t.subjectId);
      item.existing = rows ? num(minutes, "minute") : null;
      if (blocked || change.value === null) return item;
      if (change.mode === "set" && rows > 1) {
        item.state = "invalid";
        item.reasons.push("multiple_rows_for_subject");
        return item;
      }
      const d = decide({ item, key: change.key, existing: rows ? minutes : null, amount: change.value, unit: "minute", mode: change.mode, rows });
      if (!d) return item;
      if (d.mode === "set" && rows > 1) {
        item.state = "invalid";
        item.reasons.push("multiple_rows_for_subject");
        return item;
      }
      const rowMode = !rows ? "new-row" : d.mode === "add" ? "append-row" : "replace-row";
      item.params = { action: "journal.day.apply", date, studyMinutes: { subjectId: t.subjectId, minutes: rowMode === "replace-row" ? d.proposed : rowMode === "append-row" ? change.value : d.proposed, mode: rowMode } };
      return item;
    }

    case "journal.correct": {
      item.action = ACTION_OF.journal;
      item.operation = "correct";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      const { fromSubjectId: from, toSubjectId: to } = t;
      const label = (id: string) => ctx.entities("subject").find((s) => s.id === id)?.label ?? id;
      if (from) item.existing = { kind: "ref", id: from, label: label(from) };
      if (to) item.proposed = { kind: "ref", id: to, label: label(to) };
      if (blocked || !from || !to) return item;
      item.scopes = [`journal:${date}|study:${from}`, `journal:${date}|study:${to}`];
      const draft = virtual.journalDay(date);
      if (from === to) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (!subjectMinutes(draft, from).rows) {
        item.state = "invalid";
        item.reasons.push("correction_target_missing");
        return item;
      }
      if (subjectMinutes(draft, to).rows) {
        item.state = "conflicting";
        item.reasons.push("correction_conflict");
        return item;
      }
      item.params = { action: "journal.day.apply", date, correction: { fromSubjectId: from, toSubjectId: to } };
      return item;
    }

    case "journal.rows": {
      // ECHO CONTINUITY · ONE ECHO: a correction or an undo of study Echo saved: the subject's rows set exactly.
      item.action = ACTION_OF.journal;
      item.unit = "minute";
      item.operation = "replace";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      item.scopes = [`journal:${date}|study:${t.subjectId}`];
      const draft = virtual.journalDay(date);
      const now = studyRowsOf(draft, t.subjectId);
      const minutesOf = (rows: readonly { hours: number }[]) => rows.reduce((n, r) => n + r.hours * 60, 0);
      item.existing = now.length ? num(minutesOf(now), "minute") : null;
      item.proposed = num(minutesOf(t.rows), "minute");
      item.delta = num(minutesOf(t.rows) - minutesOf(now), "minute");
      if (blocked) return item;
      if (sameRows(now, t.rows)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (minutesOf(t.rows) < minutesOf(now)) item.warnings.push("reduces_existing_value");
      item.params = { action: "journal.day.apply", date, studyRows: { subjectId: t.subjectId, rows: t.rows.map((r) => ({ hours: r.hours, ...(r.topics?.length ? { topics: [...r.topics] } : {}) })) } };
      return item;
    }

    case "journal.topic": {
      item.action = ACTION_OF.journal;
      item.operation = "append";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      // PROJECT NEXUS: a topic the subject doesn't have yet, added and completed in the one journal save
      // (saveJournalEntry adds it under its deterministic id, credits it and queues its first revision),
      // so a failed save can never leave a completion without its topic, or a topic with a half-made day.
      if (!t.topicId && t.subjectId && t.newName) {
        const subject = ctx.records.subjects.find((s) => s.id === t.subjectId);
        const label = subject?.name ?? "the subject";
        const creating = change.clarified.some((c) => c.kind === "value" && c.name === "create" && c.value === "topic");
        if (!creating) {
          item.options.push({ id: `${change.key}:create:topic`, label: `Add “${t.newName}” to ${label} and mark it completed`, choice: { kind: "value", name: "create", value: "topic" } });
          // Nothing close in the subject: say what it is plainly, instead of "that doesn't match anything".
          if (item.reasons.includes("unknown_entity")) item.reasons = item.reasons.filter((r) => r !== "unknown_entity");
          if (!item.reasons.length) {
            item.state = "needs_info";
            item.reasons.push("topic_not_in_syllabus");
          }
          return item;
        }
        if (!subject) {
          item.state = "invalid";
          item.reasons.push("entity_missing");
          return item;
        }
        const name = t.newName.trim().replace(/\s+/g, " ");
        const existing = subject.topics.find((x) => normName(x.name) === normName(name));
        const topicId = existing?.id ?? customTopicId(subject.id, name);
        item.scopes = [`journal:${date}|topic:${topicId}`];
        item.proposed = { kind: "ref", id: topicId, label: existing?.name ?? name };
        const draft = virtual.journalDay(date);
        if ((draft?.completedTopics ?? []).some((c) => c.topicId === topicId || (!c.topicId && c.subjectId === subject.id && normName(c.name) === normName(name)))) {
          item.state = "noop";
          item.reasons.push("already_recorded");
          return item;
        }
        if (existing) {
          // Added on another device meanwhile: it's that topic now, completed as any other.
          item.params = { action: "journal.day.apply", date, topic: { subjectId: subject.id, topicId: existing.id, name: existing.name } };
          return item;
        }
        item.operation = "create";
        item.downstream.unshift({ module: "subjects", effect: "topic_added" });
        item.params = { action: "journal.day.apply", date, topic: { subjectId: subject.id, topicId, name, create: true } };
        return item;
      }
      if (blocked || !t.topicId || !t.subjectId || !t.name) return item;
      item.scopes = [`journal:${date}|topic:${t.topicId}`];
      item.proposed = { kind: "ref", id: t.topicId, label: t.name };
      const draft = virtual.journalDay(date);
      if ((draft?.completedTopics ?? []).some((c) => c.topicId === t.topicId)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (ctx.records.journal.some((j) => j.date !== date && completedTopicsOf(j).some((c) => c.topicId === t.topicId))) item.warnings.push("topic_completed_before");
      item.params = { action: "journal.day.apply", date, topic: { subjectId: t.subjectId, topicId: t.topicId, name: t.name } };
      return item;
    }

    case "journal.revision": {
      item.action = ACTION_OF.journal;
      item.operation = "append";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      if (blocked || !t.name) return item;
      const name = t.name;
      const queue = ctx.records.revisions.filter((r) => (t.topicId && r.topicId === t.topicId) || (r.subjectId === t.subjectId && normName(r.topic) === normName(name)));
      const freehand = change.clarified.some((c) => c.kind === "freehand_revision");
      const draft = virtual.journalDay(date);
      const sessions = draft?.revisionSessions ?? [];
      item.scopes = [`journal:${date}|revision:${t.topicId ?? normName(name)}`];
      item.proposed = { kind: "ref", id: t.topicId ?? normName(name), label: name };
      const linked = queue[0];
      if (linked && !freehand) {
        if (linked.lastRevised === date || linked.passes?.includes(date) || sessions.some((s) => s.revisionItemId === linked.id)) {
          item.state = "noop";
          item.reasons.push("already_recorded");
          return item;
        }
        const b = bucketRevisions([linked], date);
        // PROJECT NEXUS: revised before its day, it's either an extra revision (the schedule stays) or the
        // revision itself, early (the schedule moves on from today). Both are offered; neither is assumed.
        const advance = change.clarified.some((c) => c.kind === "value" && c.name === "advance" && c.value === "yes");
        if (!b.overdue.length && !b.dueToday.length && !advance) {
          item.state = "needs_info";
          item.reasons.push("revision_not_due");
          item.options.push({ id: `${change.key}:freehand`, label: `An extra revision: keep its schedule (next due ${dayText(linked.nextDue)})`, choice: { kind: "freehand_revision" } });
          item.options.push({ id: `${change.key}:advance`, label: `Its revision, done early: move its schedule on from ${dayText(date)}`, choice: { kind: "value", name: "advance", value: "yes" } });
          return item;
        }
        item.downstream.push({ module: "revision", effect: "revision_advanced" });
        item.params = { action: "journal.day.apply", date, revision: { revisionItemId: linked.id, subjectId: t.subjectId ?? linked.subjectId, topic: linked.topic, recalled: t.recalled } };
        return item;
      }
      if (sessions.some((s) => !s.revisionItemId && normName(s.topic) === normName(name))) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (!linked) item.warnings.push("not_on_revision_queue");
      item.params = { action: "journal.day.apply", date, revision: { revisionItemId: null, subjectId: t.subjectId, topic: name, recalled: t.recalled } };
      item.downstream = item.downstream.filter((d) => d.effect !== "revision_advanced");
      return item;
    }

    case "journal.rating": {
      item.action = ACTION_OF.journal;
      item.unit = "rating";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      item.scopes = [`journal:${date}|rating:${t.key}`];
      const draft = virtual.journalDay(date);
      const current = draft ? Number(draft[t.key]) : null;
      item.existing = current !== null ? num(current, "rating") : null;
      if (blocked || change.value === null) return item;
      item.proposed = num(change.value, "rating");
      if (current !== null && current === change.value) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.operation = draft ? "replace" : "create";
      item.params = { action: "journal.day.apply", date, rating: { key: t.key, value: change.value } };
      return item;
    }

    case "life.metric":
    case "life.exerciseType":
    case "life.sleep": {
      item.action = ACTION_OF.life;
      if (!date) return item;
      item.recordKey = item.writeGroup = `life:${date}`;
      if (!ctx.health) return item;
      const draft = virtual.lifeDraft(date);
      if (t.kind === "life.exerciseType") {
        item.scopes = [`life:${date}|exerciseType`];
        item.existing = draft.exerciseType ? { kind: "ref", id: draft.exerciseType, label: draft.exerciseType } : null;
        item.proposed = { kind: "ref", id: t.exerciseType, label: t.exerciseType };
        if (draft.exerciseType === t.exerciseType) {
          item.state = "noop";
          item.reasons.push("already_recorded");
          return item;
        }
        item.operation = draft.exerciseType ? "replace" : "create";
        item.params = { action: "life.day.apply", date, exerciseType: t.exerciseType };
        return item;
      }
      if (t.kind === "life.metric") {
        const field = fieldById(change.fieldId);
        const unit = (field?.units?.canonical ?? "count") as CanonicalUnit;
        item.unit = unit;
        item.scopes = [`life:${date}|${t.key}`];
        const raw = draft.numbers[t.key];
        const existing = raw === "" ? null : lifeValue({ [t.key]: Number(raw) }, t.key);
        item.existing = existing !== null ? num(existing, unit) : null;
        if (blocked || change.value === null) return item;
        const d = decide({ item, key: change.key, existing, amount: change.value, unit, mode: change.mode, setOnly: t.key === "weightKg" });
        if (!d) return item;
        item.params = { action: "life.day.apply", date, key: t.key, value: d.proposed, ...(t.exerciseType && draft.exerciseType !== t.exerciseType ? { exerciseType: t.exerciseType } : {}) };
        return item;
      }
      // A night.
      item.scopes = [`life:${date}|night`];
      const reported = draft.numbers.sleepHours === "" ? null : Number(draft.numbers.sleepHours) * 60;
      const before: Value = { kind: "night", bedtime: draft.bedtime || null, wakeTime: draft.wakeTime || null, hoursMinutes: reported, quality: draft.sleepQuality ?? null };
      const had = Boolean(before.bedtime || before.wakeTime || before.hoursMinutes !== null || before.quality !== null);
      item.existing = had ? before : null;
      const after: Value = {
        kind: "night",
        bedtime: t.bedtime ?? before.bedtime,
        wakeTime: t.wakeTime ?? before.wakeTime,
        hoursMinutes: t.hoursMinutes ?? before.hoursMinutes,
        quality: t.quality ?? before.quality,
      };
      item.proposed = after;
      if (blocked) return item;
      if (formatValue(before) === formatValue(after)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.operation = had ? "replace" : "create";
      item.params = { action: "life.day.apply", date, night: { bedtime: t.bedtime, wakeTime: t.wakeTime, hoursMinutes: t.hoursMinutes, quality: t.quality } };
      return item;
    }

    case "roadmap.item": {
      item.action = "roadmap.target.complete";
      item.operation = "complete";
      if (!date || !t.planId || !t.itemId || blocked) return item;
      item.recordKey = `plan:${t.planId}`;
      item.writeGroup = `roadmap:${date}`;
      item.scopes = [`plan:${t.planId}|item:${t.itemId}`];
      const plan = ctx.records.plans.find((p) => p.id === t.planId);
      const planItem = plan?.items?.find((i) => i.id === t.itemId);
      if (!plan || !planItem) {
        item.state = "invalid";
        item.reasons.push("entity_missing");
        return item;
      }
      item.existing = { kind: "flag", value: planItem.status === "completed" };
      item.proposed = { kind: "flag", value: true };
      if (virtual.completedItems.has(planItem.id)) {
        item.state = "duplicate";
        item.reasons.push("duplicate_in_request");
        return item;
      }
      if (planItem.status === "completed") {
        item.state = "noop";
        item.reasons.push("already_completed");
        return item;
      }
      const listed = weeklyTargets(ctx.records.plans, date).some((g) => g.items.some((i) => i.id === planItem.id));
      if (date < plan.start || date > plan.end) {
        item.state = "invalid";
        item.reasons.push("date_outside_plan");
        return item;
      }
      if (!listed || planItem.status === "deferred" || isCarried(ctx.records.plans, planItem)) {
        item.state = "invalid";
        item.reasons.push("plan_item_not_completable");
        return item;
      }
      const intent: WeeklyTargetIntent = {
        planId: plan.id,
        itemId: planItem.id,
        expectedStatus: planItem.status,
        expectedTitle: planItem.title,
        expectedTargetDate: planItem.targetDate,
        expectedCompletedAt: planItem.completedAt,
        complete: true,
      };
      item.params = { action: "roadmap.target.complete", date, intent };
      return item;
    }

    case "goal.reading": {
      item.action = "goal.reading.log";
      if (!date || !t.goalId) return item;
      item.recordKey = item.writeGroup = `goal:${t.goalId}`;
      item.scopes = [`goal:${t.goalId}|reading:${date}`];
      const goal = ctx.records.goals.find((g) => g.id === t.goalId);
      if (!goal) return item;
      // A measured goal reads its figure from the records it names.
      if (!isManualGoal(goal)) {
        item.state = "invalid";
        item.reasons.push("measured_goal_not_writable");
        return item;
      }
      const unit: CanonicalUnit = "count";
      item.unit = unit;
      const reading = readingOn(goal, date);
      const known = virtual.goalValues.get(`${goal.id}|${date}`);
      const has = known !== undefined || (goal.progressLog?.length ?? 0) > 0 || (goal.current ?? 0) > 0;
      const existing = known ?? reading.value;
      if (blocked || change.value === null) {
        item.existing = has ? num(existing, unit) : null;
        return item;
      }
      const d = decide({ item, key: change.key, existing: has ? existing : null, amount: change.value, unit, mode: change.mode });
      if (!d) return item;
      item.params = { action: "goal.reading.log", goalId: goal.id, date, value: d.proposed };
      return item;
    }

    case "goal.milestone": {
      item.action = "goal.milestone.complete";
      item.operation = "complete";
      if (!date || !t.goalId || !t.milestoneId || blocked) return item;
      item.recordKey = item.writeGroup = `goal:${t.goalId}`;
      item.scopes = [`goal:${t.goalId}|milestone:${t.milestoneId}`];
      const goal = ctx.records.goals.find((g) => g.id === t.goalId);
      const m = goal?.milestones?.find((x) => x.id === t.milestoneId);
      if (!goal || !m) {
        item.state = "invalid";
        item.reasons.push("entity_missing");
        return item;
      }
      item.existing = { kind: "flag", value: Boolean(m.doneOn) };
      item.proposed = { kind: "flag", value: true };
      if (m.doneOn || virtual.milestones.has(m.id)) {
        item.state = m.doneOn ? "noop" : "duplicate";
        item.reasons.push(m.doneOn ? "already_completed" : "duplicate_in_request");
        return item;
      }
      item.params = { action: "goal.milestone.complete", goalId: goal.id, milestoneId: m.id, date };
      return item;
    }

    case "habit.checkin": {
      item.action = "habit.checkin.set";
      item.operation = "check";
      if (!date || !t.habitId || blocked) return item;
      item.recordKey = `habit:${t.habitId}`;
      item.writeGroup = `habits:${date}`;
      item.scopes = [`habit:${t.habitId}|${date}`];
      const habit = ctx.records.habits.find((h) => h.id === t.habitId);
      if (!habit) {
        item.state = "invalid";
        item.reasons.push("entity_missing");
        return item;
      }
      // A connected habit fills in from its records; a tick by hand would be noise (even one picked in a clarification).
      if (!takesManualCheckin(habit)) {
        item.state = "invalid";
        item.reasons.push("automatic_habit_not_writable");
        return item;
      }
      item.existing = { kind: "flag", value: habit.log?.[date] === true };
      item.proposed = { kind: "flag", value: true };
      if (habit.archived || isPaused(habit, date)) {
        item.state = "invalid";
        item.reasons.push("habit_not_active");
        return item;
      }
      if (habit.log?.[date] === true || virtual.habits.has(`${habit.id}|${date}`)) {
        item.state = habit.log?.[date] === true ? "noop" : "duplicate";
        item.reasons.push(habit.log?.[date] === true ? "already_recorded" : "duplicate_in_request");
        return item;
      }
      item.params = { action: "habit.checkin.set", habitId: habit.id, date };
      return item;
    }

    case "book.page": {
      item.action = "book.progress.set";
      item.unit = "page";
      if (!t.bookId) return item;
      item.recordKey = item.writeGroup = `book:${t.bookId}`;
      item.scopes = [`book:${t.bookId}`];
      const book = ctx.records.books.find((b) => b.id === t.bookId);
      if (!book) return item;
      const existing = virtual.bookPages.get(book.id) ?? book.currentPage ?? 0;
      item.existing = num(existing, "page");
      if (blocked || change.value === null) return item;
      const d = decide({ item, key: change.key, existing, amount: change.value, unit: "page", mode: change.mode === "unspecified" ? "set" : change.mode });
      if (!d) return item;
      if (d.proposed === book.totalPages && !item.warnings.includes("book_will_complete")) item.warnings.push("book_will_complete");
      item.params = { action: "book.progress.set", bookId: book.id, page: d.proposed };
      return item;
    }

    case "diary.entry": {
      item.action = "diary.entry.create";
      item.operation = "create";
      if (!date) return item;
      const text = change.text ?? "";
      const digest = hashText(text);
      const entryId = stableId("rf_echo", { accountId: request.scope.accountId, requestId: request.requestId, key: change.key, digest });
      item.recordKey = item.writeGroup = `diary:${entryId}`;
      item.scopes = [`diary:${entryId}`];
      item.proposed = { kind: "text", length: text.length, digest };
      if (blocked || !text) return item;
      // A title the person gave ("titled A Productive Day") is kept with the entry, as the diary's editor keeps one.
      item.params = { action: "diary.entry.create", entryId, date, content: text, ...(t.title ? { title: t.title } : {}) };
      return item;
    }

    /* ── Phase 03 ─────────────────────────────────────────── */

    case "journal.text": {
      item.action = ACTION_OF.journal;
      item.operation = "append";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      item.scopes = [`journal:${date}|${t.field}`];
      const draft = virtual.journalDay(date);
      const values = t.values.map((v) => v.trim()).filter(Boolean);
      if (blocked || !values.length) return item;
      if (values.some((v) => v.length > JOURNAL_TEXT_MAX)) {
        item.state = "invalid";
        item.reasons.push("text_too_long");
        return item;
      }
      item.operation = draft ? "append" : "create";
      if (t.field === "highlights" || t.field === "reflection") {
        const before = (draft?.[t.field] ?? "").trim();
        const text = values.join(" ");
        item.existing = before ? shownText(before) : null;
        if (before.split(/\n+/).some((line) => line.trim() === text)) {
          item.state = "noop";
          item.reasons.push("already_recorded");
          item.proposed = item.existing;
          return item;
        }
        const after = before ? `${before}\n${text}` : text;
        if (after.length > JOURNAL_TEXT_MAX) {
          item.state = "invalid";
          item.reasons.push("text_too_long");
          return item;
        }
        if (before) item.warnings.push("appends_to_existing_text");
        item.proposed = shownText(after);
        item.params = { action: "journal.day.apply", date, text: { field: t.field, values: [text] } };
        return item;
      }
      const list = ((draft?.[t.field] as string[] | undefined) ?? []).filter((x) => typeof x === "string");
      const have = new Set(list.map((x) => (t.field === "tags" ? x.trim().toLowerCase() : x.trim())));
      const add: string[] = [];
      for (const v of values) {
        const k = t.field === "tags" ? v.toLowerCase() : v;
        if (!have.has(k)) {
          have.add(k);
          add.push(v);
        }
      }
      item.existing = list.length ? { kind: "list", items: list } : null;
      item.proposed = { kind: "list", items: [...list, ...add] };
      if (!add.length) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.params = { action: "journal.day.apply", date, text: { field: t.field, values: add } };
      return item;
    }

    case "journal.link": {
      item.action = ACTION_OF.journal;
      item.operation = "append";
      if (!date) return item;
      item.recordKey = item.writeGroup = `journal:${date}`;
      if (blocked || !t.refId) return item;
      item.scopes = [`journal:${date}|${t.field}:${t.refId}`];
      const draft = virtual.journalDay(date);
      const link = linkRef(t.field, t.refId, ctx.records);
      if (!link) {
        item.state = "invalid";
        item.reasons.push("entity_missing");
        return item;
      }
      const label = link.field === "booksStudied" ? link.ref.title : link.field === "mocksAttempted" ? link.ref.name : link.ref.title;
      item.proposed = { kind: "ref", id: t.refId, label };
      if (linkedAlready(draft, link)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.operation = draft ? "append" : "create";
      item.params = { action: "journal.day.apply", date, link };
      return item;
    }

    case "life.note": {
      item.action = ACTION_OF.life;
      item.operation = "append";
      if (!date) return item;
      item.recordKey = item.writeGroup = `life:${date}`;
      item.scopes = [`life:${date}|note`];
      // The note is part of the day's readings: without them it can't be added to safely.
      if (!ctx.health) return item;
      const text = t.text.trim();
      if (blocked || !text) return item;
      const draft = virtual.lifeDraft(date);
      const before = draft.note.trim();
      item.existing = before ? shownText(before) : null;
      if (before === text || before.split("; ").includes(text)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        item.proposed = item.existing;
        return item;
      }
      // The Life Dashboard keeps one line; another note joins it.
      const after = before ? `${before}; ${text}` : text;
      item.proposed = shownText(after);
      if (after.length > LIFE_NOTE_MAX) {
        item.state = "invalid";
        item.reasons.push("text_too_long");
        return item;
      }
      if (before) item.warnings.push("appends_to_existing_text");
      item.operation = virtual.lifeStored(date) ? "append" : "create";
      item.params = { action: "life.day.apply", date, note: after };
      return item;
    }

    case "module": {
      // Phase 03 modules: each action's own handler (src/lib/echo/modules).
      const handler = handlerOf(t.action);
      const out = handler.reconcile(change, t.data as never, virtual, request);
      if (!out.downstream.length) out.downstream = downstreamOf(change.fieldId);
      return out;
    }
  }
  return item;
}

/** Longest a journal list item or text may be (the journal's text areas have no limit of their own). */
const JOURNAL_TEXT_MAX = 2000;
/** The Life Dashboard keeps a day's note to one line of this length (entryFromDraft). */
const LIFE_NOTE_MAX = 280;

type JournalLink = NonNullable<Extract<ActionParams, { action: "journal.day.apply" }>["link"]>;

/** A book, mock or current-affairs item as the journal links one to a day. */
function linkRef(field: "booksStudied" | "mocksAttempted" | "currentAffairs", id: string, records: VirtualState["ctx"]["records"]): JournalLink | null {
  if (field === "booksStudied") {
    const b = records.books.find((x) => x.id === id);
    return b ? { field, ref: { bookId: b.id, title: b.title } satisfies BookRead } : null;
  }
  if (field === "mocksAttempted") {
    const m = records.mocks.find((x) => x.id === id);
    return m ? { field, ref: { mockId: m.id, name: m.name, score: m.score, max: m.max } satisfies MockRef } : null;
  }
  const c = records.currentAffairs.find((x) => x.id === id);
  return c ? { field, ref: { caId: c.id, title: c.title, ...(c.source ? { source: c.source } : {}) } satisfies CARef } : null;
}

function linkedAlready(day: JournalEntry | null, link: JournalLink): boolean {
  if (!day) return false;
  if (link.field === "booksStudied") return (day.booksStudied ?? []).some((b) => b.bookId === link.ref.bookId || normName(b.title) === normName(link.ref.title));
  if (link.field === "mocksAttempted") return (day.mocksAttempted ?? []).some((m) => m.mockId === link.ref.mockId || normName(m.name) === normName(link.ref.name));
  return (day.currentAffairs ?? []).some((c) => c.caId === link.ref.caId || normName(c.title) === normName(link.ref.title));
}

/** Adds a valid change to the virtual records, so later changes build on it. */
export function commitToVirtual(item: WorkItem, virtual: VirtualState): void {
  const p = item.params as ActionParams;
  switch (p.action) {
    case "journal.day.apply":
      virtual.setJournal(p.date, applyJournalParams(virtual.journalDraft(p.date), p));
      break;
    case "life.day.apply":
      virtual.setLife(p.date, applyLifeParams(virtual.lifeDraft(p.date), p));
      break;
    case "roadmap.target.complete":
      virtual.completedItems.add(p.intent.itemId);
      break;
    case "goal.reading.log":
      virtual.goalValues.set(`${p.goalId}|${p.date}`, p.value);
      break;
    case "goal.milestone.complete":
      virtual.milestones.add(p.milestoneId);
      break;
    case "habit.checkin.set":
      virtual.habits.add(`${p.habitId}|${p.date}`);
      break;
    case "book.progress.set":
      virtual.bookPages.set(p.bookId, p.page);
      break;
    case "diary.entry.create":
      break;
    default:
      // Phase 03 module actions keep their own virtual records.
      handlerOf(p.action).commit?.(p as never, virtual);
      break;
  }
  virtual.commit(item);
}
