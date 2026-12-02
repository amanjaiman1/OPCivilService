import type { ISODate } from "@/lib/types";
import { zonedDayAndHour } from "@/lib/zoned-time";
import type { DateResolution, EchoReference, Tense, Token } from "../types";
import {
  EN_NUMBERS,
  HI_NUMBERS,
  KAL,
  LAST_WORDS,
  MONTHS,
  NEXT_WORDS,
  PARSO,
  THIS_WORDS,
  TODAY_WORDS,
  TOMORROW_WORDS,
  WEEK_WORDS,
  WEEKDAYS,
  WEEKDAY_SHORT,
  YESTERDAY_WORDS,
} from "./lexicon";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — dates
   Relative dates are counted from the reference day: today in the
   person's time zone (`EchoReference`). "kal" is yesterday in the past
   tense and tomorrow in the future; with no tense it stays ambiguous.
   A bare weekday in a log is its last occurrence before today; said on
   that weekday itself it's ambiguous (today, or a week ago). Numeric
   dates like 1/12 are never guessed: day-month and month-day differ.
   ════════════════════════════════════════════════════════════════ */

/** Calendar arithmetic on ISO dates, in UTC so no device zone can shift it. */
export function addDaysIso(date: ISODate, days: number): ISODate {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export function weekdayOf(date: ISODate): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function validIso(y: number, m: number, d: number): ISODate | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

/** Today in the reference's zone. */
export function referenceDay(reference: EchoReference): ISODate {
  return zonedDayAndHour(reference.timeZone, new Date(reference.now)).date;
}

/** The Monday-or-other start of the week that holds `date`. */
export function weekStartFor(date: ISODate, weekStart = 1): ISODate {
  const back = (weekdayOf(date) - weekStart + 7) % 7;
  return addDaysIso(date, -back);
}

const n = (tokens: Token[], i: number) => tokens[i]?.norm ?? "";
const at = (tokens: Token[], from: number, to: number) => ({
  span: [tokens[from].start, tokens[to - 1].end] as [number, number],
  text: tokens.slice(from, to).map((t) => t.raw).join(" "),
});

export interface DateHit {
  resolution: DateResolution;
  tokens: [number, number];
  /** "last night": a night's date depends on what was done (see the mapping agent). */
  lastNight?: boolean;
  /** "this week", "is hafte", "weekly". */
  week?: "this" | "last";
}

function smallNumber(w: string): number | null {
  if (/^\d+$/.test(w)) return Number(w);
  return EN_NUMBERS[w] ?? HI_NUMBERS[w] ?? null;
}

function dayOfMonth(w: string): number | null {
  const m = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w);
  return m ? Number(m[1]) : null;
}

/**
 * Every date said in `tokens[from, to)`. `tense` decides "kal" and
 * "parso"; past is the default for a bare weekday or month day.
 */
