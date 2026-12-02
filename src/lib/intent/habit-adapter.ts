import type { Habit, HabitCategory, HabitMetric, HabitSchedule, HabitSource, ISODate, Profile } from "../types";
import type { HabitInput } from "../store";
import {
  HABIT_METRICS,
  clockToTarget,
  habitMetric,
  habitPresets,
  nightMinutes,
  habitSchedule,
  habitSource,
  habitTarget,
  isPausedNow,
  metricsFor,
  targetClock,
  targetRange,
  type HabitPreset,
  type MetricDef,
} from "../habit-engine";
import { habitCapability } from "./capabilities";
import type { IntentResult } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — habits
   The habit form works on a `HabitPlan`. A student chooses what to do
   and how often; whether a record they already keep checks it off is
   suggested for them and explained in one sentence. "Hybrid" is gone
   from the words, not from the product: "Let me also mark it done
   myself" is the same `allowManual` the Habit Engine has always read.

   `planToInput` writes exactly the fields the store's `addHabit` and
   `updateHabit` take, with the same meaning as before, so a habit saved
   here reads the same everywhere, on old devices included.
   ════════════════════════════════════════════════════════════════ */

export type AutoSource = Exclude<HabitSource, "manual">;

/** `records`: a record you already keep completes it. `self`: you check it off. */
export type HabitMode = "records" | "self";

export interface HabitPlan {
  name: string;
  description: string;
  category: HabitCategory;
  icon: string;
  mode: HabitMode;
  /** With `records`: a check-off can also complete a day the records don't (allowManual). */
  alsoManual: boolean;
  source: AutoSource;
  metric: HabitMetric;
  /** "" is any subject. */
  subjectId: string;
  /** The target as typed, in the unit shown (hours for screen time). */
  amount: string;
  /** A time target, "HH:MM". */
  clock: string;
  /** Null until chosen, for habits where "how often?" is asked. */
  scheduleKind: HabitSchedule["kind"] | null;
  days: number[];
  timesPerWeek: number;
  countFrom: ISODate;
  remind: boolean;
  remindAt: string;
  paused: boolean;
}

export type HabitPlanField = keyof HabitPlan;

export type HabitPlanErrors = Partial<Record<"name" | "subject" | "amount" | "days" | "countFrom" | "schedule", string>>;

export const HABIT_CATEGORIES: HabitCategory[] = ["Study", "Revision", "Sleep", "Health", "Mind", "Planning", "Other"];

const metricDef = (id: HabitMetric): MetricDef => HABIT_METRICS.find((m) => m.id === id) ?? HABIT_METRICS[0];
const CHECK = metricDef("check");

const CATEGORY_OF: Partial<Record<HabitMetric, HabitCategory>> = {
  studyHours: "Study",
  subjectHours: "Study",
  topicsCompleted: "Study",
  sleepHours: "Sleep",
  bedtimeBy: "Sleep",
  wakeBy: "Sleep",
  exerciseMinutes: "Health",
  walkKm: "Health",
  runKm: "Health",
  waterLiters: "Health",
  screenTimeUnder: "Mind",
  meditationMinutes: "Mind",
  revisionPasses: "Revision",
  revisionMinutes: "Revision",
  roadmapActivities: "Planning",
};

const ICON_OF: Partial<Record<HabitMetric, string>> = {
  studyHours: "book",
  subjectHours: "book",
  topicsCompleted: "check",
  sleepHours: "moon",
  bedtimeBy: "moon",
  wakeBy: "sunrise",
  exerciseMinutes: "dumbbell",
  walkKm: "footprints",
  runKm: "footprints",
  waterLiters: "droplets",
  screenTimeUnder: "smartphone",
  meditationMinutes: "lotus",
  revisionPasses: "repeat",
  revisionMinutes: "repeat",
  roadmapActivities: "route",
};

/** The unit the form shows a metric's target in, and how many stored units make one. */
export function displayScale(m: Pick<MetricDef, "id">): number {
  return habitCapability(m.id).displayScale ?? 1;
}

