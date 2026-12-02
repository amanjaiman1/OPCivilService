/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Devanagari to a loose Latin spelling
   A local recogniser writes Hindi speech in Devanagari, and English
   words said in a Hindi sentence often come out in Devanagari too
   ("पॉलिटी" for Polity, "लगाई" for lagayi). The interpreter's rules are
   written for Latin letters, so a Devanagari word the lexicon doesn't
   know is read through this transliteration: consonants with their
   inherent "a", vowel signs, nasal marks, and the final "a" dropped as
   Hindi drops it in speech.

   It is for matching only. The transcript the person sees and edits
   keeps their script; nothing is rewritten.
   ════════════════════════════════════════════════════════════════ */

const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e", ऎ: "e", ऒ: "o",
};
const SIGNS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e", "ॆ": "e", "ॊ": "o",
};
const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh",
  ष: "sh", स: "s", ह: "h", ळ: "l", क़: "q", ख़: "kh", ग़: "g", ज़: "z", फ़: "f", य़: "y",
  // As Hinglish is usually typed ("padhai", "daud"), not as pronounced ("parhai", "daur").
  ड़: "d", ढ़: "dh",
};
const VIRAMA = "्";
const NUKTA = "़";
const NASAL = new Set(["ं", "ँ"]);
const VISARGA = "ः";

/** Whether a string has any Devanagari letter. */
export function hasDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

/**
 * A loose Latin spelling of one Devanagari word, lower case:
 * "पॉलिटी" → "politee", "लगाई" → "lagaai", "किलोमीटर" → "kilomeetar".
 * Anything that isn't Devanagari is kept as it is.
 */
export function transliterate(word: string): string {
  const chars = [...word.normalize("NFC")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    // A consonant written with a separate nukta: क + ़ → क़.
    if (chars[i + 1] === NUKTA && CONSONANTS[c + NUKTA]) {
      c = c + NUKTA;
      i++;
    }
    const consonant = CONSONANTS[c];
    if (consonant !== undefined) {
      out += consonant;
      const next = chars[i + 1];
      if (next === VIRAMA) {
        i++;
        continue;
      }
      if (next !== undefined && SIGNS[next] !== undefined) continue;
      // The inherent vowel, except at the end of a word, where speech drops it.
      const atEnd = i === chars.length - 1 || (NASAL.has(next ?? "") && i + 1 === chars.length - 1);
      if (!atEnd) out += "a";
      continue;
    }
    if (VOWELS[c] !== undefined) out += VOWELS[c];
    else if (SIGNS[c] !== undefined) out += SIGNS[c];
    else if (NASAL.has(c)) out += "n";
    else if (c === VISARGA) out += "h";
    else if (c === VIRAMA || c === NUKTA || c === "\u200d" || c === "\u200c") continue;
    else if (/[०-९]/.test(c)) out += String("०१२३४५६७८९".indexOf(c));
    else out += c.toLowerCase();
  }
  return out;
}

/**
 * A spelling-insensitive key for comparing a transliterated word with an
 * English or romanised one: long vowels shortened, f/ph, v/w, k/c/q,
 * j/z and doubled letters folded, a final "y" read as "i". "politee",
 * "politi" and "polity" share "politi"; "economy" and "ikonomee" don't
 * (vowels differ), which is why the lexicon spells common names out.
 */
export function phoneticKey(word: string): string {
  return word
    .toLowerCase()
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/ck/g, "k")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/x/g, "ks")
    .replace(/aa+/g, "a")
    .replace(/(?:ee|ii)+/g, "i")
    .replace(/(?:oo|uu)+/g, "u")
    .replace(/y$/g, "i")
    .replace(/([a-z])\1+/g, "$1");
}

/**
 * The consonants of a key, in order: a last resort for names whose
 * vowels a transliteration can't recover ("फेडरलिज्म" → "fdrljm",
 * "federalism" → "fdrlsm"). Too collision-prone to resolve anything by
 * itself: a match on it always needs a confirmation.
 */
export function consonantSkeleton(word: string): string {
  return phoneticKey(word)
    .replace(/[aeiouy]/g, "")
    .replace(/h/g, "")
    .replace(/s/g, "j")
    .replace(/([a-z])\1+/g, "$1");
}

/**
 * A key that also ignores aspiration and vowel quality, for matching a
 * recogniser's Devanagari spelling of a known word: "गंता" and "घंटा"
 * (ghanta), "पड़ी" and "पढ़ी" (padhi) share one. Used only against the
 * interpreter's own lexicon, never against a person's records.
 */
export function looseKey(word: string): string {
  return phoneticKey(word)
    .replace(/([bcdfgjklmnpqrstvz])h/g, "$1")
    .replace(/[aeiou]+/g, (v) => v[0])
    .replace(/([a-z])\1+/g, "$1");
}
