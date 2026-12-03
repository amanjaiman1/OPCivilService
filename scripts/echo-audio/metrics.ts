/* PROJECT ECHO — error rates and number fidelity for transcripts. */
import { readQuantities } from "@/lib/echo/language/quantities";
import { tokenize } from "@/lib/echo/language/tokens";
import { phoneticKey, transliterate } from "@/lib/echo/language/transliterate";

/** Lower case, NFC, punctuation removed; Devanagari digits as 0-9. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)))
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function edits<T>(a: readonly T[], b: readonly T[]): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

export interface ErrorCounts {
  wordErrors: number;
  words: number;
  charErrors: number;
  chars: number;
}

export function errorCounts(reference: string, hypothesis: string): ErrorCounts {
  const r = normalizeText(reference);
  const h = normalizeText(hypothesis);
  const rw = r ? r.split(" ") : [];
  const hw = h ? h.split(" ") : [];
  const rc = [...r.replace(/ /g, "")];
  const hc = [...h.replace(/ /g, "")];
  return { wordErrors: edits(rw, hw), words: rw.length, charErrors: edits(rc, hc), chars: rc.length };
}

/**
 * The same counts with both texts in one loose Latin spelling (Devanagari transliterated,
 * then phonetic keys): a recogniser that writes "dhai ghante" for "ढाई घंटे" said the right
 * words in another script. Reported beside the plain rates, never instead of them.
 */
export function scriptNeutralCounts(reference: string, hypothesis: string): ErrorCounts {
  const latin = (t: string) =>
    normalizeText(t)
      .split(" ")
      .filter(Boolean)
      .map((w) => phoneticKey(transliterate(w)))
      .join(" ");
  return errorCounts(latin(reference), latin(hypothesis));
}

/** The amounts a text says, as Echo reads them: "duration:90", "volume:1.5". */
export function amountsOf(text: string): string[] {
  return readQuantities(tokenize(text))
    .map((q) => `${q.kind}:${Math.round(q.value * 1000) / 1000}`)
    .sort();
}

/** Whether a transcript carries exactly the amounts its reference does. */
export function amountsPreserved(reference: string, hypothesis: string): boolean {
  const a = amountsOf(reference);
  const b = amountsOf(hypothesis);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export const rate = (errors: number, total: number) => (total ? errors / total : 0);
