import type { GoalStatus, ISODate } from "../types";
import { addDays } from "../roadmap";
import { dayMinutes, type Availability, type DaySource } from "./availability";
import type { QuantitySpec } from "./quantity";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — the capacity and workload engine
   One set of rules, shared by the Adaptive Planner, recovery and
   Foresight, so a plan and a what-if can never disagree:

     remaining   = max(0, target − verified)
     pace        = remaining ÷ eligible days         (none when there are none)
     capacity    = the explicit time on the eligible days, in the goal's
                   unit: minutes for time, minutes ÷ the student's own
                   minutes-per-unit for anything else, whole items only
     projected   = verified + capacity               (the most it can reach)
     shortfall   = max(0, target − projected)
     unused      = max(0, capacity − remaining)

   Eligible days run from today (or the window's first day, if later)
   to the window's last day, which counts: the Goals Engine's windows
   end on, not before, their last day. A day off, a rest day or a day
   given no time is not eligible. A day with nothing said is eligible
   but unknown, and is never counted as time.

   Everything is worked out exactly, in canonical units; only the words
   round, and they round against the student (a need up, a capacity
   down), so rounding never makes something look feasible that isn't.
   ════════════════════════════════════════════════════════════════ */

export const EPSILON = 1e-9;

export interface PlanWindow {
  start: ISODate;
  /** Inclusive. */
  end: ISODate;
}

/** Work already fixed to a day (a dated Roadmap activity), with its minutes when known. */
export interface FixedWork {
  date: ISODate;
  minutes: number | null;
  id: string;
}

export interface EligibleDay {
  date: ISODate;
  /** The day's preparation minutes, or null when nothing was said. */
  minutes: number | null;
  source: DaySource;
  /** Minutes of fixed work with estimates on the day. */
  committed: number;
  /** Fixed work on the day without an estimate. */
  unknownCommitments: number;
  /** Minutes left for anything else: never below zero. Null when the day is unknown. */
  free: number | null;
  /** Fixed work beyond the day's minutes. */
  over: number;
}

export interface ExcludedDay {
  date: ISODate;
  why: "off" | "rest" | "noTime";
}

/** Dates from `start` to `end`, inclusive, at most `limit` of them. */
export function datesIn(start: ISODate, end: ISODate, limit = 400): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end && out.length < limit; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The days work can go on, from today to the window's end, each with its time and what's already fixed on it. */
export function planDays(window: PlanWindow, today: ISODate, availability: Availability, commitments: readonly FixedWork[] = []): { days: EligibleDay[]; excluded: ExcludedDay[] } {
  const from = window.start > today ? window.start : today;
  const days: EligibleDay[] = [];
  const excluded: ExcludedDay[] = [];
  if (from > window.end) return { days, excluded };
  const fixed = new Map<ISODate, FixedWork[]>();
  for (const c of commitments) fixed.set(c.date, [...(fixed.get(c.date) ?? []), c]);
  for (const date of datesIn(from, window.end)) {
    const { minutes, source } = dayMinutes(availability, date, today);
    if (minutes === 0) {
      excluded.push({ date, why: source === "off" ? "off" : source === "rest" ? "rest" : "noTime" });
      continue;
    }
    const own = fixed.get(date) ?? [];
    const committed = own.reduce((n, c) => n + (c.minutes ?? 0), 0);
    const unknownCommitments = own.filter((c) => c.minutes === null).length;
    days.push({
      date,
      minutes,
      source,
      committed,
      unknownCommitments,
      free: minutes === null ? null : Math.max(0, minutes - committed),
      over: minutes === null ? 0 : Math.max(0, committed - minutes),
    });
  }
  return { days, excluded };
}

export type WorkloadStatus =
  /** Nothing remains: the target is met or passed. */
  | "achieved"
  /** The time given covers what remains. */
  | "fits"
  /** It doesn't, by `shortfall`. */
  | "shortfall"
  /** No eligible day is left in the window. */
  | "noDaysLeft"
  /** The window has ended. */
  | "closed"
  /** The goal's progress can't be measured from the records. */
  | "unknownProgress"
  /** Some eligible days have no time given, and the known time doesn't cover it. */
  | "needsAvailability"
  /** The target isn't time, and there is no minutes-per-unit to turn time into it. */
  | "needsEstimate";

export interface UnitEstimate {
  minutes: number;
  provenance: "estimate" | "recorded";
  /** How it was arrived at: "you said", "the median of 6 recorded sessions". */
  basis: string;
}

export interface WorkloadInput {
  spec: QuantitySpec;
  /** In the goal's unit. */
  target: number;
  /** In the goal's unit, as the Goals Engine measures it; null when it can't. */
  verified: number | null;
  window: PlanWindow;
  today: ISODate;
  availability: Availability;
  /** Fixed work on the eligible days: not time for anything else (except a study-time target, which it counts towards). */
  commitments?: readonly FixedWork[];
  /** A study-days target: today is already counted as a day studied, so it adds no day. */
  todayCounted?: boolean;
  /** Minutes per unit, for a target that isn't time. */
  perUnit?: UnitEstimate | null;
  status?: GoalStatus;
}

export interface Workload {
  status: WorkloadStatus;
  spec: QuantitySpec;
  target: number;
  verified: number | null;
  remaining: number | null;
  exceededBy: number;
  window: PlanWindow;
  days: EligibleDay[];
  excluded: ExcludedDay[];
  eligibleDays: number;
  /** Goal units per eligible day; null with no eligible day (never a division by zero). */
  pace: number | null;
  /** The same pace in minutes, for time or with a minutes-per-unit. */
  paceMinutes: number | null;
  capacity: {
    /** Explicit minutes on the eligible days that were given a figure. */
    minutes: number;
    /** Those minutes in the goal's unit; null when they can't be turned into it. */
    units: number | null;
    knownDays: number;
    unknownDays: number;
  };
  /** The most the target can reach: verified + capacity. Null when not known. */
  projected: number | null;
  shortfall: number | null;
  unused: number | null;
  /** More per eligible day that would close the shortfall. */
  extraPerDay: number | null;
  extraMinutesPerDay: number | null;
  perUnit: UnitEstimate | null;
}

/** The one workload rule, for any target the Goals Engine can measure. */
export function workload(input: WorkloadInput): Workload {
  const { spec, target, verified, window, today, availability } = input;
  const time = spec.kind === "time";
  const perUnit = time ? null : (input.perUnit ?? null);
  // Fixed work is study time for a study-time target, so it isn't taken out of it; anything else only gets the time around it.
  const { days, excluded } = planDays(window, today, availability, time ? [] : (input.commitments ?? []));
  const remaining = verified === null ? null : Math.max(0, target - verified);
  const exceededBy = verified === null ? 0 : Math.max(0, verified - target);
  const known = days.filter((d) => d.minutes !== null);
  const minutes = known.reduce((n, d) => n + (time ? (d.minutes ?? 0) : (d.free ?? 0)), 0);
  let units: number | null;
  if (time) units = minutes / spec.factor;
  else if (spec.kind === "days") units = known.filter((d) => !(input.todayCounted && d.date === today)).length;
  else if (perUnit && perUnit.minutes > 0) units = spec.whole ? Math.floor(minutes / perUnit.minutes + EPSILON) : minutes / perUnit.minutes;
  else units = null;
  const n = days.length;
  const base: Workload = {
    status: "fits",
    spec,
    target,
    verified,
    remaining,
    exceededBy,
    window,
    days,
    excluded,
    eligibleDays: n,
    pace: null,
    paceMinutes: null,
    capacity: { minutes, units, knownDays: known.length, unknownDays: n - known.length },
    projected: null,
    shortfall: null,
    unused: null,
    extraPerDay: null,
    extraMinutesPerDay: null,
    perUnit,
  };
  const toMinutes = (v: number) => (time ? v * spec.factor : perUnit ? v * perUnit.minutes : null);
  if (verified === null || remaining === null) return { ...base, status: "unknownProgress" };
  if (remaining <= EPSILON) return { ...base, status: "achieved", remaining: 0, pace: 0, paceMinutes: 0, projected: verified, shortfall: 0, unused: units };
  if (today > window.end) return { ...base, status: "closed", projected: verified, shortfall: remaining };
  if (n === 0) return { ...base, status: "noDaysLeft", projected: verified, shortfall: remaining };
  const pace = remaining / n;
  const withPace = { ...base, pace, paceMinutes: toMinutes(pace) };
  if (units === null) return { ...withPace, status: spec.kind === "days" || time ? "needsAvailability" : "needsEstimate" };
  const projected = verified + units;
  const shortfall = Math.max(0, target - projected);
  const unused = Math.max(0, units - remaining);
  const result: Workload = {
    ...withPace,
    projected,
    shortfall: shortfall <= EPSILON ? 0 : shortfall,
    unused,
    extraPerDay: shortfall > EPSILON ? shortfall / n : 0,
    extraMinutesPerDay: shortfall > EPSILON ? toMinutes(shortfall / n) : 0,
  };
  if (shortfall <= EPSILON) return { ...result, status: "fits" };
  // Days with nothing said might hold the rest: that is a question, not a shortfall.
  if (known.length < n) return { ...result, status: "needsAvailability" };
  return { ...result, status: "shortfall" };
}

/**
 * The first day by which the time given would cover `remaining` minutes,
 * going on past `after` with the every-day figure (or null when there is
 * none, or it would take more than a year).
 */
export function dayCovering(remainingMinutes: number, after: ISODate, today: ISODate, availability: Availability): ISODate | null {
  if (!(remainingMinutes > EPSILON)) return after;
  if (!(availability.perDay && availability.perDay > 0)) return null;
  let left = remainingMinutes;
  let d = after < today ? today : after;
  for (let i = 0; i < 366; i++) {
    d = addDays(d, 1);
    const { minutes } = dayMinutes(availability, d, today);
    left -= minutes ?? 0;
    if (left <= EPSILON) return d;
  }
  return null;
}
