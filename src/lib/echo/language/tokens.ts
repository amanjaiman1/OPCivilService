import type { Token, TokenKind } from "../types";
import { DEVANAGARI, LEXICON_WORDS } from "./lexicon";
import { hasDevanagari, looseKey, transliterate } from "./transliterate";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — tokens
   Splits text into words, numbers and punctuation, keeping each
   token's offsets into the original text, so every proposal can point
   at the exact words it came from. A token's `norm` is what the rules
   read: lower case, Unicode-normalised, Devanagari digits as 0-9, and
   Devanagari words as their romanised spelling.
   ════════════════════════════════════════════════════════════════ */

const WORD = /[\p{L}\p{M}\p{N}]+(?:[.:'’/-][\p{L}\p{M}\p{N}]+)*|[^\s\p{L}\p{M}\p{N}]/gu;
const DEVA_DIGITS = "०१२३४५६७८९";
const NUKTA = /\u093c/g;
const PUNCT = /^[.,;:!?।॥…"“”'‘’()[\]{}]$/;

/** NFKC, lower case, no nukta: how Devanagari spellings are compared. */
function fold(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(NUKTA, "");
}

const DEVANAGARI_FOLDED = new Map(Object.entries(DEVANAGARI).map(([k, v]) => [fold(k), v] as const));

/** Lexicon words by loose key; a key two different words share is left out rather than guessed. */
const LOOSE_LEXICON = (() => {
  const map = new Map<string, string>();
  const clash = new Set<string>();
  for (const w of LEXICON_WORDS) {
    if (w.length < 3) continue;
    const k = looseKey(w);
    if (k.length < 3) continue;
    const was = map.get(k);
    if (was !== undefined && was !== w) clash.add(k);
    else map.set(k, w);
  }
  for (const k of clash) map.delete(k);
  return map;
})();

function normalizeWord(raw: string): string {
  let n = fold(raw);
  n = n.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
  const roman = DEVANAGARI_FOLDED.get(n);
  if (roman) return roman;
  // A Devanagari word the lexicon doesn't know is read through its Latin spelling, and as
  // the lexicon word it sounds like when there is exactly one (a recogniser's "गंता" is "ghanta").
  if (hasDevanagari(n)) {
    const latin = transliterate(raw.normalize("NFC").toLowerCase());
    return LOOSE_LEXICON.get(looseKey(latin)) ?? latin;
  }
  if (n === "a.m" || n === "a.m.") return "am";
  if (n === "p.m" || n === "p.m.") return "pm";
  if (n === "&") return "and";
  // "yesterday's", "Rahul's": the possessive says nothing about the record.
  return n.replace(/['’]s$/, "").replace(/['’]/g, "");
}

function kindOf(norm: string): TokenKind {
  if (/^\d+(?:[.:]\d+)?$/.test(norm) || /^\d+[/⁄]\d+$/.test(norm) || /^\p{No}$/u.test(norm)) return "number";
  if (PUNCT.test(norm)) return "punct";
  if (/^[\p{L}\p{M}\p{N}]/u.test(norm)) return "word";
  return "symbol";
}

/** Pieces of one matched run: hyphenated words apart, and "3hrs" as "3" + "hrs". */
function pieces(raw: string, start: number): { raw: string; start: number }[] {
  const out: { raw: string; start: number }[] = [];
  // An ISO date stays whole.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return [{ raw, start }];
  // Hyphens join words ("forty-five", "3-hour"); split them so each is read alone.
  let offset = 0;
  for (const part of raw.split("-")) {
    if (part) {
      // A number glued to a unit or a fraction: "3hrs", "1.5l", "45min", "1h30m", "11pm", "6:45am", "3½h".
      const re = /\d+(?:[.:]\d+)?|\p{No}|[^\d\p{No}]+/gu;
      const glued = /^[\d\p{No}]/u.test(part) && (/\p{L}/u.test(part) || /\p{No}/u.test(part)) ? part.match(re) : null;
      if (glued && glued.length > 1) {
        let p = 0;
        for (const g of glued) {
          out.push({ raw: g, start: start + offset + p });
          p += g.length;
        }
      } else {
        out.push({ raw: part, start: start + offset });
      }
    }
    offset += part.length + 1;
  }
  return out;
}

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const m of text.matchAll(WORD)) {
    const at = m.index ?? 0;
    for (const p of pieces(m[0], at)) {
      const norm = normalizeWord(p.raw);
      if (!norm) continue;
      tokens.push({ i: tokens.length, raw: p.raw, norm, start: p.start, end: p.start + p.raw.length, kind: kindOf(norm) });
    }
  }
  return tokens;
}

/** The normalised text, for display: the tokens' normal forms. */
export function normalizedText(tokens: Token[]): string {
  return tokens.map((t) => t.norm).join(" ").replace(/ ([.,;:!?।])/g, "$1");
}

/** Whether `phrase` starts at token `i` (by normal form). */
export function phraseAt(tokens: Token[], i: number, phrase: string[]): boolean {
  if (i + phrase.length > tokens.length) return false;
  for (let k = 0; k < phrase.length; k++) if (tokens[i + k].norm !== phrase[k]) return false;
  return true;
}

/** The longest of `phrases` that starts at token `i`, as its length, or 0. */
export function longestPhraseAt(tokens: Token[], i: number, phrases: string[][]): number {
  let best = 0;
  for (const p of phrases) if (p.length > best && phraseAt(tokens, i, p)) best = p.length;
  return best;
}

/** Whether any of `phrases` occurs anywhere in `tokens`. */
export function containsPhrase(tokens: Token[], phrases: string[][]): boolean {
  for (let i = 0; i < tokens.length; i++) if (longestPhraseAt(tokens, i, phrases)) return true;
  return false;
}

/** Normalised words of a record's name, for matching: "Polity & Governance" → ["polity", "and", "governance"]. */
export function nameTokens(name: string): string[] {
  return tokenize(name).filter((t) => t.kind === "word" || t.kind === "number").map((t) => t.norm);
}
