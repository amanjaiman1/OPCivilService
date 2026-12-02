import type { HabitMetric, HabitSchedule, HabitSource, ISODate, Profile } from "../types";
import { habitPresets, nightMinutes, type HabitPreset } from "../habit-engine";
import { goalCapability, type GoalTypeId, type IconKey } from "./capabilities";
import { periodFields, suggestedTitle, type GoalPlan } from "./goal-adapter";
import type { PeriodChoice } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — templates
   The ready-made starting points under each form's intention box, for
   anyone who would rather tap than type. Each one is an ordinary
   configuration of an existing metric with sensible, editable numbers.
   ════════════════════════════════════════════════════════════════ */

export interface GoalTemplate {
  id: string;
  label: string;
  hint: string;
  icon: IconKey;
  type: GoalTypeId;
  target?: number;
  period: PeriodChoice | null;
}

/** A week's study at the daily target, six days of it; 30 hours without one. */
function weeklyHours(profile?: Pick<Profile, "dailyHourTarget">): number {
  const daily = profile?.dailyHourTarget ?? 0;
  return daily > 0 ? Math.min(100, Math.round(daily * 6)) : 30;
}

export function goalTemplates(profile?: Pick<Profile, "dailyHourTarget">): GoalTemplate[] {
  return [
    { id: "study", label: "Study more", hint: "Hours from your journal", icon: "clock", type: "studyHours", target: weeklyHours(profile), period: "thisWeek" },
    { id: "topics", label: "Finish topics", hint: "Topics you tick off", icon: "check", type: "topicsCompleted", target: 10, period: "thisWeek" },
    { id: "revise", label: "Revise regularly", hint: "Topics you revise", icon: "repeat", type: "revisionPasses", target: 15, period: "thisWeek" },
    { id: "mocks", label: "Take mock tests", hint: "Mocks you record", icon: "target", type: "mocksTaken", target: 4, period: "thisMonth" },
    { id: "mock-score", label: "Improve mock scores", hint: "Your average %", icon: "trending", type: "mockAverage", target: 60, period: "thisMonth" },
    { id: "books", label: "Finish books", hint: "From your Library", icon: "library", type: "booksCompleted", target: 2, period: "thisMonth" },
    { id: "steps", label: "Step by step", hint: "A checklist to finish", icon: "list", type: "milestones", period: null },
    { id: "custom", label: "Something else", hint: "Track it your way", icon: "sparkles", type: "done", period: null },
  ];
}

/** A template applied to a plan, with its name worked out from its settings. */
export function planFromTemplate(t: GoalTemplate, prev: GoalPlan, today: ISODate): GoalPlan {
  const cap = goalCapability(t.type);
  const fields = t.period ? periodFields(t.period, today) : { deadline: undefined };
  const plan: GoalPlan = {
    ...prev,
    type: t.type,
    target: t.target != null ? String(t.target) : "",
    unit: "",
    period: t.period,
    deadline: fields.deadline ?? "",
    subjectId: "",
    category: cap.category,
    steps: t.type === "milestones" ? [{ id: `gm_${t.id}_1`, title: "" }, { id: `gm_${t.id}_2`, title: "" }] : [],
  };
  plan.title = t.type === "done" ? "" : suggestedTitle(plan);
  return plan;
}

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
