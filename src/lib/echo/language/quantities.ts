import type { Quantity, Token } from "../types";
import {
  EN_ARTICLES,
  EN_FRACTIONS,
  EN_NUMBERS,
  EN_SCALES,
  EN_TENS,
  HI_FRACTION_WORDS,
  HI_MODIFIERS,
  HI_NUMBERS,
  INCREMENTAL_WORDS,
  TODAY_WORDS,
  UNITS,
  YESTERDAY_WORDS,
  KAL,
  type UnitWord,
} from "./lexicon";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — numbers, amounts and clock times
   "three and a half hours" is 210 minutes, "dedh ghanta" 90, "teen
   ghante bees minute" 200, "half a litre" 0.5 L, "two additional
   kilometres" +2 km, "11:30 pm" a clock time. Canonical units:
   minutes, kilometres, litres, pages, kilograms. A number that isn't
   followed by a unit stays a bare count for the clause to interpret
   (a rating, a page, a goal's total), and a Hindi number word with no
   unit after it isn't read at all: "do" is also English.
   ════════════════════════════════════════════════════════════════ */

interface NumberRead {
  value: number;
  /** The token after the number. */
  next: number;
  /** Written in Hindi words, which need a unit to count. */
  hindi: boolean;
  /** Just "a"/"an": one, but only before a unit. */
  article: boolean;
  /** Already carries a fraction ("one and a half", "dedh"). */
  fractional: boolean;
}

const norm = (tokens: Token[], i: number) => tokens[i]?.norm ?? "";

function digitValue(text: string): number | null {
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const frac = /^(\d+)[/⁄](\d+)$/.exec(text);
  if (frac && Number(frac[2]) > 0) return Number(frac[1]) / Number(frac[2]);
  if (/^\p{No}$/u.test(text)) {
    const n = text.normalize("NFKC");
    const f = /^(\d+)⁄(\d+)$/.exec(n);
    if (f && Number(f[2]) > 0) return Number(f[1]) / Number(f[2]);
  }
  return null;
}

/** "and a half", "and half", "and a quarter", "and three quarters" at `i`: the fraction and the token after it. */
function trailingFraction(tokens: Token[], i: number): { value: number; next: number } | null {
  if (norm(tokens, i) !== "and") return null;
  let j = i + 1;
  if (EN_ARTICLES.has(norm(tokens, j))) j++;
  if (norm(tokens, j) === "three" && norm(tokens, j + 1).startsWith("quarter")) return { value: 0.75, next: j + 2 };
  const f = EN_FRACTIONS[norm(tokens, j)];
  return f !== undefined ? { value: f, next: j + 1 } : null;
}

function readEnglish(tokens: Token[], i: number, end: number): NumberRead | null {
  let j = i;
  let total = 0;
  let current = 0;
  let any = false;
  while (j < end) {
    const w = norm(tokens, j);
    if (EN_NUMBERS[w] !== undefined) {
      current += EN_NUMBERS[w];
      any = true;
      j++;
    } else if (EN_TENS[w] !== undefined) {
      current += EN_TENS[w];
      any = true;
      j++;
    } else if (EN_SCALES[w] !== undefined && any) {
      current = (current || 1) * EN_SCALES[w];
      if (EN_SCALES[w] >= 1000) {
        total += current;
        current = 0;
      }
      j++;
      // "one hundred and twenty"
      if (norm(tokens, j) === "and" && (EN_NUMBERS[norm(tokens, j + 1)] !== undefined || EN_TENS[norm(tokens, j + 1)] !== undefined)) j++;
    } else break;
  }
  if (!any) return null;
  let value = total + current;
  let fractional = false;
  const frac = trailingFraction(tokens, j);
  if (frac) {
    value += frac.value;
    j = frac.next;
    fractional = true;
  } else if (norm(tokens, j) === "quarters" || norm(tokens, j) === "quarter") {
    // "three quarters"
    value = value * 0.25;
    j++;
    fractional = true;
  }
  return { value, next: j, hindi: false, article: false, fractional };
}

/** A single spoken digit, in English or Hindi: "five", "paanch", "zero", "shunya". */
function digitWord(w: string): number | null {
  if (/^\d$/.test(w)) return Number(w);
  if (w === "zero" || w === "oh" || w === "shunya" || w === "shoonya") return 0;
  const en = EN_NUMBERS[w];
  if (en !== undefined && en < 10) return en;
  const hi = HI_NUMBERS[w];
  return hi !== undefined && hi < 10 ? hi : null;
}

const POINT = new Set(["point", "dot", "decimal", "poin", "pt"]);

/** "one point five", "ek point paanch", "2 point 2 5": the decimal digits after a whole number. */
function decimalTail(tokens: Token[], j: number, end: number): { value: number; next: number } | null {
  if (j >= end || !POINT.has(norm(tokens, j))) return null;
  let k = j + 1;
  let digits = "";
  while (k < end && digits.length < 3) {
    const d = digitWord(norm(tokens, k));
    if (d === null) break;
    digits += String(d);
    k++;
  }
  return digits ? { value: Number(`0.${digits}`), next: k } : null;
}

function readNumber(tokens: Token[], i: number, end: number): NumberRead | null {
  const whole = readWholeNumber(tokens, i, end);
  if (!whole || whole.fractional) return whole;
  const tail = decimalTail(tokens, whole.next, end);
  return tail ? { ...whole, value: whole.value + tail.value, next: tail.next, fractional: true, article: false } : whole;
}

function readWholeNumber(tokens: Token[], i: number, end: number): NumberRead | null {
  if (i >= end) return null;
  const w = norm(tokens, i);

  const d = digitValue(w);
  if (d !== null) {
    let value = d;
    let j = i + 1;
    let fractional = !Number.isInteger(d);
    // "3½": a whole number and a fraction sign.
    const sign = Number.isInteger(d) && j < end && /^\p{No}$/u.test(tokens[j]?.raw ?? "") ? digitValue(tokens[j].norm) : null;
    if (sign !== null && sign < 1) {
      value += sign;
      j++;
      fractional = true;
    }
    const frac = !fractional ? trailingFraction(tokens, j) : null;
    if (frac) {
      value += frac.value;
      j = frac.next;
      fractional = true;
    }
    return { value, next: j, hindi: false, article: false, fractional };
  }

  // Hindi: "saade teen", "sawa do", "paune do", or "sawa" alone (1¼).
  const mod = HI_MODIFIERS[w];
  if (mod !== undefined) {
    const after = norm(tokens, i + 1);
    const base = HI_NUMBERS[after] ?? digitValue(after) ?? EN_NUMBERS[after];
    if (base !== undefined && base !== null) return { value: base + mod, next: i + 2, hindi: true, article: false, fractional: true };
    if (mod > 0 && mod < 0.5) return { value: 1 + mod, next: i + 1, hindi: true, article: false, fractional: true };
    return null;
  }
  if (HI_FRACTION_WORDS[w] !== undefined) return { value: HI_FRACTION_WORDS[w], next: i + 1, hindi: true, article: false, fractional: true };
  if (HI_NUMBERS[w] !== undefined && EN_NUMBERS[w] === undefined) return { value: HI_NUMBERS[w], next: i + 1, hindi: true, article: false, fractional: false };

  // English: "half", "a half", "a quarter".
  if (EN_FRACTIONS[w] !== undefined && w !== "quarters") return { value: EN_FRACTIONS[w], next: i + 1, hindi: false, article: false, fractional: true };
  if (EN_ARTICLES.has(w)) {
    const f = EN_FRACTIONS[norm(tokens, i + 1)];
    if (f !== undefined) return { value: f, next: i + 2, hindi: false, article: false, fractional: true };
    return { value: 1, next: i + 1, hindi: false, article: true, fractional: false };
  }
  return readEnglish(tokens, i, end);
}

function unitAt(tokens: Token[], i: number): UnitWord | null {
  return UNITS[norm(tokens, i)] ?? null;
}

const span = (tokens: Token[], from: number, to: number): [number, number] => [tokens[from].start, tokens[to - 1].end];

/** What a unit word measures, and how to bring a value to the canonical unit. */
function canonical(unit: UnitWord, value: number): Pick<Quantity, "kind" | "value" | "unit"> {
  switch (unit) {
    case "hour":
      return { kind: "duration", value: value * 60, unit: "minute" };
    case "minute":
      return { kind: "duration", value, unit: "minute" };
    case "km":
      return { kind: "distance", value, unit: "km" };
    case "metre":
      return { kind: "distance", value: value / 1000, unit: "km" };
    case "liter":
      return { kind: "volume", value, unit: "liter" };
    case "ml":
      return { kind: "volume", value: value / 1000, unit: "liter" };
    case "page":
      return { kind: "pages", value, unit: "page" };
    case "kg":
      return { kind: "weight", value, unit: "kg" };
    default:
      // Units the app doesn't store (miles, pounds, glasses) and goal counts (chapters, lectures).
      return { kind: "count", value, unit: "count" };
  }
}

/** Whether the words before `i` mark an amount on top of what's recorded. */
function incrementalBefore(tokens: Token[], i: number, floor: number): boolean {
  for (let k = i - 1; k >= Math.max(floor, i - 2); k--) {
    const w = norm(tokens, k);
    if (INCREMENTAL_WORDS.has(w)) return true;
    if (w === "aur") {
      // "aur do ghante" after a pronoun, a date or at the start is "two more
      // hours"; between two amounts ("3 ghante polity aur 2 ghante") it's "and".
      const prev = norm(tokens, k - 1);
      return k - 1 < floor || ["maine", "main", "i", "aaj", "aj", "today"].includes(prev) || YESTERDAY_WORDS.has(prev) || KAL.has(prev) || TODAY_WORDS.has(prev) || tokens[k - 1]?.kind === "punct";
    }
    if (tokens[k].kind === "number") break;
  }
  return false;
}

const isClockDigits = (w: string) => /^\d{1,2}[:.]\d{2}$/.test(w) && Number(w.split(/[:.]/)[1]) < 60;
const MERIDIEM: Record<string, "am" | "pm"> = { am: "am", pm: "pm", a: "am", p: "pm" };
const CLOCK_LEADS = new Set(["at", "by", "around", "till", "until", "before", "after"]);
const CLOCK_TAILS = new Set(["baje", "oclock", "o'clock"]);

/** An hour said in words: one to twelve. */
function hourWord(w: string): number | null {
  const n = EN_NUMBERS[w];
  return n !== undefined && n >= 1 && n <= 12 ? n : null;
}

/** Minutes said in words after an hour: "thirty", "forty five", "oh five", "fifteen". */
function minuteWords(tokens: Token[], j: number, end: number): { minutes: number; next: number } | null {
  const w = norm(tokens, j);
  if ((w === "oh" || w === "o") && j + 1 < end) {
    const d = EN_NUMBERS[norm(tokens, j + 1)];
    if (d !== undefined && d >= 1 && d <= 9) return { minutes: d, next: j + 2 };
    return null;
  }
  const tens = EN_TENS[w];
  if (tens !== undefined && tens <= 50) {
    const unit = EN_NUMBERS[norm(tokens, j + 1)];
    if (unit !== undefined && unit >= 1 && unit <= 9) return { minutes: tens + unit, next: j + 2 };
    return { minutes: tens, next: j + 1 };
  }
  const teen = EN_NUMBERS[w];
  if (teen !== undefined && teen >= 10 && teen <= 19) return { minutes: teen, next: j + 1 };
  return null;
}

/**
 * A clock time said in English words: "eleven thirty", "six forty five pm",
 * "half past eleven", "quarter to seven", "eleven o'clock". Without AM/PM it
 * needs a lead word ("at", "by") or "o'clock", as digits do.
 */
function readWordClock(tokens: Token[], i: number, end: number): Quantity | null {
  const leadBefore = CLOCK_LEADS.has(norm(tokens, i - 1));
  const w = norm(tokens, i);
  let hours: number | null = null;
  let minutes = 0;
  let j = i;
  if ((w === "half" || w === "quarter") && norm(tokens, i + 1) === "past" && hourWord(norm(tokens, i + 2)) !== null) {
    hours = hourWord(norm(tokens, i + 2));
    minutes = w === "half" ? 30 : 15;
    j = i + 3;
  } else if (w === "quarter" && norm(tokens, i + 1) === "to" && hourWord(norm(tokens, i + 2)) !== null) {
    const h = hourWord(norm(tokens, i + 2)) as number;
    hours = h === 1 ? 12 : h - 1;
    minutes = 45;
    j = i + 3;
  } else {
    hours = hourWord(w);
    if (hours === null) return null;
    j = i + 1;
    const mins = minuteWords(tokens, j, end);
    if (mins) {
      minutes = mins.minutes;
      j = mins.next;
    }
  }
  if (hours === null) return null;
  const mer = MERIDIEM[norm(tokens, j)];
  const tail = CLOCK_TAILS.has(norm(tokens, j));
  if (!mer && !tail && !leadBefore) return null;
  // "at six hours" is not a time; "at eleven thirty" is.
  if (!mer && !tail && unitAt(tokens, j)) return null;
  const last = mer || tail ? j + 1 : j;
  const value = mer ? ((hours % 12) + (mer === "pm" ? 12 : 0)) * 60 + minutes : hours * 60 + minutes;
  return {
    kind: "clock",
    value,
    unit: "clock",
    span: span(tokens, i, last),
    tokens: [i, last],
    text: tokens.slice(i, last).map((t) => t.raw).join(" "),
    incremental: false,
    clock: { hours, minutes, meridiem: mer ?? null, ...(!mer && !tail ? { leadOnly: true } : {}) },
  };
}

/** A clock time starting at `i`: "11:30 pm", "11pm", "at 11:30", "saade gyarah baje", "midnight", "eleven thirty". */
function readClock(tokens: Token[], i: number, end: number): Quantity | null {
  const w = norm(tokens, i);
  if (w === "midnight" || w === "noon") {
    const hours = w === "midnight" ? 0 : 12;
    return { kind: "clock", value: hours * 60, unit: "clock", span: span(tokens, i, i + 1), tokens: [i, i + 1], text: tokens[i].raw, incremental: false, clock: { hours, minutes: 0, meridiem: w === "midnight" ? "am" : "pm" } };
  }
  const words = readWordClock(tokens, i, end);
  if (words) return words;
  const leadBefore = CLOCK_LEADS.has(norm(tokens, i - 1));
  let hours: number | null = null;
  let minutes = 0;
  let j = i;
  if (isClockDigits(w)) {
    const [h, m] = w.split(/[:.]/).map(Number);
    hours = h;
    minutes = m;
    j = i + 1;
  } else if (/^\d{1,2}$/.test(w)) {
    hours = Number(w);
    j = i + 1;
  } else {
    // Hindi clock: [sawa|saade|paune] <number> baje.
    const n = readNumber(tokens, i, end);
    if (n && norm(tokens, n.next) === "baje" && n.value > 0 && n.value < 24) {
      hours = Math.floor(n.value);
      minutes = Math.round((n.value - hours) * 60);
      j = n.next;
    } else return null;
  }
  if (hours === null || hours > 23) return null;
  const mer = MERIDIEM[norm(tokens, j)];
  const tail = CLOCK_TAILS.has(norm(tokens, j));
  if (!mer && !tail && !leadBefore) return null;
  // "at 3 hours" is a duration, not a time.
  if (!mer && !tail && unitAt(tokens, j)) return null;
  const last = mer || tail ? j + 1 : j;
  if (mer && (hours < 1 || hours > 12)) return null;
  const value = mer ? ((hours % 12) + (mer === "pm" ? 12 : 0)) * 60 + minutes : hours * 60 + minutes;
  return {
    kind: "clock",
    value,
    unit: "clock",
    span: span(tokens, i, last),
    tokens: [i, last],
    text: tokens.slice(i, last).map((t) => t.raw).join(" "),
    incremental: false,
    clock: { hours, minutes, meridiem: mer ?? null, ...(!mer && !tail ? { leadOnly: true } : {}) },
  };
}

/**
 * Every amount and clock time in `tokens[from, to)`, left to right,
 * without overlaps.
 */
export function readQuantities(tokens: Token[], from = 0, to = tokens.length): Quantity[] {
  const out: Quantity[] = [];
  let i = from;
  while (i < to) {
    const clock = readClock(tokens, i, to);
    if (clock) {
      out.push(clock);
      i = clock.tokens[1];
      continue;
    }

    // "another litre", "one more hour", "another hour": an implicit one.
    const w = norm(tokens, i);
    if ((w === "another" || w === "extra") && unitAt(tokens, i + 1)) {
      const unit = unitAt(tokens, i + 1)!;
      out.push({ ...canonical(unit, 1), span: span(tokens, i, i + 2), tokens: [i, i + 2], text: tokens.slice(i, i + 2).map((t) => t.raw).join(" "), incremental: true, sourceUnit: tokens[i + 1].norm });
      i += 2;
      continue;
    }

    const n = readNumber(tokens, i, to);
    if (!n) {
      i++;
      continue;
    }
    let j = n.next;
    let incremental = incrementalBefore(tokens, i, from);
    // "two more hours", "two additional kilometres", "do aur ghante".
    if (INCREMENTAL_WORDS.has(norm(tokens, j)) || (norm(tokens, j) === "aur" && unitAt(tokens, j + 1))) {
      incremental = true;
      j++;
    }
    // "a quarter of an hour", "half of a litre": a fraction of a unit.
    if (n.fractional && n.value < 1 && norm(tokens, j) === "of") {
      const art = EN_ARTICLES.has(norm(tokens, j + 1)) ? 1 : 0;
      if (unitAt(tokens, j + 1 + art)) j += 1 + art;
    }
    // "half an hour", "half a litre".
    if (EN_ARTICLES.has(norm(tokens, j)) && unitAt(tokens, j + 1)) j++;
    const unit = unitAt(tokens, j);
    if (!unit) {
      if (n.hindi || n.article) {
        i = n.next;
        continue;
      }
      out.push({ kind: "count", value: n.value, unit: "count", span: span(tokens, i, n.next), tokens: [i, n.next], text: tokens.slice(i, n.next).map((t) => t.raw).join(" "), incremental });
      i = n.next;
      continue;
    }
    let value = n.value;
    let k = j + 1;
    // "an hour and a half", "two hours and a quarter".
    if (!n.fractional) {
      const frac = trailingFraction(tokens, k);
      if (frac) {
        value += frac.value;
        k = frac.next;
      }
    }
    const q: Quantity = { ...canonical(unit, value), span: [0, 0], tokens: [i, k], text: "", incremental, sourceUnit: tokens[j].norm };
    // Hours, then minutes: "1 hour 45 minutes", "one hour and forty-five minutes", "teen ghante bees minute", "1h30m".
    if (unit === "hour") {
      let m = k;
      if (norm(tokens, m) === "and" || norm(tokens, m) === "aur" || norm(tokens, m) === ",") m++;
      const mins = readNumber(tokens, m, to);
      const minUnit = mins ? norm(tokens, mins.next) : "";
      if (mins && !mins.article && (UNITS[minUnit] === "minute" || minUnit === "m")) {
        q.value += mins.value;
        k = mins.next + 1;
      }
    }
    // "two hours more", "ek litre aur (paani)": on top. "aur" before another amount is "and".
    const after = norm(tokens, k + 1);
    const amountNext = Boolean(tokens[k + 1]) && (tokens[k + 1].kind === "number" || digitWord(after) !== null || readWholeNumber(tokens, k + 1, to) !== null);
    if (norm(tokens, k) === "more" || (norm(tokens, k) === "aur" && !amountNext)) {
      q.incremental = true;
      k++;
    }
    q.tokens = [i, k];
    q.span = span(tokens, i, k);
    q.text = tokens.slice(i, k).map((t) => t.raw).join(" ");
    out.push(q);
    i = k;
  }
  return out;
}

/** The unit word a count was said in, when the app doesn't store that unit (miles, pounds, glasses). */
export function unsupportedUnit(q: Quantity): "mile" | "pound" | "glass" | null {
  if (q.kind !== "count" || !q.sourceUnit) return null;
  const u = UNITS[q.sourceUnit];
  return u === "mile" || u === "pound" || u === "glass" ? u : null;
}

/** "page 250", "on page 250", "page no. 250", "panna 250": an absolute page, as the token range and number. */
export function readPageNumber(tokens: Token[], from: number, to: number): { page: number; tokens: [number, number] } | null {
  for (let i = from; i < to; i++) {
    const w = norm(tokens, i);
    if (w !== "page" && w !== "pg" && w !== "panna") continue;
    let j = i + 1;
    if (["no", "number", "num", "."].includes(norm(tokens, j))) j++;
    if (norm(tokens, j) === ".") j++;
    const n = digitValue(norm(tokens, j));
    if (n !== null && Number.isInteger(n)) return { page: n, tokens: [i, j + 1] };
    // "page two hundred and fifty": a page number said in words.
    const words = n === null ? readEnglish(tokens, j, to) : null;
    if (words && Number.isInteger(words.value) && !words.fractional) return { page: words.value, tokens: [i, words.next] };
  }
  return null;
}
