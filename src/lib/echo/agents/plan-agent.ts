import type { EchoContext } from "../context";
import { ECHO_LIMITS } from "../config";
import { sameRows, studyRowsOf } from "../actions/apply";
import type { ClauseIntent, ClauseTrace, EntityCandidate, EntityKind, EntityResolution, EntityRole, IntentCategory, IntentKind, IntentMode, MappedChange, ModuleData, ModuleId, PlannedOperation, ReasonCode, Span } from "../types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — a reviewed plan, as changes
   A plan the person accepted (lib/continuity/planner.ts) asks for
   changes Echo already makes from words: a Roadmap activity, a date
   for one, a revision's next due day, a goal's target or deadline,
   this week's plan. Here each becomes the same mapped change the
   Field Mapping Agent makes from a clause, so it then goes through
   the same reconciliation, validation, confirmation, approval,
   execution and read-back. Nothing here writes, and no word is read:
   the plan already says exactly what it means.

   Each operation carries the record as the plan saw it. A record that
   looks different now (another device moved it, it was completed,
   the goal was edited) is left out with `changed_since_plan`: the
   plan is made again, never applied over the newer change.
   ════════════════════════════════════════════════════════════════ */

const SHAPE: Record<PlannedOperation["kind"], { intent: IntentKind; mode: IntentMode; category: IntentCategory; module: ModuleId }> = {
  "roadmap.plan.create": { intent: "plan.create", mode: "unspecified", category: "create", module: "roadmap" },
  "roadmap.item.create": { intent: "planItem.create", mode: "unspecified", category: "create", module: "roadmap" },
  "roadmap.item.update": { intent: "planItem.update", mode: "set", category: "update", module: "roadmap" },
  "revision.item.reschedule": { intent: "revision.schedule", mode: "set", category: "update", module: "revision" },
  "goal.update": { intent: "goal.update", mode: "set", category: "update", module: "goals" },
  "journal.study.rows": { intent: "study.log", mode: "set", category: "update", module: "journal" },
};

const isRow = (r: unknown): boolean => {
  const x = r as { hours?: unknown; topics?: unknown } | null;
  return Boolean(x) && typeof x!.hours === "number" && Number.isFinite(x!.hours) && x!.hours > 0 && x!.hours <= 24 && (x!.topics === undefined || (Array.isArray(x!.topics) && x!.topics.length <= 20 && x!.topics.every((t) => typeof t === "string" && t.length <= 200)));
};
const isRows = (v: unknown): boolean => Array.isArray(v) && v.length <= 12 && v.every(isRow);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: unknown): v is string => typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;
const isWords = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 300;

/** Whether a request's planned operations are well formed. None means fine. */
export function plannedProblems(ops: unknown): string[] {
  if (ops === undefined) return [];
  if (!Array.isArray(ops) || !ops.length) return ["planned_empty"];
  if (ops.length > ECHO_LIMITS.maxProposals) return ["planned_too_many"];
  const problems: string[] = [];
  ops.forEach((raw, i) => {
    const op = raw as Partial<PlannedOperation> & Record<string, unknown>;
    const bad = (what: string) => problems.push(`${i}:${what}`);
    if (!op || typeof op !== "object" || !op.kind || !(op.kind in SHAPE)) return bad("kind");
    if (!isWords(op.words)) bad("words");
    switch (op.kind) {
      case "roadmap.plan.create":
        if (op.level !== "week" || !isDay(op.at)) bad("plan");
        break;
      case "roadmap.item.create":
        if (!isId(op.planId) || typeof op.title !== "string" || !op.title.trim() || op.title.length > 200) bad("item");
        if (op.targetDate !== undefined && !isDay(op.targetDate)) bad("date");
        if (op.subjectId !== undefined && !isId(op.subjectId)) bad("subject");
        break;
      case "roadmap.item.update": {
        const e = op.expected as { title?: unknown; status?: unknown; targetDate?: unknown } | undefined;
        if (!isId(op.planId) || !isId(op.itemId)) bad("ids");
        if ((op.targetDate === undefined) === (op.status === undefined)) bad("one_change");
        if (op.targetDate !== undefined && !isDay(op.targetDate)) bad("date");
        if (!e || typeof e.title !== "string" || typeof e.status !== "string" || (e.targetDate !== undefined && !isDay(e.targetDate))) bad("expected");
        break;
      }
      case "revision.item.reschedule":
        if (!isId(op.itemId) || !isDay(op.nextDue) || !isDay(op.expectedNextDue)) bad("revision");
        break;
      case "journal.study.rows":
        if (!isDay(op.date) || !isId(op.subjectId) || !isRows(op.rows) || !isRows(op.expected)) bad("rows");
        break;
      case "goal.update": {
        const e = op.expected as { target?: unknown; deadline?: unknown } | undefined;
        if (!isId(op.goalId)) bad("goal");
        if ((op.target === undefined) === (op.deadline === undefined)) bad("one_change");
        if (op.target !== undefined && !(typeof op.target === "number" && Number.isFinite(op.target) && op.target > 0)) bad("target");
        if (op.deadline !== undefined && !isDay(op.deadline)) bad("deadline");
        if (!e || !(e.target === null || typeof e.target === "number") || !(e.deadline === null || isDay(e.deadline))) bad("expected");
        break;
      }
    }
  });
  return problems;
}

