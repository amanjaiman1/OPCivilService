import type { HabitSchedule, ISODate } from "../types";
import { fromISODate, toISODate } from "../utils";
import type { PeriodChoice, Quantity, UnitKind } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — reading numbers, units, times and dates
   Small, bounded, deterministic parsers. Each one finds what it is
   looking for and blanks it out of the text, so the next parser cannot
   read the same words twice: "in 40 days" is a deadline, so its "40"
   is never mistaken for a target of 40 days.
   No network, no model, no randomness: the same words always read the
   same way, on any device, offline.
   ════════════════════════════════════════════════════════════════ */

/** Longer intentions are cut here before any matching, so parsing stays bounded. */
export const MAX_INTENT_LENGTH = 200;

/**
 * Lower case, plain punctuation, single spaces, and a space between a number
 * and its unit ("6hrs" → "6 hrs"). Ordinals lose their suffix ("15th" → "15").
 */
export function normalizeIntent(text: string): string {
  return text
    .slice(0, MAX_INTENT_LENGTH)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/&/g, " and ")
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/(\d),(\d{3})\b/g, "$1$2")
    .replace(/(\d)-(?=[a-z])/g, "$1 ")
    .replace(/(\d)([a-z%])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "");
}

/** A match, and the text with the matched words blanked so nothing reads them again. */
interface Taken {
  match: RegExpMatchArray;
  rest: string;
}

function take(text: string, re: RegExp): Taken | null {
  const match = text.match(re);
  if (!match || match.index === undefined) return null;
  const rest = text.slice(0, match.index) + " ".repeat(match[0].length) + text.slice(match.index + match[0].length);
  return { match, rest };
}

const WORD_NUMBER: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  hundred: 100,
};
const WORD_NUMBERS = Object.keys(WORD_NUMBER).join("|");

function numberOf(word: string): number | null {
  if (/^\d+(?:\.\d+)?$/.test(word)) return Number(word);
  if (word === "a" || word === "an") return 1;
  return WORD_NUMBER[word] ?? null;
}

/* ── amounts ─────────────────────────────────────────────────── */

const MEASURE_UNITS: { re: RegExp; kind: UnitKind; scale?: number }[] = [
  { re: /^(?:hours?|hrs?|h)\b/, kind: "hours" },
  { re: /^(?:minutes?|mins?)\b/, kind: "minutes" },
  { re: /^(?:km|kms|kilomet(?:er|re)s?)\b/, kind: "km" },
  { re: /^(?:ml|millilit(?:er|re)s?)\b/, kind: "litres", scale: 1 / 1000 },
  { re: /^(?:litres?|liters?|ltrs?|l)\b/, kind: "litres" },
  { re: /^(?:%|percent\b|per cent\b)/, kind: "percent" },
];

/** Words that follow a number without being the thing counted. */
const NOT_A_NOUN = new Set([
  "a",
  "an",
  "the",
  "of",
  "to",
  "in",
  "on",
  "at",
  "by",
  "and",
  "or",
  "for",
  "per",
  "each",
  "every",
  "more",
  "times",
  "time",
  "x",
  "am",
  "pm",
  "out",
  "plus",
  "is",
  "k",
]);

/**
 * Every amount in the text: "6.5 hrs", "30 min", "2 litres", "65%", "130
 * lectures", "an hour", "half an hour". Counted things keep their noun.
 */
