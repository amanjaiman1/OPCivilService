/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — which scripts the recogniser may write
   Echo reads English, romanised Hindi and Devanagari, nothing else. A
   multilingual Whisper asked for Hindi often writes Urdu (the two are
   one spoken language in two scripts), and smaller models drift into
   other scripts on unclear audio. Text in a script the interpreter
   can't read is lost anyway, so decoding is constrained to the scripts
   it can: a token that would write any other character is never
   chosen, and the next most likely token is taken instead.

   Byte-level BPE tokens can hold part of a character, so a token is
   checked twice: once alone when the filter is built (anything that
   can only ever write a disallowed character is banned outright), and
   again, joined to the unfinished character before it, when it is
   about to be chosen.
   ════════════════════════════════════════════════════════════════ */

/** Code point ranges the interpreter can read: Latin, Devanagari, punctuation, ₹ and fractions. */
const ALLOWED: readonly [number, number][] = [
  [0x09, 0x0a],
  [0x0d, 0x0d],
  [0x20, 0x7e],
  [0xa0, 0x17f],
  [0x900, 0x97f],
  [0x2000, 0x206f],
  [0x20a0, 0x20cf],
  [0x2150, 0x218f],
];

export function allowedCodePoint(cp: number): boolean {
  for (const [lo, hi] of ALLOWED) if (cp >= lo && cp <= hi) return true;
  return false;
}

function anyAllowedIn(lo: number, hi: number): boolean {
  for (const [a, b] of ALLOWED) if (a <= hi && b >= lo) return true;
  return false;
}

interface Parsed {
  /** Complete characters, as code points. */
  chars: number[];
  /** Bytes that can't start or continue a character where they are. */
  invalid: boolean;
  /** An unfinished character at the end. */
  tail: number[];
}

const expected = (lead: number) => (lead >= 0xf0 && lead <= 0xf4 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc2 && lead <= 0xdf ? 2 : 0);

/** Reads UTF-8 bytes; leading continuation bytes count as invalid unless `fromMiddle`, where they're skipped. */
function parse(bytes: readonly number[], fromMiddle: boolean): Parsed {
  const chars: number[] = [];
  let invalid = false;
  let i = 0;
  if (fromMiddle) while (i < bytes.length && (bytes[i] & 0xc0) === 0x80) i++;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b < 0x80) {
      chars.push(b);
      i++;
      continue;
    }
    const n = expected(b);
    if (n === 0) {
      invalid = true;
      i++;
      continue;
    }
    if (i + n > bytes.length) {
      for (let k = i + 1; k < bytes.length; k++) if ((bytes[k] & 0xc0) !== 0x80) invalid = true;
      return { chars, invalid, tail: bytes.slice(i) };
    }
    let cp = b & (0xff >> (n + 1));
    for (let k = 1; k < n; k++) {
      const c = bytes[i + k];
      if ((c & 0xc0) !== 0x80) invalid = true;
      cp = (cp << 6) | (c & 0x3f);
    }
    chars.push(cp);
    i += n;
  }
  return { chars, invalid, tail: [] };
}

/** The code points an unfinished character could still become. */
function tailRange(tail: readonly number[]): [number, number] {
  const n = expected(tail[0]);
  let lo = tail[0] & (0xff >> (n + 1));
  for (let k = 1; k < tail.length; k++) lo = (lo << 6) | (tail[k] & 0x3f);
  const missing = n - tail.length;
  const base = lo << (6 * missing);
  return [base, base + (1 << (6 * missing)) - 1];
}

export class ScriptFilter {
  /** 1 where a token can only ever write a character outside the allowed scripts. */
  readonly banned: Uint8Array;

  constructor(private readonly bytesOf: (id: number) => readonly number[], vocabularySize: number) {
    this.banned = new Uint8Array(vocabularySize);
    for (let id = 0; id < vocabularySize; id++) {
      const bytes = bytesOf(id);
      if (!bytes.length) continue;
      const p = parse(bytes, true);
      if (p.chars.some((c) => !allowedCodePoint(c))) this.banned[id] = 1;
      else if (p.tail.length && !anyAllowedIn(...tailRange(p.tail))) this.banned[id] = 1;
    }
  }

  /**
   * The unfinished character left after `id` follows `pending` (the unfinished character
   * so far), or null when that would write something outside the allowed scripts.
   */
  extend(pending: readonly number[], id: number): number[] | null {
    if (this.banned[id]) return null;
    const p = parse([...pending, ...this.bytesOf(id)], false);
    if (p.invalid) return null;
    if (p.chars.some((c) => !allowedCodePoint(c))) return null;
    if (p.tail.length && !anyAllowedIn(...tailRange(p.tail))) return null;
    return p.tail;
  }
}