/** The record as it is now, against what the plan saw. */
function changedSincePlan(op: PlannedOperation, ctx: EchoContext): boolean {
  const r = ctx.records;
  switch (op.kind) {
    case "roadmap.item.update": {
      const item = r.plans.find((p) => p.id === op.planId)?.items?.find((i) => i.id === op.itemId);
      if (!item) return false; // gone: the action's own check says so (entity_missing)
      return item.title !== op.expected.title || item.status !== op.expected.status || (item.targetDate ?? null) !== (op.expected.targetDate ?? null);
    }
    case "revision.item.reschedule": {
      const item = r.revisions.find((x) => x.id === op.itemId);
      return Boolean(item && item.nextDue !== op.expectedNextDue);
    }
    case "journal.study.rows": {
      // The subject's rows on the day as the correction or the undo saw them: anything else means the day moved on.
      const day = r.journal.find((e) => e.date === op.date);
      return !sameRows(studyRowsOf(day, op.subjectId), op.expected);
    }
    case "goal.update": {
      const goal = r.goals.find((g) => g.id === op.goalId);
      if (!goal) return false;
      if (op.target !== undefined && (goal.target ?? null) !== op.expected.target) return true;
      if (op.deadline !== undefined && (goal.deadline ?? null) !== op.expected.deadline) return true;
      return goal.status !== "Active";
    }
    default:
      return false;
  }
}

function dataOf(op: Exclude<PlannedOperation, { kind: "journal.study.rows" }>): { action: keyof ModuleData; fieldId: string; data: ModuleData[keyof ModuleData] } {
  switch (op.kind) {
    case "roadmap.plan.create":
      return { action: "roadmap.plan.create", fieldId: "roadmap.plan.period", data: { level: "week", at: op.at, year: null, title: null, focus: null } };
    case "roadmap.item.create":
      return {
        action: "roadmap.item.create",
        fieldId: "roadmap.item.title",
        data: { planId: op.planId, itemKind: "activity", title: op.title.trim(), subjectId: op.subjectId ?? null, targetDate: op.targetDate ?? null, priority: op.priority ?? null },
      };
    case "roadmap.item.update":
      return {
        action: "roadmap.item.update",
        fieldId: op.status ? "roadmap.item.status" : "roadmap.item.targetDate",
        data: { planId: op.planId, itemId: op.itemId, priority: null, targetDate: op.targetDate ?? null, status: op.status ?? null },
      };
    case "revision.item.reschedule":
      return { action: "revision.item.reschedule", fieldId: "revision.item.schedule", data: { itemId: op.itemId, nextDue: op.nextDue } };
    case "goal.update":
      return {
        action: "goal.update",
        fieldId: op.deadline ? "goals.goal.deadline" : "goals.goal.target",
        data: { goalId: op.goalId, target: op.target ?? null, unit: null, deadline: op.deadline ?? null, status: null, note: null },
      };
  }
}

