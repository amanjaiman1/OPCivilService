import type { ISODate, Profile } from "../types";
import { goalCapability, type GoalTypeId, type IconKey } from "./capabilities";
import { periodFields, suggestedTitle, type GoalPlan } from "./goal-adapter";
import type { PeriodChoice } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — templates
   The ready-made starting points under the goal form's intention box,
   for anyone who would rather tap than type. Each one is an ordinary
   configuration of an existing metric with sensible, editable numbers.
   (The habit templates live with the habit adapter, beside the Habit
   Engine they reuse, so the goals page doesn't load that engine.)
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
