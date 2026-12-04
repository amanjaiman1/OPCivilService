/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — Moments of Progress
   Genuine accomplishments, each established from a record that exists
   now: the first recorded study day, a goal marked complete (on the day
   it was), a goal measured at its target, a Roadmap milestone marked
   reached (on its day), the current study streak, and the revision passes
   the queue has recorded. A moment carries a date only when a record
   holds one; nothing is dated by guesswork. There are no badges, points
   or scores, and nothing from the Personal Diary is ever a moment.
   ════════════════════════════════════════════════════════════════ */

import type { ISODate } from "../types";
import { addDays } from "../roadmap";
import type { GoalsModel, PlanModel, RevisionModel, StudyModel } from "./home-context";

export type MomentKind = "first-entry" | "goal-completed" | "goal-reached" | "milestone" | "streak" | "revision";

export interface Moment {
  /** Stable while the accomplishment is the same one, so it's acknowledged once. */
  id: string;
  kind: MomentKind;
  title: string;
  /** A short line under it: when, or what it stands at now. */
  detail: string;
  /** The day it happened, when a record says. Null for a state that holds now. */
  date: ISODate | null;
  href?: string;
}

/** The revision counts worth a word: the highest one reached is shown, never a ladder of them. */
export const REVISION_MARKS = [25, 50, 100, 250, 500, 1000, 2500];

export function momentsOfProgress(i: { study: StudyModel; goals: GoalsModel; plan: PlanModel; revision: RevisionModel }, formatDay: (d: ISODate) => string): Moment[] {
  const out: Moment[] = [];
  const { study, goals, plan, revision } = i;

  // A state that holds today comes first: the streak, and targets met.
  if (study.streak >= 3) {
    out.push({
      id: `streak:${startOfStreak(study)}`,
      kind: "streak",
      title: `${articleFor(study.streak)} ${study.streak}-day study streak`,
      detail: study.streakIncludesToday ? "Recorded every day, today included" : "Recorded every day up to yesterday",
      date: null,
      href: "/heatmap",
    });
  }
  for (const p of goals.ready.slice(0, 2)) {
    out.push({
      id: `goal-reached:${p.goal.id}:${p.window.start}`,
      kind: "goal-reached",
      title: `“${p.goal.title}” reached its target`,
      detail: `${p.window.label.charAt(0).toUpperCase()}${p.window.label.slice(1)}. Mark it complete when you're ready.`,
      date: null,
      href: `/goals?goal=${encodeURIComponent(p.goal.id)}`,
    });
  }

  const dated: Moment[] = [];
  for (const c of goals.completed.slice(0, 3)) {
    dated.push({
      id: `goal-completed:${c.goal.id}:${c.on}`,
      kind: "goal-completed",
      title: `“${c.goal.title}” completed`,
      detail: formatDay(c.on),
      date: c.on,
      href: `/goals?goal=${encodeURIComponent(c.goal.id)}`,
    });
  }
  for (const m of plan.milestonesReached.slice(0, 3)) {
    dated.push({
      id: `milestone:${m.planId}:${m.item.id}`,
      kind: "milestone",
      title: `Milestone reached: ${m.item.title}`,
      detail: `${formatDay(m.on)} · ${m.planName}`,
      date: m.on,
      href: `/roadmap?plan=${encodeURIComponent(m.planId)}&item=${encodeURIComponent(m.item.id)}`,
    });
  }
  const mark = [...REVISION_MARKS].reverse().find((n) => revision.passDates.length >= n);
  if (mark) {
    const on = revision.passDates[mark - 1];
    dated.push({ id: `revision:${mark}`, kind: "revision", title: `${mark} revision passes recorded`, detail: formatDay(on), date: on, href: "/revision" });
  }
  if (study.firstStudyDate) {
    dated.push({ id: "first-entry", kind: "first-entry", title: "Your first recorded study session", detail: formatDay(study.firstStudyDate), date: study.firstStudyDate, href: `/journal/${study.firstStudyDate}` });
  }
  dated.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.id.localeCompare(b.id));
  return [...out, ...dated];
}

/** "An 8-day", "an 11-day", "an 18-day", otherwise "A 5-day". */
export function articleFor(n: number): "A" | "An" {
  return String(n).startsWith("8") || n === 11 || n === 18 ? "An" : "A";
}

/** The first day of the current streak, so the streak keeps one identity while it grows. */
function startOfStreak(study: StudyModel): ISODate {
  const last = study.streakIncludesToday ? study.today : addDays(study.today, -1);
  return addDays(last, -(study.streak - 1));
}