export interface PlannedMapping {
  changes: MappedChange[];
  intents: ClauseIntent[];
  traces: ClauseTrace[];
}

/**
 * ECHO CONTINUITY · ONE ECHO: the record a planned change is about, named as Echo's index names it,
 * so the review says which one ("Study time · Modern History", "Target · Prelims study hours"). It
 * is the plan's own id, so it is resolved already: nothing to choose, nothing guessed.
 */
function recordOf(op: PlannedOperation, ctx: EchoContext, span: Span): EntityResolution[] {
  const named = (kind: EntityKind, role: EntityRole, id: string): EntityResolution[] => {
    const e = ctx.entities(kind).find((x) => x.id === id);
    if (!e) return [];
    const selected: EntityCandidate = { kind, id, label: e.label, ...(e.parentId ? { parentId: e.parentId } : {}), tier: "exact", score: 1, evidence: ["planned"] };
    return [{ role, mention: e.label, span, status: "resolved", selected, candidates: [selected] }];
  };
  switch (op.kind) {
    case "journal.study.rows":
      return named("subject", "subject", op.subjectId);
    case "goal.update":
      return named("goal", "goal", op.goalId);
    case "roadmap.item.update":
      return named("plan_item", "plan_item", op.itemId);
    case "revision.item.reschedule":
      return named("revision_item", "revision_item", op.itemId);
    default:
      return [];
  }
}

/**
 * The changes a plan asks for. `text` is the request's text, one line per
 * operation (`plannedText`), so each change's span points at its own line.
 */
export function mapPlanned(ops: PlannedOperation[], ctx: EchoContext): PlannedMapping {
  const changes: MappedChange[] = [];
  const intents: ClauseIntent[] = [];
  const traces: ClauseTrace[] = [];
  let at = 0;
  ops.forEach((op, i) => {
    const words = op.words.trim();
    const span: Span = [at, at + words.length];
    at += words.length + 1;
    const shape = SHAPE[op.kind];
    const issues: ReasonCode[] = changedSincePlan(op, ctx) ? ["changed_since_plan"] : [];
    const key = `p${i}.0`;
    const entities = recordOf(op, ctx, span);
    // A study correction or undo is the journal's own change (journal.day.apply), on its day; the rest are module changes.
    const rows = op.kind === "journal.study.rows" ? op : null;
    const { fieldId, target } = rows
      ? { fieldId: "journal.study.minutes", target: { kind: "journal.rows", subjectId: rows.subjectId, rows: rows.rows, expected: rows.expected } as MappedChange["target"] }
      : (() => {
          const d = dataOf(op as Exclude<PlannedOperation, { kind: "journal.study.rows" }>);
          return { fieldId: d.fieldId, target: { kind: "module", action: d.action, data: d.data } as MappedChange["target"] };
        })();
    changes.push({
      key,
      clauseIndex: i,
      source: { text: words, span },
      intent: shape.intent,
      mode: shape.mode,
      category: shape.category,
      fieldId,
      module: shape.module,
      date: rows ? { kind: "date", date: rows.date, evidence: "planned", span, text: words } : null,
      target,
      amount: null,
      value: op.kind === "goal.update" && op.target !== undefined ? op.target : rows ? rows.rows.reduce((n, r) => n + r.hours * 60, 0) : null,
      entities,
      issues,
      warnings: [],
      sensitive: false,
      clarified: [],
    });
    intents.push({ clauseIndex: i, kind: shape.intent, mode: shape.mode, category: shape.category, evidence: ["planned"] });
    traces.push({ index: i, text: words, span, intent: shape.intent, mode: shape.mode, category: shape.category, evidence: ["planned"], date: null, quantities: [], entities, changes: [key], issues });
  });
  return { changes, intents, traces };
}

/** The request text for a plan's operations: one line each, as the review shows them. */
export function plannedText(ops: PlannedOperation[]): string {
  return ops.map((o) => o.words.trim()).join("\n");
}