export function readDates(tokens: Token[], from: number, to: number, reference: EchoReference, tense: Tense): DateHit[] {
  const today = referenceDay(reference);
  const out: DateHit[] = [];
  const hit = (i: number, j: number, date: ISODate, evidence: string, extra: Partial<DateHit> = {}) =>
    out.push({ resolution: { kind: "date", date, evidence, ...at(tokens, i, j) }, tokens: [i, j], ...extra });
  const ambiguous = (i: number, j: number, candidates: ISODate[], reason: Extract<DateResolution, { kind: "ambiguous" }>["reason"]) =>
    out.push({ resolution: { kind: "ambiguous", candidates, reason, ...at(tokens, i, j) }, tokens: [i, j] });

  let i = from;
  while (i < to) {
    const w = n(tokens, i);
    const next = n(tokens, i + 1);

    // "day before yesterday", "day after tomorrow"
    if (w === "day" && next === "before" && YESTERDAY_WORDS.has(n(tokens, i + 2))) {
      hit(i, i + 3, addDaysIso(today, -2), "day_before_yesterday");
      i += 3;
      continue;
    }
    if (w === "day" && next === "after" && TOMORROW_WORDS.has(n(tokens, i + 2))) {
      hit(i, i + 3, addDaysIso(today, 2), "day_after_tomorrow");
      i += 3;
      continue;
    }
    // "last night", "kal raat"
    if ((w === "last" && next === "night") || (KAL.has(w) && next === "raat")) {
      hit(i, i + 2, addDaysIso(today, -1), "last_night", { lastNight: true });
      i += 2;
      continue;
    }
    // "this morning", "this evening", "tonight"
    if (w === "this" && ["morning", "afternoon", "evening"].includes(next)) {
      hit(i, i + 2, today, "today");
      i += 2;
      continue;
    }
    if (TODAY_WORDS.has(w)) {
      hit(i, i + 1, today, "today");
      i++;
      continue;
    }
    if (YESTERDAY_WORDS.has(w)) {
      hit(i, i + 1, addDaysIso(today, -1), "yesterday");
      i++;
      continue;
    }
    if (TOMORROW_WORDS.has(w)) {
      hit(i, i + 1, addDaysIso(today, 1), "tomorrow");
      i++;
      continue;
    }
    if (KAL.has(w)) {
      if (tense === "past") hit(i, i + 1, addDaysIso(today, -1), "kal_past");
      else if (tense === "future") hit(i, i + 1, addDaysIso(today, 1), "kal_future");
      else ambiguous(i, i + 1, [addDaysIso(today, -1), addDaysIso(today, 1)], "kal_tense");
      i++;
      continue;
    }
    if (PARSO.has(w)) {
      if (tense === "past") hit(i, i + 1, addDaysIso(today, -2), "parso_past");
      else if (tense === "future") hit(i, i + 1, addDaysIso(today, 2), "parso_future");
      else ambiguous(i, i + 1, [addDaysIso(today, -2), addDaysIso(today, 2)], "parso_tense");
      i++;
      continue;
    }
    // "3 days ago", "teen din pehle"
    const count = smallNumber(w);
    if (count !== null && count > 0 && count <= 60 && (next === "days" || next === "day" || next === "din") && ["ago", "pehle", "pahle", "back"].includes(n(tokens, i + 2))) {
      hit(i, i + 3, addDaysIso(today, -count), "days_ago");
      i += 3;
      continue;
    }
    // "a week ago", "two weeks back", "ek hafte pehle", "a fortnight ago"
    const weeks = w === "a" || w === "an" ? 1 : count;
    const AGO = ["ago", "pehle", "pahle", "back"];
    if (weeks !== null && weeks > 0 && weeks <= 8 && (WEEK_WORDS.has(next) || next === "weeks") && AGO.includes(n(tokens, i + 2))) {
      hit(i, i + 3, addDaysIso(today, -7 * weeks), "weeks_ago");
      i += 3;
      continue;
    }
    if ((w === "a" || w === "one" || w === "ek") && next === "fortnight" && AGO.includes(n(tokens, i + 2))) {
      hit(i, i + 3, addDaysIso(today, -14), "fortnight_ago");
      i += 3;
      continue;
    }
    // "two months ago": a calendar month has no fixed length, so it isn't guessed.
    if ((weeks !== null || w === "few" || w === "kuch") && ["month", "months", "mahine", "mahina", "year", "years", "saal"].includes(next) && AGO.includes(n(tokens, i + 2))) {
      out.push({ resolution: { kind: "unresolved", reason: "unparsed_date", ...at(tokens, i, i + 3) }, tokens: [i, i + 3] });
      i += 3;
      continue;
    }
    // "this week", "is hafte", "last week", "pichhle hafte", "weekly"
    if ((THIS_WORDS.has(w) || LAST_WORDS.has(w)) && WEEK_WORDS.has(next)) {
      if (LAST_WORDS.has(w)) out.push({ resolution: { kind: "unresolved", reason: "past_week_reference", ...at(tokens, i, i + 2) }, tokens: [i, i + 2], week: "last" });
      else out.push({ resolution: { kind: "date", date: today, evidence: "this_week", ...at(tokens, i, i + 2) }, tokens: [i, i + 2], week: "this" });
      i += 2;
      continue;
    }
    // Weekdays: "last Monday", "on Monday", "pichhle somvar", "Monday".
    const modifier = LAST_WORDS.has(w) ? "last" : THIS_WORDS.has(w) ? "this" : NEXT_WORDS.has(w) ? "next" : w === "on" ? "on" : null;
    const dayWord = modifier ? next : w;
    const full = WEEKDAYS[dayWord];
    const short = modifier ? WEEKDAY_SHORT[dayWord] : undefined;
    const weekday = full ?? short;
    if (weekday !== undefined) {
      const start = modifier && modifier !== "on" ? i : modifier === "on" ? i + 1 : i;
      const end = modifier ? i + 2 : i + 1;
      const todayDay = weekdayOf(today);
      const back = (todayDay - weekday + 7) % 7;
      if (modifier === "next" || (modifier !== "last" && tense === "future")) {
        const ahead = (weekday - todayDay + 7) % 7 || 7;
        hit(start, end, addDaysIso(today, ahead), "weekday_next");
      } else if (modifier === "last") {
        hit(start, end, addDaysIso(today, -(back || 7)), "weekday_last");
      } else if (back === 0) {
        if (modifier === "this") hit(start, end, today, "weekday_this");
        else ambiguous(start, end, [today, addDaysIso(today, -7)], "weekday_is_today");
      } else {
        hit(start, end, addDaysIso(today, -back), "weekday_recent");
      }
      i = end;
      continue;
    }
    // ISO dates: 2026-11-30
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w);
    if (iso) {
      const d = validIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
      if (d) hit(i, i + 1, d, "iso_date");
      else out.push({ resolution: { kind: "unresolved", reason: "unparsed_date", ...at(tokens, i, i + 1) }, tokens: [i, i + 1] });
      i++;
      continue;
    }
    // "1 December", "1st Dec 2026", "December 1", "Dec 1st". ("may" and "mar"
    // lead a date only after the day: "may" is also a verb.)
    const ordinal = (k: number) => (["st", "nd", "rd", "th"].includes(n(tokens, k)) ? k + 1 : k);
    const dm = dayOfMonth(w);
    const afterDay = dm !== null ? ordinal(i + 1) : i + 1;
    const monthAfter = dm !== null ? MONTHS[n(tokens, afterDay)] : undefined;
    const monthHere = MONTHS[w] !== undefined && w !== "may" && w !== "mar" ? MONTHS[w] : undefined;
    const dayAfter = monthHere !== undefined ? dayOfMonth(next) : null;
    if ((dm !== null && monthAfter !== undefined) || (monthHere !== undefined && dayAfter !== null)) {
      const dayFirst = dm !== null && monthAfter !== undefined;
      const day = dayFirst ? dm : (dayAfter as number);
      const month = dayFirst ? (monthAfter as number) : (monthHere as number);
      const afterDate = dayFirst ? afterDay + 1 : ordinal(i + 2);
      const yearToken = n(tokens, afterDate);
      const explicitYear = /^\d{4}$/.test(yearToken) ? Number(yearToken) : null;
      const end = explicitYear ? afterDate + 1 : afterDate;
      const [ty] = today.split("-").map(Number);
      let date = validIso(explicitYear ?? ty, month, day);
      if (date && !explicitYear) {
        // A month day without a year: the last one, for a log; the next one, said in the future.
        if (tense !== "future" && date > today) date = validIso(ty - 1, month, day);
        if (tense === "future" && date && date < today) date = validIso(ty + 1, month, day);
      }
      if (date) hit(i, end, date, "named_date");
      else out.push({ resolution: { kind: "unresolved", reason: "unparsed_date", ...at(tokens, i, end) }, tokens: [i, end] });
      i = end;
      continue;
    }
    // "on the 22nd": a day of this month, or of the last one when it hasn't come yet.
    if (dm !== null && dm >= 1 && dm <= 31 && ["st", "nd", "rd", "th"].includes(next) && monthAfter === undefined) {
      const [ty, tm] = today.split("-").map(Number);
      let date = validIso(ty, tm, dm);
      if (tense !== "future" && (!date || date > today)) date = tm === 1 ? validIso(ty - 1, 12, dm) : validIso(ty, tm - 1, dm);
      if (tense === "future" && (!date || date < today)) date = tm === 12 ? validIso(ty + 1, 1, dm) : validIso(ty, tm + 1, dm);
      if (date) hit(i, i + 2, date, "day_of_month");
      else out.push({ resolution: { kind: "unresolved", reason: "unparsed_date", ...at(tokens, i, i + 2) }, tokens: [i, i + 2] });
      i += 2;
      continue;
    }
    // 1/12/2026, 01.12.2026: day-month or month-day? Never guessed.
    const numeric = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/.exec(w);
    if (numeric) {
      const a = Number(numeric[1]);
      const b = Number(numeric[2]);
      let y = Number(numeric[3]);
      if (y < 100) y += 2000;
      const dmy = validIso(y, b, a);
      const mdy = validIso(y, a, b);
      const candidates = [...new Set([dmy, mdy].filter((d): d is ISODate => Boolean(d)))];
      if (candidates.length === 1) hit(i, i + 1, candidates[0], "numeric_date");
      else if (candidates.length > 1) ambiguous(i, i + 1, candidates, "numeric_date_format");
      i++;
      continue;
    }
    i++;
  }
  // "ago" (or "pehle"/"back" after a span of time) that no rule above read
  // is a date that wasn't understood: never let it fall back to today.
  const SPANS = new Set(["day", "days", "din", "week", "weeks", "hafte", "hafta", "month", "months", "mahine", "year", "years", "saal", "fortnight", "while"]);
  for (let k = from; k < to; k++) {
    const w = n(tokens, k);
    const timed = w === "ago" || ((w === "pehle" || w === "pahle" || w === "back") && SPANS.has(n(tokens, k - 1)));
    if (!timed || out.some((h) => k >= h.tokens[0] && k < h.tokens[1])) continue;
    const start = Math.max(from, k - 2);
    out.push({ resolution: { kind: "unresolved", reason: "unparsed_date", ...at(tokens, start, k + 1) }, tokens: [start, k + 1] });
  }
  return out;
}
