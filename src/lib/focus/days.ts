import type { ISODate } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — days in a time zone
   Focus is measured in wall-clock milliseconds and credited to journal
   days, which are calendar days on the person's device (the same day
   `toISODate(new Date())` gives everywhere else in the app). A session
   keeps the zone it started in, so a stretch from 23:30 to 00:30 is
   split at that zone's midnight: 30 minutes to each day, whatever the
   machine reading it later is set to. Daylight-saving days (23 or 25
   hours) and zones whose day doesn't start at 00:00 are handled by
   searching for the moment the date changes, minute by minute.
   ════════════════════════════════════════════════════════════════ */

const formats = new Map<string, Intl.DateTimeFormat>();

function format(zone: string): Intl.DateTimeFormat {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
    formats.set(zone, f);
  }
  return f;
}

/** Whether the runtime knows this IANA zone. */
export function isValidZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone || zone.length > 64) return false;
  try {
    format(zone);
    return true;
  } catch {
    return false;
  }
}

/** The device's zone, or UTC when the runtime can't say. */
export function deviceZone(): string {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidZone(z) ? z : "UTC";
  } catch {
    return "UTC";
  }
}

/** The calendar day an instant falls on in `zone`. */
export function dayIn(ms: number, zone: string): ISODate {
  const parts = format(zone).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const MINUTE = 60_000;

/** The first instant after `ms` that falls on a later day in `zone`. */
export function nextDayStart(ms: number, zone: string): number {
  const day = dayIn(ms, zone);
  // Whole minutes: every zone's day starts on a minute boundary.
  let lo = Math.floor(ms / MINUTE);
  let hi = lo + 27 * 60;
  while (dayIn(hi * MINUTE, zone) === day) hi += 24 * 60;
  // lo is on `day`; hi is past it. Find the first minute that isn't.
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayIn(mid * MINUTE, zone) === day) lo = mid;
    else hi = mid;
  }
  return Math.max(hi * MINUTE, ms + 1);
}

/** Milliseconds per day for a set of stretches, split at the zone's day boundaries, in date order. */
export function splitByDay(stretches: readonly { start: number; end: number }[], zone: string): { date: ISODate; ms: number }[] {
  const byDay = new Map<ISODate, number>();
  for (const s of stretches) {
    let from = s.start;
    while (from < s.end) {
      const boundary = nextDayStart(from, zone);
      const to = Math.min(s.end, boundary);
      const date = dayIn(from, zone);
      byDay.set(date, (byDay.get(date) ?? 0) + (to - from));
      from = to;
    }
  }
  return [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([date, ms]) => ({ date, ms }));
}

/**
 * Whole minutes to credit per day. The total is the focus rounded down to a
 * whole minute, never more than was measured; it's shared out so each day
 * gets its own whole minutes and the leftover minutes go to the days with
 * the largest remainders.
 */
export function creditMinutes(days: readonly { date: ISODate; ms: number }[]): { date: ISODate; minutes: number }[] {
  const total = Math.floor(days.reduce((a, d) => a + d.ms, 0) / MINUTE);
  const parts = days.map((d) => ({ date: d.date, minutes: Math.floor(d.ms / MINUTE), rest: d.ms % MINUTE }));
  let left = total - parts.reduce((a, p) => a + p.minutes, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest || a.date.localeCompare(b.date))) {
    if (left <= 0) break;
    p.minutes++;
    left--;
  }
  return parts.filter((p) => p.minutes > 0).map(({ date, minutes }) => ({ date, minutes }));
}