export function startAmount(m: MetricDef, dailyHourTarget: number): number {
  if (m.id === "studyHours" && dailyHourTarget > 0) return Math.min(m.max, dailyHourTarget);
  return m.defaultTarget;
}

const shown = (m: MetricDef, stored: number) => String(Math.round((stored / displayScale(m)) * 100) / 100);

export function blankHabitPlan(today: ISODate, dailyHourTarget: number): HabitPlan {
  const study = metricDef("studyHours");
  return {
    name: "",
    description: "",
    category: "Other",
    icon: "",
    mode: "self",
    alsoManual: false,
    source: "journal",
    metric: study.id,
    subjectId: "",
    amount: shown(study, startAmount(study, dailyHourTarget)),
    clock: "23:00",
    scheduleKind: "daily",
    days: [1, 2, 3, 4, 5],
    timesPerWeek: 3,
    countFrom: today,
    remind: false,
    remindAt: "20:00",
    paused: false,
  };
}

export function planFromPreset(p: HabitPreset, today: ISODate, dailyHourTarget: number): HabitPlan {
  const base = blankHabitPlan(today, dailyHourTarget);
  const manual = p.source === "manual";
  const m = metricDef(manual ? "studyHours" : p.metric);
  const target = manual ? startAmount(m, dailyHourTarget) : p.target ?? m.defaultTarget;
  return {
    ...base,
    name: p.name,
    category: p.category ?? "Other",
    icon: p.icon,
    mode: manual ? "self" : "records",
    source: manual ? "journal" : (p.source as AutoSource),
    metric: m.id,
    amount: m.unit === "time" ? base.amount : shown(m, target),
    clock: m.unit === "time" ? targetClock(m, target) : base.clock,
    scheduleKind: p.schedule.kind,
    days: p.schedule.kind === "weekdays" ? p.schedule.days : base.days,
    timesPerWeek: p.schedule.kind === "weekly" ? p.schedule.timesPerWeek : base.timesPerWeek,
  };
}

/** The plan for an existing habit, exactly as it was saved. */
export function planFromHabit(h: Habit, today: ISODate, dailyHourTarget: number): HabitPlan {
  const source = habitSource(h);
  const manual = source === "manual";
  const m = manual ? metricDef("studyHours") : habitMetric(h);
  const target = manual ? startAmount(m, dailyHourTarget) : habitTarget(h);
  const s = habitSchedule(h);
  return {
    name: h.name,
    description: h.description ?? "",
    category: h.category ?? "Other",
    icon: h.icon ?? "",
    mode: manual ? "self" : "records",
    alsoManual: !manual && Boolean(h.allowManual),
    source: manual ? "journal" : source,
    metric: m.id,
    subjectId: h.subjectId ?? "",
    amount: m.unit === "time" ? shown(metricDef("studyHours"), startAmount(metricDef("studyHours"), dailyHourTarget)) : shown(m, target),
    clock: m.unit === "time" ? targetClock(m, target) : "23:00",
    scheduleKind: s.kind,
    days: s.kind === "weekdays" ? s.days : [1, 2, 3, 4, 5],
    timesPerWeek: s.kind === "weekly" ? s.timesPerWeek : 3,
    countFrom: h.countFrom ?? h.createdOn,
    remind: Boolean(h.remindAt),
    remindAt: h.remindAt ?? "20:00",
    paused: isPausedNow(h, today),
  };
}

export function metricOfPlan(p: Pick<HabitPlan, "mode" | "metric">): MetricDef {
  return p.mode === "self" ? CHECK : metricDef(p.metric);
}

/** A weekly total only makes sense for an amount that adds up. */
export function allowsWeeklyTotal(m: MetricDef): boolean {
  return m.compare === "atLeast";
}