export function readQuantities(text: string): { quantities: Quantity[]; rest: string } {
  let rest = text;
  const out: Quantity[] = [];

  const half = take(rest, /\b(?:half an hour|half hour|30 mins? of an hour)\b/);
  if (half) {
    out.push({ value: 0.5, kind: "hours", text: half.match[0] });
    rest = half.rest;
  }
  const hourAndHalf = take(rest, /\b(an?|one|\d+) hours? and a half\b/);
  if (hourAndHalf) {
    out.push({ value: (numberOf(hourAndHalf.match[1]) ?? 1) + 0.5, kind: "hours", text: hourAndHalf.match[0] });
    rest = hourAndHalf.rest;
  }

  const re = new RegExp(`(^|[^\\w.:])(\\d+(?:\\.\\d+)?|(?:${WORD_NUMBERS}|an?)\\b)\\s*(%|[a-z][a-z'-]*)?(?:\\s+(tests?|papers?|questions?|sessions?|videos?|lectures?))?`, "g");
  let m: RegExpExecArray | null;
  const spans: [number, number][] = [];
  while ((m = re.exec(rest))) {
    const lead = m[1].length;
    const word = m[2];
    const value = numberOf(word);
    const after = m[3] ?? "";
    if (value === null || !after) continue;
    const isWord = !/^\d/.test(word);
    const tail = rest.slice(m.index + lead + word.length).trimStart();
    const unit = MEASURE_UNITS.find((u) => u.re.test(tail));
    const start = m.index + lead;
    if (unit) {
      const unitText = tail.match(unit.re)![0];
      const end = rest.indexOf(unitText, start + word.length) + unitText.length;
      out.push({ value: Math.round(value * (unit.scale ?? 1) * 1000) / 1000, kind: unit.kind, text: rest.slice(start, end).trim() });
      spans.push([start, end]);
      continue;
    }
    // "a"/"an" and spelled-out numbers only ever introduce a measure ("an
    // hour", "two litres"): "a book" isn't a count of one to aim for.
    if (isWord && (word === "a" || word === "an")) continue;
    if (after.length < 2 || NOT_A_NOUN.has(after)) continue;
    const noun = m[4] ? `${after} ${m[4]}` : after;
    const end = m.index + m[0].length;
    out.push({ value, kind: "count", noun, text: rest.slice(start, end).trim() });
    spans.push([start, end]);
  }
  for (const [a, b] of spans) rest = rest.slice(0, a) + " ".repeat(b - a) + rest.slice(b);
  return { quantities: out, rest };
}

/** "6 to 8 hours", "6-8 hours", "6 or 8 hours": two targets where one was expected. */
export function readRange(text: string): { low: number; high: number; text: string } | null {
  const m = text.match(/\b(\d+(?:\.\d+)?)\s*(?:-|to|or)\s*(\d+(?:\.\d+)?)\s*(?=[a-z%])/);
  if (!m) return null;
  const low = Number(m[1]);
  const high = Number(m[2]);
  return low === high ? null : { low: Math.min(low, high), high: Math.max(low, high), text: m[0].trim() };
}

/** "lectures" → "lecture", for "1 lecture". Only the regular English plurals. */
export function singular(noun: string): string {
  const words = noun.split(" ");
  const last = words[words.length - 1];
  const one = /ies$/.test(last)
    ? last.replace(/ies$/, "y")
    : /(ch|sh|ss|x|z)es$/.test(last)
      ? last.replace(/es$/, "")
      : /(ss|us|is)$/.test(last)
        ? last
        : last.replace(/s$/, "");
  words[words.length - 1] = one;
  return words.join(" ");
}

/* ── clock times ─────────────────────────────────────────────── */

export interface ClockRead {
  /** "HH:MM", 24-hour. */
  hhmm: string;
  text: string;
  /** False when the time was a bare hour whose AM or PM had to be assumed. */
  explicit: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

function to24(h: number, m: number, meridiem: string | undefined): string | null {
  if (m < 0 || m > 59) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    const pm = meridiem.startsWith("p");
    const hour = (h % 12) + (pm ? 12 : 0);
    return `${pad(hour)}:${pad(m)}`;
  }
  if (h < 0 || h > 23) return null;
  return `${pad(h)}:${pad(m)}`;
}

/**
 * A time of day: "6:30 AM", "6 am", "11 PM", "23:00", "noon", "midnight".
 * A bare "by 6" is left to `readBareHour`, since only the activity can say
 * whether it means morning or night.
 */
export function readClock(text: string): { clock: ClockRead | null; rest: string } {
  const tries: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    [/\b(\d{1,2})[:.](\d{2})\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/, (m) => to24(Number(m[1]), Number(m[2]), m[3])],
    [/\b(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/, (m) => to24(Number(m[1]), 0, m[2])],
    [/\b(\d{1,2}):(\d{2})\b(?!\s*(?:hours?|hrs?|h|minutes?|mins?)\b)/, (m) => to24(Number(m[1]), Number(m[2]), undefined)],
    [/\bnoon\b/, () => "12:00"],
    [/\bmidnight\b/, () => "00:00"],
  ];
  for (const [re, read] of tries) {
    const t = take(text, re);
    if (!t) continue;
    const hhmm = read(t.match);
    if (hhmm) return { clock: { hhmm, text: t.match[0].trim(), explicit: true }, rest: t.rest };
  }
  return { clock: null, rest: text };
}

/** "before 6", "by 11", "at 5": an hour with no AM or PM. */
export function readBareHour(text: string): { hour: number; text: string; rest: string } | null {
  const t = take(text, /\b(?:by|before|at|till|until|around|latest|no later than)\s+(\d{1,2})\b(?![:.\d]|\s*(?:hours?|hrs?|h|minutes?|mins?|km|kms|l|litres?|liters?|%|am|pm)\b)/);
  if (!t) return null;
  const hour = Number(t.match[1]);
  if (hour < 0 || hour > 24) return null;
  return { hour, text: t.match[0], rest: t.rest };
}

