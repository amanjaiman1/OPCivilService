import type { DemoPatch, DemoValue, DemoValues, Practice, PracticeStep } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Let me try, the rules
   A practice is a few steps on a replica of the real form. Each step
   names one control; the student works it, and the step checks the
   value with a gentle sentence when something needs changing, never an
   error code. When a step is done, what the real app would work out
   from it (the understood parts of a goal, a mock's score) is worked out
   by the real domain functions and placed in the sandbox.

   Pure, so a practice can be run end to end in a test
   (tests/lumen.test.ts) exactly as the player runs it. Nothing here can
   reach the store, the network or the device.
   ════════════════════════════════════════════════════════════════ */

export const text = (v: DemoValue | undefined): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

export const num = (v: DemoValue | undefined): number | null => {
  const s = text(v).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

export const list = (v: DemoValue | undefined): string[] => (Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === "string") : []);

export interface StudyRow {
  subjectId: string;
  hours: string;
}

export const studyRows = (v: DemoValue | undefined): StudyRow[] =>
  (Array.isArray(v) ? (v as unknown[]) : [])
    .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
    .map((r) => ({ subjectId: typeof r.subjectId === "string" ? r.subjectId : "", hours: text(r.hours as DemoValue) }));

/** The rows a journal would keep: a subject and more than zero hours, as prepareJournalDraft keeps them. */
export const keptRows = (v: DemoValue | undefined) =>
  studyRows(v)
    .map((r) => ({ subjectId: r.subjectId, hours: Number(r.hours) }))
    .filter((r) => r.subjectId && Number.isFinite(r.hours) && r.hours > 0);

/** A check that a field has something in it. */
export function filled(at: string, message: string) {
  return (values: DemoValues): string | null => (text(values[at]).trim() ? null : message);
}

/**
 * A check that a field holds a number within bounds, said in plain words:
 * "Enter a number greater than zero." rather than "Invalid input".
 */
export function numberBetween(at: string, min: number, max: number, empty: string) {
  return (values: DemoValues): string | null => {
    const n = num(values[at]);
    if (n === null) return empty;
    if (n < min) return min > 0 && min < 1 ? "Enter a number greater than zero." : `Enter a number of at least ${min}.`;
    if (n > max) return `Enter a number up to ${max}.`;
    return null;
  };
}

/** A check that a choice has been made. */
export function chosen(at: string, message: string) {
  return (values: DemoValues): string | null => (text(values[at]) ? null : message);
}

/** What a step says needs changing now, or null when it's done (optional steps are always done). */
export function stepProblem(step: PracticeStep, values: DemoValues): string | null {
  if (step.input === "press") return null;
  const problem = step.check ? step.check(values) : null;
  if (problem && step.optional && isEmpty(values[step.at])) return null;
  return problem;
}

export function isEmpty(v: DemoValue | undefined): boolean {
  if (v === undefined || v === null || v === "" || v === false) return true;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** The values once a step is accepted: what the student entered, plus what the app works out from it. */
export function acceptStep(step: PracticeStep, values: DemoValues): DemoValues {
  const patch: DemoPatch = step.effect ? step.effect(values) : {};
  return { ...values, ...patch };
}

/** Runs a whole practice with a set of answers, as the player would: for tests, and for the honest completion. */
export function runPractice(practice: Practice, answers: Record<string, DemoValue>): { values: DemoValues; problems: string[] } {
  let values: DemoValues = { ...practice.initial };
  const problems: string[] = [];
  for (const step of practice.steps) {
    if (step.set) values = { ...values, ...step.set };
    if (step.id in answers) values = { ...values, [step.at]: answers[step.id] };
    const problem = stepProblem(step, values);
    if (problem) problems.push(`${step.id}: ${problem}`);
    values = acceptStep(step, values);
  }
  return { values, problems };
}

/** Adds a chip once, trimmed. */
export function withChip(v: DemoValue | undefined, chip: string): string[] {
  const items = list(v);
  const clean = chip.trim();
  if (!clean || items.some((i) => i.replace(/\s*✓$/, "").toLowerCase() === clean.toLowerCase())) return items;
  return [...items, clean];
}

/** Ticks or unticks a chip ("✓"). */
export function toggleTick(v: DemoValue | undefined, chip: string): string[] {
  const base = chip.replace(/\s*✓$/, "");
  return list(v).map((i) => (i.replace(/\s*✓$/, "") === base ? (i.endsWith("✓") ? base : `${base} ✓`) : i));
}