function scheduleOf(p: HabitPlan, m: MetricDef): HabitSchedule {
  return p.scheduleKind === "weekdays"
    ? { kind: "weekdays", days: [...p.days].sort((a, b) => a - b) }
    : p.scheduleKind === "weekly"
      ? { kind: "weekly", timesPerWeek: p.timesPerWeek }
      : p.scheduleKind === "weeklyTotal" && allowsWeeklyTotal(m) && p.mode === "records"
        ? { kind: "weeklyTotal" }
        : { kind: "daily" };
}

/** The habit's settings, with every field present so an edit can clear one. */
export function planToInput(p: HabitPlan): HabitInput {
  const manual = p.mode === "self";
  const m = metricOfPlan(p);
  const schedule = scheduleOf(p, m);
  const target = manual
    ? undefined
    : m.unit === "time"
      ? clockToTarget(m.id, p.clock) ?? undefined
      : Math.round(Number(p.amount) * displayScale(m) * 100) / 100;
  return {
    name: p.name.trim(),
    description: p.description.trim() || undefined,
    category: p.category,
    icon: p.icon || undefined,
    source: manual ? "manual" : p.source,
    metric: m.id,
    target,
    subjectId: !manual && (m.needsSubject || m.subjectFilter) && p.subjectId ? p.subjectId : undefined,
    // A weekly total adds amounts up, so a day's check-off has nothing to complete.
    allowManual: !manual && p.alsoManual && schedule.kind !== "weeklyTotal" ? true : undefined,
    schedule,
    countFrom: manual ? undefined : p.countFrom,
    remindAt: p.remind ? p.remindAt : undefined,
  };
}

/** The same rule `updateHabit` applies: a field given as undefined is cleared. */
export function applyInput(base: Habit, input: HabitInput): Habit {
  const next = { ...base } as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) delete next[k];
    else next[k] = v;
  }
  return next as unknown as Habit;
}

/** The bounds of the target in the unit shown. */
export function amountRange(p: HabitPlan): { min: number; max: number; step: number } {
  const m = metricOfPlan(p);
  const scale = displayScale(m);
  const range = targetRange(m, scheduleOf(p, m));
  return { min: range.min / scale, max: range.max / scale, step: scale > 1 ? 0.25 : m.step };
}

export function validateHabitPlan(p: HabitPlan, others: Habit[], today: ISODate): HabitPlanErrors {
  const errors: HabitPlanErrors = {};
  const name = p.name.trim();
  if (!name) errors.name = "Give the habit a name, so you can tell it apart.";
  else if (name.length > 60) errors.name = "Keep the name under 60 characters.";
  else if (others.some((h) => !h.archived && h.name.trim().toLowerCase() === name.toLowerCase()))
    errors.name = `You already have a habit called “${name}”. Pick another name.`;
  const m = metricOfPlan(p);
  if (p.mode === "records") {
    if (m.needsSubject && !p.subjectId) errors.subject = "Choose the subject whose hours count.";
    if (m.unit !== "time") {
      const n = Number(p.amount);
      const { min, max } = amountRange(p);
      if (p.amount.trim() === "" || !Number.isFinite(n)) errors.amount = "Enter a number.";
      else if (n < min || n > max) errors.amount = `Enter a number from ${min} to ${max}.`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.countFrom)) errors.countFrom = "Choose the day to start counting from.";
    else if (p.countFrom > today) errors.countFrom = "Choose today or an earlier day.";
  }
  if (!p.scheduleKind) errors.schedule = "Choose how often.";
  if (p.scheduleKind === "weekdays" && p.days.length === 0) errors.days = "Pick at least one day.";
  return errors;
}

/**
 * The plan an intention suggests, on top of the current plan. Fields the
 * student has set by hand (`explicit`) are kept as they are.
 */
