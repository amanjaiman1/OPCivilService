/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — the Next Step Engine
   One meaningful next action for Home, worked out on the device from the
   records as they stand, the day and the hour. Deterministic: the same
   records at the same time always give the same step. It is not a second
   coach: Home adds only the day's own facts (a first entry, today's
   revisions and planned work, a goal at its target, habits still open,
   recording the day), and once the account is established it takes the
   Study Coach's own suggestions (lib/coach.ts) as they are, with their
   ranks, their reasons and their dismissals.

   How one step wins (docs/genesis/NEXT_STEP_ENGINE.md):
   1. Every candidate has a rank, on the coach's own 0–100 scale.
   2. The highest rank wins; equal ranks go by id, so the order is stable.
   3. At night only "calm" steps can lead (recording the day, a habit, a
      sleep or wellbeing step): Home doesn't push more study after 21:00.
   4. A step you put off stays away while its fingerprint is the same; a
      fingerprint names the facts behind it (today's date for a daily step),
      so it returns when something meaningful changes.
   5. Nothing relevant means no step: Home says it's clear, and never makes
      up a task to fill the space.

   It never acts by itself: every step is a link, Daily Capture, or a
   scroll to a part of Home. Nothing here writes a record.
   ════════════════════════════════════════════════════════════════ */

import type { ISODate } from "../types";
import type { FeatureKey } from "../features";
import { featureForPath } from "../features";
import type { CaptureSection } from "../daily-capture";
import type { ShownRecommendation } from "../coach";
import { formatHours } from "../utils";
import type { DayPhase } from "./day-atmosphere";
import type { GoalsModel, HabitsModel, HomeStage, LifeModel, PlanModel, ReviewModel, RevisionModel, StudyModel } from "./home-context";

export type StepArea = "study" | "revision" | "plan" | "goals" | "habits" | "life" | "mocks" | "review";

export type StepTarget = "today-habits" | "growth" | "explore";

export type StepAction =
  | { kind: "capture"; label: string; section?: CaptureSection }
  | { kind: "link"; label: string; href: string }
  | { kind: "scroll"; label: string; target: StepTarget };

export interface NextStep {
  /** "first-entry", "revision-due"… for Home's own; "coach:<recommendation id>" for the coach's. */
  id: string;
  source: "home" | "coach";
  area: StepArea;
  rank: number;
  title: string;
  /** One sentence on why it's here. */
  reason: string;
  action: StepAction;
  /** The facts behind it. Putting it off holds while this is unchanged. */
  fingerprint: string;
  /** The feature the action opens, checked against the account's access. */
  feature: FeatureKey | null;
  /** May lead at night: recording, a habit or wellbeing, never more study. */
  calm: boolean;
  /** For a coach step: the coach's recommendation, so Not now records the coach's own decision. */
  recId?: string;
}

export interface NextStepFacts {
  today: ISODate;
  phase: DayPhase;
  stage: HomeStage;
  study: StudyModel;
  revision: RevisionModel;
  plan: PlanModel;
  goals: GoalsModel;
  habits: HabitsModel;
  life: LifeModel;
  review: ReviewModel;
  /** The coach's suggestions still showing (visibleRecommendations().shown). */
  coach: ShownRecommendation[];
  /** Ids of every suggestion the coach made today, shown or settled by a decision. */
  coachIds: ReadonlySet<string>;
  can: (feature: FeatureKey) => boolean;
  /** Home's own steps put off on this device: id → the fingerprint it was put off at. */
  putOff: Readonly<Record<string, string>>;
}

/** Why Home has no step: it's night and the day is done, or there's simply nothing to do. */
export type Quiet = "none" | "night" | "clear";

export interface NextStepResult {
  primary: NextStep | null;
  /** The next few, for "Other suggestions": shown even at night, so the choice stays yours. */
  others: NextStep[];
  quiet: Quiet;
  /** Every candidate, ranked (tests and the walkthrough read it). */
  ranked: NextStep[];
}

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
/** A count that starts a sentence: "Three topics…"; larger ones as figures. */
export const countWord = (n: number) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/** The path a link opens, for the feature check. */
const pathOf = (href: string) => href.split(/[?#]/)[0] || "/";

/** The coach's actions, as Home performs them: its "log today" opens Daily Capture in place. */
function coachAction(rec: ShownRecommendation): StepAction {
  if (pathOf(rec.action.href) === "/journal" && /[?&]new=1\b/.test(rec.action.href)) return { kind: "capture", label: rec.action.label };
  return { kind: "link", label: rec.action.label, href: rec.action.href };
}

const AREA: Record<ShownRecommendation["area"], StepArea> = {
  study: "study",
  revision: "revision",
  plan: "plan",
  habits: "habits",
  goals: "goals",
  life: "life",
  mocks: "mocks",
};

export function nextSteps(f: NextStepFacts): NextStepResult {
  const out: NextStep[] = [];
  const add = (s: NextStep) => {
    if (s.feature && !f.can(s.feature)) return;
    if (s.source === "home" && f.putOff[s.id] === s.fingerprint) return;
    out.push(s);
  };
  const { today, phase, study, revision, plan, goals, habits, life } = f;
  const late = phase === "evening" || phase === "night";

  /* 1. The very first entry: nothing studied is on record yet. */
  if (!study.hasStudyEvidence) {
    add({
      id: "first-entry",
      source: "home",
      area: "study",
      rank: 100,
      title: "Record your first study session.",
      reason: "Your first entry starts your preparation record. It takes about a minute.",
      action: { kind: "capture", label: "Record my first study session" },
      fingerprint: `first-entry|${today}`,
      feature: "journal",
      calm: true,
    });
  }

  /* 2. The Study Coach's suggestions, once the account is established. */
  const coachInPlay = f.stage === "motion" && f.can("coach");
  if (coachInPlay) {
    for (const rec of f.coach) {
      const action = coachAction(rec);
      const feature = action.kind === "link" ? featureForPath(pathOf(action.href)) : "journal";
      if (feature && !f.can(feature)) continue;
      add({
        id: `coach:${rec.id}`,
        source: "coach",
        area: AREA[rec.area] ?? "study",
        rank: rec.rank,
        title: rec.title,
        reason: rec.why,
        action,
        fingerprint: rec.fingerprint,
        feature: null,
        calm: rec.area === "life",
        recId: rec.id,
      });
    }
  }

  /* 3. Revision that is due. The coach owns "clear the overdue ones"; while it has that suggestion
        (shown, or put away by a decision), Home doesn't repeat it in its own words. */
  if (revision.due > 0 && !(coachInPlay && f.coachIds.has("revision:overdue"))) {
    add({
      id: "revision-due",
      source: "home",
      area: "revision",
      rank: revision.overdue > 0 ? 86 : 82,
      title: `${countWord(revision.due)} ${plural(revision.due, "topic is", "topics are")} ready for revision.`,
      reason:
        revision.overdue > 0
          ? "Some have waited past their day. Reviewing them now keeps the schedule steady."
          : "Reviewing them is your next scheduled revision activity.",
      action: { kind: "link", label: "Start revision", href: "/revision" },
      fingerprint: `${today}|${revision.due}`,
      feature: "revision",
      calm: false,
    });
  }

  /* 4. Roadmap activities planned for today. */
  if (plan.dueToday.length > 0) {
    const first = plan.dueToday[0];
    const n = plan.dueToday.length;
    add({
      id: "plan-today",
      source: "home",
      area: "plan",
      rank: 80,
      title: n === 1 ? `“${first.item.title}” is planned for today.` : `${countWord(n)} activities are planned for today.`,
      reason: n === 1 ? `From ${first.planName}. Mark it done there or in Daily Capture when it's finished.` : `Starting with “${first.item.title}”, from ${first.planName}.`,
      action:
        n === 1
          ? { kind: "link", label: "Open the activity", href: `/roadmap?plan=${encodeURIComponent(first.planId)}&item=${encodeURIComponent(first.item.id)}` }
          : { kind: "link", label: "Open today's plan", href: `/roadmap?plan=${encodeURIComponent(first.planId)}` },
      fingerprint: `${today}|${plan.dueToday.map((p) => p.item.id).sort().join(",")}`,
      feature: "roadmap",
      calm: false,
    });
  }

  /* 5. A goal measured at its target, waiting to be marked complete. */
  const ready = goals.ready[0];
  if (ready) {
    add({
      id: "goal-reached",
      source: "home",
      area: "goals",
      rank: 78,
      title: `“${ready.goal.title}” reached its target.`,
      reason: "Review it, then mark it complete when you're ready.",
      action: { kind: "link", label: "Review the goal", href: `/goals?goal=${encodeURIComponent(ready.goal.id)}` },
      fingerprint: `${ready.goal.id}|${ready.window.start}`,
      feature: "goals",
      calm: false,
    });
  }

  /* 6. Recording the day, in the evening and at night. */
  if (study.hasStudyEvidence && study.todayHours <= 0 && late) {
    add({
      id: "record-today",
      source: "home",
      area: "study",
      rank: phase === "night" ? 90 : 72,
      title: "Record today's study.",
      reason: "Nothing is recorded for today yet. If you studied, a minute now keeps the record whole.",
      action: { kind: "capture", label: "Record today's study" },
      fingerprint: today,
      feature: "journal",
      calm: true,
    });
  }

  /* 7. Today's entry, short of the daily target, later in the day. */
  if (study.todayHours > 0 && study.target > 0 && study.todayHours < study.target && phase !== "dawn" && phase !== "morning") {
    add({
      id: "continue-entry",
      source: "home",
      area: "study",
      rank: late ? 70 : 64,
      title: "Continue today's entry.",
      reason: `${formatHours(study.todayHours)} of your ${formatHours(study.target)} target is recorded so far.`,
      action: { kind: "capture", label: "Continue today's entry" },
      fingerprint: `${today}|${study.todayHours}`,
      feature: "journal",
      calm: true,
    });
  }

  /* 8. Habits you keep yourself, still open today. */
  if (habits.openManual.length > 0) {
    const n = habits.openManual.length;
    add({
      id: "habits-pending",
      source: "home",
      area: "habits",
      rank: late ? 68 : 62,
      title: n === 1 ? `“${habits.openManual[0].name}” is still open today.` : `${countWord(n)} of your habits are still open today.`,
      reason: n === 1 ? "Check it off in Your Today once it's done: it's one press." : "Check them off in Your Today as you finish them; habits that read your records fill in by themselves.",
      action: { kind: "scroll", label: "Go to today's habits", target: "today-habits" },
      fingerprint: `${today}|${habits.openManual.map((h) => h.id).sort().join(",")}`,
      feature: "habits",
      calm: true,
    });
  }

  /* 9. This week's planned activities, when none is set for today. */
  if (plan.week && plan.week.open > 0 && plan.dueToday.length === 0 && !late) {
    const c = plan.week.counts;
    add({
      id: "week-activities",
      source: "home",
      area: "plan",
      rank: 56,
      title: "Continue this week's activities.",
      reason: `${c.completed} of ${c.total} planned ${plural(c.total, "activity", "activities")} completed in ${plan.week.name}.`,
      action: { kind: "link", label: "Open this week's plan", href: `/roadmap?plan=${encodeURIComponent(plan.week.id)}` },
      fingerprint: `${today}|${c.completed}/${c.total}`,
      feature: "roadmap",
      calm: false,
    });
  }

  /* 10. Last night's sleep, in the morning, when it isn't recorded. On Home in the morning the
         check-in has usually just been skipped, so this only leads when nothing else is relevant;
         Your Today keeps the quiet way in. */
  if (life.tracksSleep && !life.sleepRecorded && (phase === "dawn" || phase === "morning") && study.hasStudyEvidence) {
    add({
      id: "sleep-record",
      source: "home",
      area: "life",
      rank: 24,
      title: "Record last night's sleep.",
      reason: "Your morning check-in is still open. It takes a moment in Daily Capture.",
      action: { kind: "capture", label: "Record sleep", section: "life" },
      fingerprint: today,
      feature: "life",
      calm: true,
    });
  }

  /* 11. Last week, closed and unreviewed. */
  if (f.stage === "motion" && f.review.lastWeek && f.review.lived && !f.review.written) {
    add({
      id: "review-week",
      source: "home",
      area: "review",
      rank: 34,
      title: `Review the week of ${f.review.lastWeek.label}.`,
      reason: "Its figures are already gathered from your records.",
      action: { kind: "link", label: "Write the review", href: `/performance-review?open=${encodeURIComponent(f.review.lastWeek.key)}` },
      fingerprint: f.review.lastWeek.key,
      feature: "performanceReview",
      calm: false,
    });
  }

  /* 12. Finding direction: one next part of the system, never all of them as homework. */
  if (f.stage === "direction") {
    if (!plan.usesRoadmap)
      add({
        id: "first-plan",
        source: "home",
        area: "plan",
        rank: 40,
        title: "Create your first weekly plan.",
        reason: "Seven days, a few activities, one direction for the week.",
        action: { kind: "link", label: "Plan my week", href: `/roadmap?new=week&start=${plan.weekStartDate}` },
        fingerprint: `first-plan|${plan.weekStartDate}`,
        feature: "roadmap",
        calm: false,
      });
    if (goals.count === 0)
      add({
        id: "first-goal",
        source: "home",
        area: "goals",
        rank: 38,
        title: "Set a short-term goal.",
        reason: "Say what you want to achieve this week. Its progress fills in from what you record.",
        action: { kind: "link", label: "Set a goal", href: "/goals?new=1" },
        fingerprint: `first-goal|${plan.weekStartDate}`,
        feature: "goals",
        calm: false,
      });
    if (!habits.hasHabits)
      add({
        id: "first-habit",
        source: "home",
        area: "habits",
        rank: 36,
        title: "Build a habit.",
        reason: "One small routine, like the newspaper each morning, keeps the days steady.",
        action: { kind: "link", label: "Build a habit", href: "/habits?new=1" },
        fingerprint: `first-habit|${plan.weekStartDate}`,
        feature: "habits",
        calm: false,
      });
    if (study.daysStudied >= 2)
      add({
        id: "explore-progress",
        source: "home",
        area: "study",
        rank: 30,
        title: "Explore your study progress.",
        reason: `${study.daysStudied} days recorded so far. See how they add up.`,
        action: { kind: "scroll", label: "See my progress", target: "growth" },
        fingerprint: `explore-progress|${today}`,
        feature: null,
        calm: true,
      });
  }

  const ranked = out.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id));
  const primary = (phase === "night" ? ranked.find((s) => s.calm) : ranked[0]) ?? null;
  return {
    primary,
    others: ranked.filter((s) => s !== primary).slice(0, 3),
    quiet: primary ? "none" : phase === "night" ? "night" : "clear",
    ranked,
  };
}