/* ── periods, deadlines and schedules ────────────────────────── */

const PERIODS: [RegExp, PeriodChoice][] = [
  [/\b(?:today|tonight)\b/, "today"],
  [/\b(?:this|the current) week\b|\b(?:by )?(?:the )?end of (?:the |this )?week\b|\bthis weekend\b/, "thisWeek"],
  [/\b(?:this|the current) month\b|\b(?:by )?(?:the )?end of (?:the |this )?month\b|\bmonth[- ]end\b/, "thisMonth"],
  [/\b(?:this|the current) quarter\b|\b(?:by )?(?:the )?end of (?:the |this )?quarter\b/, "thisQuarter"],
  [/\b(?:every|each|per|a) day\b|\bdaily\b|\beveryday\b/, "everyDay"],
  [/\b(?:every|each|per|a) week\b|\bweekly\b/, "everyWeek"],
  [/\b(?:every|each|per|a) month\b|\bmonthly\b/, "everyMonth"],
  [/\b(?:every|each|per|a) quarter\b|\bquarterly\b/, "everyQuarter"],
];

/** The time period a goal names: one-time ("this week") or repeating ("every week"). */
export function readPeriod(text: string): { choice: PeriodChoice; text: string; rest: string } | null {
  for (const [re, choice] of PERIODS) {
    const t = take(text, re);
    if (t) return { choice, text: t.match[0], rest: t.rest };
  }
  return null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_RE = "(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)";

function dayIndex(word: string): number {
  return DAY_NAMES.findIndex((d) => d.startsWith(word.slice(0, 3)));
}

function monthIndex(word: string): number {
  return MONTHS.indexOf(word.slice(0, 3));
}

export function addDaysISO(iso: ISODate, n: number): ISODate {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** The same day `n` months on, held to the month's last day (31 Jan + 1 month is 28 or 29 Feb). */
export function addMonthsISO(iso: ISODate, n: number): ISODate {
  const d = fromISODate(iso);
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return toISODate(new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last)));
}

function validDate(y: number, m: number, d: number): ISODate | null {
  const date = new Date(y, m, d);
  if (date.getFullYear() !== y || date.getMonth() !== m || date.getDate() !== d) return null;
  return toISODate(date);
}

/** The next day-of-month on or after today, rolling into next year when it has passed. */
function nextDate(today: ISODate, month: number, day: number, year?: number): { date: ISODate; past: boolean } | null {
  const t = fromISODate(today);
  if (year !== undefined) {
    const date = validDate(year, month, day);
    return date ? { date, past: date < today } : null;
  }
  const thisYear = validDate(t.getFullYear(), month, day);
  if (thisYear && thisYear >= today) return { date: thisYear, past: false };
  const next = validDate(t.getFullYear() + 1, month, day);
  return next ? { date: next, past: false } : null;
}

export interface DeadlineRead {
  date: ISODate;
  text: string;
  /** "in 40 days": counted from today, today included. */
  relative: boolean;
  /** An explicit date that has already gone. */
  past: boolean;
}

/**
 * An end date: "in 40 days", "within 2 weeks", "by 15 Dec", "before 31
 * March", "by Friday", "tomorrow", "by 2026-12-31", "by the end of the year".
 *
 * "In 40 days" counts today as the first of the 40, the way the Goals
 * Engine counts a window (both ends included), so the goal has exactly 40
 * days. "Before" a date means the day before it.
 */
