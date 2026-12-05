import type { LifeEntry } from "../types";
import { countedSleepHours } from "../sleep";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — one reading rule per My Health measurement
   The Habit Engine's activity layer and the Goals Engine read the same
   day of My Health through these rules, so a run of 4 km is 4 km to a
   weekly running goal and to a daily running habit alike, and a value
   that isn't a real reading (blank, zero distance, NaN) counts for
   neither. Screen time is the one measurement where zero is a reading:
   a day with no screen time at all is a day kept within any limit.

   Nothing here stores or adds anything up: it reads one record.
   ════════════════════════════════════════════════════════════════ */

export type LifeActivity = "sleep" | "exercise" | "walk" | "run" | "meditation" | "water" | "screen" | "deepWork";

/** A positive, finite amount, or null: zero kilometres is not a run. */
function amount(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * The day's reading of one measurement in its stored unit (hours of sleep,
 * minutes of exercise, meditation and screen time, kilometres, litres,
 * hours of deep work), or null when the day has no real reading of it.
 */
export function lifeReading(e: LifeEntry | undefined, kind: LifeActivity): number | null {
  if (!e) return null;
  switch (kind) {
    case "sleep":
      return countedSleepHours(e) ?? null;
    case "exercise":
      return amount(e.exerciseMinutes);
    case "walk":
      return amount(e.walkKm);
    case "run":
      return amount(e.runKm);
    case "meditation":
      return amount(e.meditationMin);
    case "water":
      return amount(e.waterLiters);
    case "deepWork":
      return amount(e.deepWorkHours);
    case "screen":
      return typeof e.screenTimeMin === "number" && Number.isFinite(e.screenTimeMin) && e.screenTimeMin >= 0 ? e.screenTimeMin : null;
  }
}
