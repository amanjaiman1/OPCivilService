import type { ISODate } from "../types";
import { fromISODate } from "../utils";
import { hashText } from "./fingerprint";
import { formatMinutes } from "./quantity";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — the time the student says they have
   Availability is the student's own statement, never inferred: not
   from when they last opened the app, how they slept or how much they
   studied before. Nothing assumes a day is free. A day with nothing
   said is unknown, and Echo asks rather than guess.

   What each input means:
   · today: minutes still free today, from now. Study already recorded
     today is part of the record, not of this.
   · perDay: minutes on each day that has no figure of its own.
   · days: minutes on a particular day ("only an hour on Thursday").
   · off: days with no preparation time at all.
   · rest: weekdays the student rests (0 Sunday … 6 Saturday).

   A day's minutes are its whole preparation time. Work already planned
   on that day (a dated Roadmap activity, with an estimate) is part of
   those minutes, not on top of them: it is taken out once, when other
   work is fitted around it, and never again. For a study-time goal it
   isn't taken out at all, because doing it is study time.

   It is kept by Echo for the sitting (the account's session in this
   tab), not saved: there is no availability record in the account,
   and none is invented.
   ════════════════════════════════════════════════════════════════ */

export interface Availability {
  today?: number;
  perDay?: number;
  days?: Readonly<Record<ISODate, number>>;
  off?: readonly ISODate[];
  rest?: readonly number[];
}

/** 16 hours: the most a day can be given here (Settings bounds a daily target the same way). */
export const MAX_DAY_MINUTES = 16 * 60;

export type DaySource = "today" | "day" | "perDay" | "off" | "rest" | "unknown";

export const NO_AVAILABILITY: Availability = Object.freeze({});

const validMinutes = (m: unknown): m is number => typeof m === "number" && Number.isFinite(m) && m >= 0 && m <= MAX_DAY_MINUTES;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface AvailabilityProblem {
  field: "today" | "perDay" | "days" | "rest";
  message: string;
}

