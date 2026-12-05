import type { Goal } from "../types";
import { metricDef } from "../goals";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — what a target counts, and in what unit
   Every calculation runs in one canonical unit per kind: minutes for
   time, whole items for topics, pages, revisions, passes, activities,
   days, and the goal's own unit for anything else. A goal's figure is
   turned into that unit by one explicit rule (hours × 60). Two kinds
   are never compared: ten topics don't become five hours unless the
   student says how long a topic takes them, and then only through
   that estimate, labelled as theirs.
   ════════════════════════════════════════════════════════════════ */

export type QuantityKind = "time" | "topics" | "pages" | "revisions" | "passes" | "activities" | "days" | "count";

export interface QuantitySpec {
  kind: QuantityKind;
  /** The unit the goal is shown in: "hrs", "topics", "pages", "answers". */
  unit: string;
  /** Canonical units per goal unit: 60 for hours (minutes), 1 otherwise. */
  factor: number;
  /** Counted in whole items: a pace is shown rounded up, a capacity rounded down. */
  whole: boolean;
  /** Where the Goals Engine reads the figure from. */
  source: string;
}

/** Why a goal can't be planned against time. */
export interface NotPlannable {
  incompatible: string;
}

const HOURS = /^(?:h|hr|hrs|hour|hours)$/i;
const MINUTES = /^(?:m|min|mins|minute|minutes)$/i;
const PAGES = /^(?:p|pg|pgs|page|pages)$/i;
const TOPICS = /^(?:topic|topics|chapter|chapters)$/i;
const REVISIONS = /^(?:revision|revisions)$/i;

/** The quantity a goal counts, by the Goals Engine's metric (and, for one kept by hand, its unit). */
export function quantityOf(goal: Pick<Goal, "metric" | "unit">): QuantitySpec | NotPlannable {
  const def = metricDef(goal.metric);
  if (def.kind !== "sum") return { incompatible: `${def.label} is ${def.kind === "average" ? "an average" : "a reading of the here and now"}, so there is no pace to plan.` };
  if (def.direction === "atMost") return { incompatible: `${def.label} is a limit to stay within, not an amount to reach.` };
  const source = def.source;
  switch (def.id) {
    case "studyHours":
    case "subjectHours":
    case "deepWorkHours":
      return { kind: "time", unit: "hrs", factor: 60, whole: false, source };
    case "exerciseMinutes":
    case "meditationMinutes":
      return { kind: "time", unit: "min", factor: 1, whole: false, source };
    case "topicsCompleted":
    case "subjectTopicsCompleted":
      return { kind: "topics", unit: "topics", factor: 1, whole: true, source };
    case "revisionPasses":
    case "subjectRevisions":
      return { kind: "revisions", unit: "topics revised", factor: 1, whole: true, source };
    case "revisionPassesTotal":
      return { kind: "passes", unit: "passes", factor: 1, whole: true, source };
    case "roadmapActivities":
      return { kind: "activities", unit: "activities", factor: 1, whole: true, source };
    case "studyDays":
      return { kind: "days", unit: "days", factor: 1, whole: true, source };
    case "manual": {
      const unit = (goal.unit ?? "").trim();
      if (HOURS.test(unit)) return { kind: "time", unit: "hrs", factor: 60, whole: false, source: "your own readings" };
      if (MINUTES.test(unit)) return { kind: "time", unit: "min", factor: 1, whole: false, source: "your own readings" };
      if (PAGES.test(unit)) return { kind: "pages", unit: "pages", factor: 1, whole: true, source: "your own readings" };
      if (TOPICS.test(unit)) return { kind: "topics", unit: "topics", factor: 1, whole: true, source: "your own readings" };
      if (REVISIONS.test(unit)) return { kind: "revisions", unit: "revisions", factor: 1, whole: true, source: "your own readings" };
      if (!unit) return { incompatible: "This goal has no unit, so Echo can't tell what a day's work on it would be." };
      return { kind: "count", unit, factor: 1, whole: false, source: "your own readings" };
    }
    default:
      return { kind: "count", unit: goal.unit || def.unit || "", factor: 1, whole: true, source };
  }
}

export const isPlannable = (q: QuantitySpec | NotPlannable): q is QuantitySpec => !("incompatible" in q);

/** Whether two quantities can be compared directly, with no estimate between them. */
export function sameKind(a: QuantitySpec, b: QuantitySpec): boolean {
  return a.kind === b.kind && (a.kind !== "count" || a.unit.toLowerCase() === b.unit.toLowerCase());
}

/* ── words ─────────────────────────────────────────────────── */

/**
 * Minutes as "7 h 20 min". `round` says which way a fraction of a minute
 * goes: up for what is needed (never understated), down for what is
 * available (never overstated).
 */
export function formatMinutes(minutes: number, round: "up" | "down" | "nearest" = "nearest"): string {
  if (!Number.isFinite(minutes)) return "–";
  const m = Math.max(0, round === "up" ? Math.ceil(minutes - 1e-9) : round === "down" ? Math.floor(minutes + 1e-9) : Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

const SINGULAR: Record<string, string> = {
  topics: "topic",
  "topics revised": "topic revised",
  pages: "page",
  passes: "pass",
  activities: "activity",
  days: "day",
  revisions: "revision",
  books: "book",
  mocks: "mock",
  steps: "step",
  answers: "answer",
  lectures: "lecture",
};
const plural = (n: number, unit: string) => (n === 1 ? (SINGULAR[unit.toLowerCase()] ?? unit) : unit);

/** An amount of a quantity in its own unit, rounded as `round` says (up for needs, down for capacity). */
export function formatAmount(value: number, spec: Pick<QuantitySpec, "kind" | "unit" | "factor" | "whole">, round: "up" | "down" | "nearest" = "nearest"): string {
  if (!Number.isFinite(value)) return "–";
  if (spec.kind === "time") return formatMinutes(value * spec.factor, round);
  if (spec.whole) {
    const n = Math.max(0, round === "up" ? Math.ceil(value - 1e-9) : round === "down" ? Math.floor(value + 1e-9) : Math.round(value));
    return `${n} ${plural(n, spec.unit)}`.trim();
  }
  const step = 10;
  const n = round === "up" ? Math.ceil(value * step - 1e-9) / step : round === "down" ? Math.floor(value * step + 1e-9) / step : Math.round(value * step) / step;
  return `${n} ${spec.unit}`.trim();
}

/** A pace in its own unit: "7 h 20 min a day", "3.4 topics a day" (rounded up: never understated). */
export function formatPace(perDay: number, spec: Pick<QuantitySpec, "kind" | "unit" | "factor" | "whole">): string {
  if (spec.kind === "time") return `${formatMinutes(perDay * spec.factor, "up")} a day`;
  const n = Math.ceil(perDay * 10 - 1e-9) / 10;
  return `${n} ${n === 1 ? plural(1, spec.unit) : spec.unit} a day`.trim();
}