export function habitPlanFromIntent(r: IntentResult, prev: HabitPlan, explicit: ReadonlySet<HabitPlanField>): HabitPlan {
  const next = { ...prev };
  const keep = (f: HabitPlanField) => explicit.has(f);
  if (!keep("name")) next.name = r.title;
  if (r.habit && !keep("mode")) {
    if (r.habit.source === "manual") next.mode = "self";
    else {
      next.mode = "records";
      next.source = r.habit.source as AutoSource;
      next.metric = r.habit.metric;
    }
    if (!keep("category")) next.category = CATEGORY_OF[r.habit.metric] ?? (r.habit.source === "manual" ? "Other" : next.category);
    if (!keep("icon")) next.icon = ICON_OF[r.habit.metric] ?? (r.activity === "newspaper" ? "newspaper" : r.activity === "answerWriting" ? "pen" : "");
  }
  const m = metricOfPlan(next);
  if (!keep("amount") && r.quantity && m.unit !== "time" && m.compare !== "check") {
    next.amount = String(Math.round((r.quantity.kind === "minutes" && displayScale(m) === 60 ? r.quantity.value / 60 : r.quantity.value) * 100) / 100);
  }
  if (!keep("clock") && r.time) next.clock = r.time;
  if (!keep("subjectId")) next.subjectId = r.subjectId ?? "";
  if (!keep("scheduleKind")) {
    next.scheduleKind = r.schedule?.kind ?? null;
    if (r.schedule?.kind === "weekdays" && !keep("days")) next.days = r.schedule.days;
    if (r.schedule?.kind === "weekly" && !keep("timesPerWeek")) next.timesPerWeek = r.schedule.timesPerWeek;
  }
  return next;
}

/** "6 hours", "30 minutes", "2 litres", "11:00 PM": the target in the student's words. */
export function targetWords(p: HabitPlan, formatTime: (hhmm: string) => string): string {
  const m = metricOfPlan(p);
  const cap = habitCapability(m.id);
  if (m.unit === "time") return formatTime(p.clock);
  const n = Number(p.amount);
  if (!Number.isFinite(n)) return "your target";
  const unit = n === 1 ? cap.unit.one : cap.unit.many;
  return unit ? `${n} ${unit}` : String(n);
}

/* ── templates ────────────────────────────────────────────────── */

export interface HabitTemplate {
  id: string;
  label: string;
  icon: string;
  preset: HabitPreset;
}

/**
 * The habit templates: the Habit Engine's own presets where it has one,
 * so a habit made from a template is named and set up exactly as before.
 */
export function habitTemplates(profile: Pick<Profile, "dailyHourTarget">): HabitTemplate[] {
  const presets = new Map(habitPresets(profile).map((p) => [p.key, p]));
  const make = (key: string, name: string, category: HabitPreset["category"], source: HabitSource, metric: HabitMetric, target: number | undefined, schedule: HabitSchedule, icon: string): HabitPreset => ({
    key,
    name,
    category,
    source,
    metric,
    target,
    schedule,
    icon,
  });
  const daily: HabitSchedule = { kind: "daily" };
  const list: [string, string, HabitPreset][] = [
    ["study", "Study daily", presets.get("study")!],
    ["revise", "Revise regularly", presets.get("revise")!],
    ["sleep", "Sleep well", presets.get("sleep")!],
    ["wake", "Wake up early", { ...presets.get("wake")!, name: "Wake up early" }],
    ["exercise", "Exercise", presets.get("exercise")!],
    ["walk", "Walk", make("walk", "Walk every day", "Health", "life", "walkKm", 3, daily, "footprints")],
    ["run", "Run", make("run", "Go for a run", "Health", "life", "runKm", 5, { kind: "weekly", timesPerWeek: 3 }, "footprints")],
    ["meditate", "Meditate", make("meditate", "Meditate", "Mind", "life", "meditationMinutes", 10, daily, "lotus")],
    ["water", "Drink water", make("water", "Drink enough water", "Health", "life", "waterLiters", 2.5, daily, "droplets")],
    ["bed", "Go to bed on time", { ...presets.get("bed")!, target: nightMinutes(23 * 60) }],
    ["plan", "Finish planned activities", presets.get("plan")!],
    ["news", "Read the newspaper", presets.get("news")!],
  ];
  return list.map(([id, label, preset]) => ({ id, label, icon: preset.icon, preset }));
}

export { metricsFor };
