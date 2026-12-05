import type { ISODate } from "../types";
import { EPSILON, type EligibleDay } from "./capacity";
import type { PlanTask } from "./work";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — fitting the work into the time given
   Steps 4–8, deterministic and explainable:

   4. Fixed work stays where the student put it: an activity dated on
      the Roadmap is placed on its own day first, never moved.
   5. The rest goes in the priority order (Phase 01's classes: due work
      first, then committed, then continuing), each on the earliest
      eligible day with room for its whole estimate, no earlier than it
      is useful (an upcoming revision's due day) and no later than it
      belongs (an undated activity's week).
   6–7. Only tasks with an estimate are timed; none is split, because a
      revision, a Roadmap activity and a topic are each one piece of
      work.
   8. What doesn't fit is listed with its reason: no estimate, no time
      left before it's needed, or longer than any day the student has.

   Earliest-deadline-first over the days, one pass: bounded by tasks ×
   days, the same result for the same records, and each placement can
   be explained in one sentence. Days with no time given hold nothing:
   Echo never assumes a day is free.
   ════════════════════════════════════════════════════════════════ */

export interface Slot {
  task: PlanTask;
  date: ISODate;
  /** The task's minutes, or null for fixed work with no estimate. */
  minutes: number | null;
  /** Placed on the day the student planned it for. */
  fixed: boolean;
}

export interface DayPlan {
  day: EligibleDay;
  slots: Slot[];
  /** Minutes the slots take (estimated ones only). */
  used: number;
  /** Minutes left; null on a day with no time given. */
  left: number | null;
}

export type UnplacedReason =
  /** No duration from the student: counted, never timed. */
  | "noEstimate"
  /** No day before it's needed has room for it. */
  | "noTime"
  /** Longer than the most time on any eligible day. */
  | "tooLong"
  /** Fixed to a day in the period with no time: marked unavailable, a rest day or 0 minutes. (Work dated outside the period never reaches here: see `datedElsewhere`.) */
  | "dayUnavailable";

export interface Unplaced {
  task: PlanTask;
  reason: UnplacedReason;
}

export interface Allocation {
  days: DayPlan[];
  unplaced: Unplaced[];
  /** Optional work left out by choice (the required-work-first alternative). */
  deferred: PlanTask[];
  /** Estimated minutes placed, and still free on days with time given. */
  minutes: { placed: number; free: number; unknownDays: number };
}

export interface AllocateOptions {
  today: ISODate;
  /** Place only work that can't wait; optional work is listed as deferred. */
  requiredOnly?: boolean;
}

export function allocate(tasks: readonly PlanTask[], eligible: readonly EligibleDay[], options: AllocateOptions): Allocation {
  const days: DayPlan[] = eligible.map((day) => ({ day, slots: [], used: 0, left: day.free }));
  const byDate = new Map(days.map((d) => [d.day.date, d]));
  const unplaced: Unplaced[] = [];
  const deferred: PlanTask[] = [];

  // 4. Fixed work on its own day. Its minutes are already out of the day's free time (planDays), so they're not taken again.
  for (const task of tasks) {
    if (!task.fixedDate) continue;
    const d = byDate.get(task.fixedDate);
    if (!d) {
      unplaced.push({ task, reason: "dayUnavailable" });
      continue;
    }
    d.slots.push({ task, date: task.fixedDate, minutes: task.estimate?.minutes ?? null, fixed: true });
    d.used += task.estimate?.minutes ?? 0;
  }

  // 5–8. Everything else, most pressing first. "Too long" needs a day with free time to be longer than; with none, there's simply no time.
  const most = Math.max(0, ...days.map((d) => d.left ?? 0));
  for (const task of tasks) {
    if (task.fixedDate) continue;
    if (options.requiredOnly && task.optional) {
      deferred.push(task);
      continue;
    }
    if (!task.estimate) {
      unplaced.push({ task, reason: "noEstimate" });
      continue;
    }
    const need = task.estimate.minutes;
    const from = task.earliest && task.earliest > options.today ? task.earliest : options.today;
    const spot = days.find((d) => d.day.date >= from && (!task.latest || d.day.date <= task.latest) && d.left !== null && d.left + EPSILON >= need);
    if (spot) {
      spot.slots.push({ task, date: spot.day.date, minutes: need, fixed: false });
      spot.used += need;
      spot.left = Math.max(0, (spot.left ?? 0) - need);
      continue;
    }
    unplaced.push({ task, reason: most > EPSILON && need > most + EPSILON ? "tooLong" : "noTime" });
  }

  const placed = days.reduce((n, d) => n + d.slots.reduce((m, s) => m + (s.fixed ? 0 : (s.minutes ?? 0)), 0), 0);
  const free = days.reduce((n, d) => n + (d.left ?? 0), 0);
  return { days, unplaced, deferred, minutes: { placed, free, unknownDays: days.filter((d) => d.left === null).length } };
}

/** The tasks an allocation placed, by id: two allocations differ exactly when these do. */
export function placedIds(a: Allocation): string[] {
  return a.days.flatMap((d) => d.slots.map((s) => `${s.task.id}@${s.date}`)).sort();
}