export function readDeadline(text: string, today: ISODate): { deadline: DeadlineRead | null; rest: string } {
  const none = { deadline: null, rest: text };

  const rel = take(text, new RegExp(`\\b(?:in|within|over|in the next|over the next|for the next|during the next)\\s+(\\d+|${WORD_NUMBERS}|an?)\\s+(days?|weeks?|months?)\\b`));
  // "In a day" is a rate ("6 hours in a day"), never a deadline.
  if (rel && !(/^an?$/.test(rel.match[1]) && rel.match[2].startsWith("day"))) {
    const n = numberOf(rel.match[1]) ?? 0;
    const unit = rel.match[2];
    if (n >= 1 && n <= 3650) {
      const date = unit.startsWith("day")
        ? addDaysISO(today, n - 1)
        : unit.startsWith("week")
          ? addDaysISO(today, n * 7 - 1)
          : addDaysISO(addMonthsISO(today, n), -1);
      return { deadline: { date, text: rel.match[0], relative: true, past: false }, rest: rel.rest };
    }
  }

  const iso = take(text, /\b(?:(by|before|until|till|on|due)\s+)?(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const date = validDate(Number(iso.match[2]), Number(iso.match[3]) - 1, Number(iso.match[4]));
    if (date) {
      const end = iso.match[1] === "before" ? addDaysISO(date, -1) : date;
      return { deadline: { date: end, text: iso.match[0], relative: false, past: end < today }, rest: iso.rest };
    }
  }

  const dayMonth = take(text, new RegExp(`\\b(by|before|until|till|on|due|deadline)\\s+(?:the\\s+)?(\\d{1,2})\\s+(?:of\\s+)?${MONTH_RE}(?:,?\\s+(\\d{4}))?\\b`));
  const monthDay = dayMonth ? null : take(text, new RegExp(`\\b(by|before|until|till|on|due|deadline)\\s+${MONTH_RE}\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?\\b`));
  const dated = dayMonth ?? monthDay;
  if (dated) {
    const [day, month] = dayMonth ? [Number(dated.match[2]), monthIndex(dated.match[3])] : [Number(dated.match[3]), monthIndex(dated.match[2])];
    const year = dated.match[4] ? Number(dated.match[4]) : undefined;
    const found = month >= 0 ? nextDate(today, month, day, year) : null;
    if (found) {
      const end = dated.match[1] === "before" ? addDaysISO(found.date, -1) : found.date;
      return { deadline: { date: end, text: dated.match[0], relative: false, past: found.past || end < today }, rest: dated.rest };
    }
  }

  const tomorrow = take(text, /\b(?:by |before |until |till |for )?tomorrow\b/);
  if (tomorrow) {
    const date = tomorrow.match[0].startsWith("before") ? today : addDaysISO(today, 1);
    return { deadline: { date, text: tomorrow.match[0], relative: true, past: false }, rest: tomorrow.rest };
  }

  const weekday = take(text, new RegExp(`\\b(by|before|until|till|on|this|due)\\s+${DAY_RE}\\b`));
  if (weekday) {
    const want = dayIndex(weekday.match[2]);
    if (want >= 0) {
      const now = fromISODate(today).getDay();
      const date = addDaysISO(today, (want - now + 7) % 7);
      const end = weekday.match[1] === "before" ? addDaysISO(date, -1) : date;
      return { deadline: { date: end < today ? today : end, text: weekday.match[0], relative: true, past: false }, rest: weekday.rest };
    }
  }

  const yearEnd = take(text, /\b(?:by |before |until |till )?(?:the )?end of (?:the |this )?year\b|\bthis year\b|\bby year[- ]end\b/);
  if (yearEnd) {
    const y = fromISODate(today).getFullYear();
    return { deadline: { date: `${y}-12-31`, text: yearEnd.match[0], relative: false, past: false }, rest: yearEnd.rest };
  }

  const monthEnd = take(text, new RegExp(`\\b(?:by|before|until|till) (?:the )?(?:end of )?${MONTH_RE}\\b(?!\\s*\\d)`));
  if (monthEnd) {
    const month = monthIndex(monthEnd.match[1]);
    const t = fromISODate(today);
    const year = month < t.getMonth() ? t.getFullYear() + 1 : t.getFullYear();
    const last = new Date(year, month + 1, 0).getDate();
    const date = monthEnd.match[0].startsWith("before") ? addDaysISO(`${year}-${pad(month + 1)}-01`, -1) : `${year}-${pad(month + 1)}-${pad(last)}`;
    return { deadline: { date: date < today ? today : date, text: monthEnd.match[0], relative: false, past: false }, rest: monthEnd.rest };
  }

  return none;
}

export interface ScheduleRead {
  schedule: HabitSchedule;
  text: string;
}

/**
 * When a habit is due: "every day", "daily", "every weekday", "on weekends",
 * "on Mondays and Thursdays", "three times a week", "twice a week". "40
 * hours a week" is a weekly total, which is read separately (`readsWeeklyTotal`),
 * since it needs an amount to mean anything.
 */
export function readSchedule(text: string): { read: ScheduleRead | null; rest: string } {
  const times = take(text, /\b(\d|once|twice|thrice|one|two|three|four|five|six|seven)\s*(?:times?|days?|x|sessions?)?\s+(?:a|per|each|every|in a|of the)\s+week\b|\b(once|twice|thrice)\s+weekly\b/);
  if (times) {
    const word = times.match[1] ?? times.match[2];
    const n = word === "once" ? 1 : word === "twice" ? 2 : word === "thrice" ? 3 : numberOf(word) ?? 0;
    if (n >= 1 && n <= 7) {
      const schedule: HabitSchedule = n === 7 ? { kind: "daily" } : { kind: "weekly", timesPerWeek: n };
      return { read: { schedule, text: times.match[0] }, rest: times.rest };
    }
  }
  const weekdays = take(text, /\b(?:on |every |each )?weekdays?\b|\bmonday to friday\b|\bmon(?:day)?\s*-\s*fri(?:day)?\b/);
  if (weekdays) return { read: { schedule: { kind: "weekdays", days: [1, 2, 3, 4, 5] }, text: weekdays.match[0] }, rest: weekdays.rest };
  const weekends = take(text, /\b(?:on |every |each )?weekends?\b|\bsaturdays? and sundays?\b/);
  if (weekends) return { read: { schedule: { kind: "weekdays", days: [0, 6] }, text: weekends.match[0] }, rest: weekends.rest };

  const named = new RegExp(`\\b(?:on |every |each )?${DAY_RE}s?\\b`, "g");
  const found = [...text.matchAll(named)];
  if (found.length) {
    const days = [...new Set(found.map((m) => dayIndex(m[1])).filter((d) => d >= 0))].sort((a, b) => a - b);
    let rest = text;
    for (const m of found) rest = rest.replace(m[0], " ".repeat(m[0].length));
    if (days.length === 7) return { read: { schedule: { kind: "daily" }, text: found.map((m) => m[0]).join(" ") }, rest };
    if (days.length) return { read: { schedule: { kind: "weekdays", days }, text: found.map((m) => m[0].trim()).join(", ") }, rest };
  }

  const daily = take(text, /\b(?:every|each|per|a) (?:single )?(?:day|morning|evening|night)\b|\bdaily\b|\beveryday\b|\bnightly\b|\bevery morning\b/);
  if (daily) return { read: { schedule: { kind: "daily" }, text: daily.match[0] }, rest: daily.rest };
  return { read: null, rest: text };
}

/** "40 hours a week", "a total of 5 activities each week": a week's amount, not a count of days. */
export function readWeeklyTotal(text: string): { text: string; rest: string } | null {
  const t = take(text, /\b(?:in total |in all )?(?:a|per|each|every) week\b(?: in total)?|\bweekly total\b|\bweekly\b/);
  return t ? { text: t.match[0], rest: t.rest } : null;
}

/** A phrase that marks a total: "a total of", "in total". */
export function saysTotal(text: string): boolean {
  return /\b(?:a )?total of\b|\bin total\b|\bin all\b|\bweekly total\b/.test(text);
}

/* ── words for what was read ─────────────────────────────────── */

export const PERIOD_LABEL: Record<PeriodChoice, string> = {
  today: "Today",
  thisWeek: "This week",
  thisMonth: "This month",
  thisQuarter: "This quarter",
  everyDay: "Every day",
  everyWeek: "Every week",
  everyMonth: "Every month",
  everyQuarter: "Every quarter",
  byDate: "By a date",
  none: "No end date",
};

export function scheduleLabel(s: HabitSchedule): string {
  switch (s.kind) {
    case "daily":
      return "Every day";
    case "weekdays": {
      if (s.days.length === 5 && [1, 2, 3, 4, 5].every((d) => s.days.includes(d))) return "Every weekday";
      if (s.days.length === 2 && s.days.includes(0) && s.days.includes(6)) return "Weekends";
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return s.days.map((d) => names[d]).join(", ");
    }
    case "weekly":
      return `${s.timesPerWeek} ${s.timesPerWeek === 1 ? "day" : "days"} each week`;
    case "weeklyTotal":
      return "A total each week";
  }
}

/** "40 hours", "1 hour", "30 minutes", "2 litres", "65%", "130 lectures". */
export function quantityLabel(q: Pick<Quantity, "value" | "kind" | "noun">): string {
  const v = Math.round(q.value * 100) / 100;
  switch (q.kind) {
    case "hours":
      return `${v} ${v === 1 ? "hour" : "hours"}`;
    case "minutes":
      return `${v} ${v === 1 ? "minute" : "minutes"}`;
    case "km":
      return `${v} km`;
    case "litres":
      return `${v} ${v === 1 ? "litre" : "litres"}`;
    case "percent":
      return `${v}%`;
    case "count":
      return `${v} ${v === 1 && q.noun ? singular(q.noun) : q.noun ?? ""}`.trim();
  }
}