/** The availability with anything unusable left out, and why: past days, figures outside 0–16 hours. */
export function cleanAvailability(a: Availability, today: ISODate): { availability: Availability; problems: AvailabilityProblem[] } {
  const problems: AvailabilityProblem[] = [];
  const out: { -readonly [K in keyof Availability]: Availability[K] } = {};
  const check = (field: AvailabilityProblem["field"], v: number | undefined) => {
    if (v === undefined) return undefined;
    if (!validMinutes(v)) {
      problems.push({ field, message: v > MAX_DAY_MINUTES ? "More than 16 hours in a day can't be planned here." : "That isn't a time Echo can use." });
      return undefined;
    }
    return v;
  };
  const t = check("today", a.today);
  if (t !== undefined) out.today = t;
  const p = check("perDay", a.perDay);
  if (p !== undefined) out.perDay = p;
  if (a.days) {
    const days: Record<ISODate, number> = {};
    for (const [date, m] of Object.entries(a.days)) {
      if (!DAY.test(date) || date < today) continue;
      const v = check("days", m);
      if (v !== undefined) days[date] = v;
    }
    if (Object.keys(days).length) out.days = days;
  }
  if (a.off?.length) {
    const off = [...new Set(a.off.filter((d) => DAY.test(d) && d >= today))].sort();
    if (off.length) out.off = off;
  }
  if (a.rest?.length) {
    const rest = [...new Set(a.rest.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (rest.length !== a.rest.length) problems.push({ field: "rest", message: "Rest days are weekdays, Sunday to Saturday." });
    if (rest.length) out.rest = rest;
  }
  return { availability: out, problems };
}

/**
 * A day's preparation minutes and where the figure came from. An explicit
 * day off wins; then today's own figure (today only), a figure for that
 * day, a rest weekday, the every-day figure; otherwise unknown (null).
 */
export function dayMinutes(a: Availability, date: ISODate, today: ISODate): { minutes: number | null; source: DaySource } {
  if (a.off?.includes(date)) return { minutes: 0, source: "off" };
  if (date === today && a.today !== undefined) return { minutes: a.today, source: "today" };
  const own = a.days?.[date];
  if (own !== undefined) return { minutes: own, source: "day" };
  if (a.rest?.includes(fromISODate(date).getDay())) return { minutes: 0, source: "rest" };
  if (a.perDay !== undefined) return { minutes: a.perDay, source: "perDay" };
  return { minutes: null, source: "unknown" };
}

const shortDay = (iso: ISODate) => {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
};
const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const listWords = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** The time the student gave, in their own terms: "6 h today and 4 h on each other day; Sun 6 Dec unavailable". */
export function availabilityWords(a: Availability, today: ISODate): string {
  const parts: string[] = [];
  const days = Object.entries(a.days ?? {})
    .filter(([d]) => d >= today)
    .sort(([x], [y]) => x.localeCompare(y));
  if (a.today !== undefined) parts.push(`${formatMinutes(a.today)} today`);
  for (const [d, m] of days.slice(0, 3)) parts.push(`${formatMinutes(m)} on ${shortDay(d)}`);
  if (days.length > 3) parts.push(`their own time on ${days.length - 3} more days`);
  if (a.perDay !== undefined) parts.push(`${formatMinutes(a.perDay)} on each ${a.today !== undefined || days.length ? "other " : ""}day`);
  const extra: string[] = [];
  const off = (a.off ?? []).filter((d) => d >= today);
  if (off.length) extra.push(`${listWords(off.slice(0, 3).map((d) => (d === today ? "today" : shortDay(d))))}${off.length > 3 ? ` and ${off.length - 3} more days` : ""} unavailable`);
  if (a.rest?.length) extra.push(`rest on ${listWords(a.rest.map((w) => WEEKDAYS[w] ?? ""))}`);
  const main = parts.length ? listWords(parts) : "no time given yet";
  return extra.length ? `${main}; ${extra.join("; ")}` : main;
}

/** Whether the student has said anything about their time. */
export function saidAnything(a: Availability): boolean {
  return a.today !== undefined || a.perDay !== undefined || Boolean(a.days && Object.keys(a.days).length) || Boolean(a.off?.length) || Boolean(a.rest?.length);
}

/** A key for the availability: two keys differ exactly when a figure does. */
export function availabilityKey(a: Availability): string {
  const days = a.days ? Object.entries(a.days).sort(([x], [y]) => x.localeCompare(y)) : [];
  return hashText(JSON.stringify([a.today ?? null, a.perDay ?? null, days, [...(a.off ?? [])].sort(), [...(a.rest ?? [])].sort()]));
}

/**
 * The availability with one change: today's minutes, the every-day figure, one day's, or days off.
 * A day given a time is no longer a day off: the latest thing the student said about it wins
 * (for today's minutes, `today` names the day).
 */
export function withAvailability(a: Availability, change: { today?: number | null; perDay?: number | null; day?: { date: ISODate; minutes: number | null }; off?: { date: ISODate; on: boolean } }, today?: ISODate): Availability {
  const next: { -readonly [K in keyof Availability]: Availability[K] } = { ...a };
  const off = new Set(a.off ?? []);
  if (change.today !== undefined) {
    if (change.today === null) delete next.today;
    else {
      next.today = change.today;
      if (today) off.delete(today);
    }
  }
  if (change.perDay !== undefined) {
    if (change.perDay === null) delete next.perDay;
    else next.perDay = change.perDay;
  }
  if (change.day) {
    const days = { ...(a.days ?? {}) };
    if (change.day.minutes === null) delete days[change.day.date];
    else {
      days[change.day.date] = change.day.minutes;
      off.delete(change.day.date);
    }
    next.days = days;
  }
  if (change.off) {
    if (change.off.on) off.add(change.off.date);
    else off.delete(change.off.date);
  }
  if (off.size) next.off = [...off].sort();
  else delete next.off;
  return next;
}
