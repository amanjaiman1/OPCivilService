import type { Tense, Token } from "../types";
import { FUTURE_WORDS, PAST_WORDS, PRESENT_WORDS } from "./lexicon";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — tense from grammatical evidence
   "kal" is yesterday or tomorrow, and only the verb can tell. English
   marks the past with "did", "-ed" and irregular forms. Hindi, typed or
   transcribed in either script, marks it in several ways, and a clause
   usually carries more than one:

     ergative subject   maine, humne, usne…: used only with a completed
                        (perfective) action, so a strong past signal
     past auxiliary     tha, thi, the
     perfective verb    padha/padhi/padhe, kiya/kiye, lagaya/lagayi,
                        dauda, piya, soya…, and the compounds "kar
                        liya", "ho gaya"
     light verb, final  "revise ki", "running ki": "ki" is a past verb
                        only at the end of its clause; in the middle
                        ("polity ki book") it means "of"
     future             -unga/-ungi/-enge/-ega/-egi, "will"
     obligation         "padhna hai", "karni hai": something still to do

   The evidence is counted; the tense is the one with more of it, and a
   clause with none stays "unknown", so "kal" stays ambiguous instead
   of being guessed.
   ════════════════════════════════════════════════════════════════ */

/** Pronouns with the ergative "-ne", which Hindi uses only with completed actions. */
const ERGATIVE = new Set(["maine", "mene", "humne", "hamne", "tumne", "aapne", "usne", "unhone", "unhonne", "inhone", "isne", "kisne"]);
// Not "the": it is also the English article.
const PAST_AUX = new Set(["tha", "thi", "thaa", "thee", "thin"]);
const FUTURE_AUX = new Set(["hoga", "hogi", "honge", "hoge"]);
const OBLIGATION_AUX = new Set(["hai", "hain"]);

/** Verb stems ending in a consonant: the perfective adds -a, -i or -e (padh → padha, padhi, padhe). */
// Stems whose forms are also English words ("mil" → "mile", "rat" → "rate") are left out.
const CONSONANT_STEMS = [
  "padh", "likh", "dekh", "sun", "seekh", "sikh", "khel", "uth", "jag", "bhag", "bhaag", "daud", "chal", "nikal", "baith",
  "pahunch", "ruk", "lag", "ghum", "ghoom", "tair", "samajh", "bol", "jeet", "haar",
];
/** Verb stems ending in a vowel: the perfective adds -ya, -yi or -ye (so → soya, pi → piya, dohra → dohraya). */
const VOWEL_STEMS = ["so", "pi", "kha", "dohra", "bana", "padha", "sula", "bita", "nibha", "naha", "dho"];
/** Irregular perfectives. */
const IRREGULAR_PAST = ["kiya", "kiye", "kari", "kara", "kiyaa", "gaya", "gayi", "gaye", "gai", "hua", "hui", "hue", "liya", "liye", "diya", "diye", "piya", "piye", "khatam"];
/** Second parts of compound verbs that mark a completed action: "kar liya", "ho gaya", "padh liya". */
const COMPLETIVE = ["liya", "li", "liye", "gaya", "gayi", "gaye", "diya", "di", "diye", "chuka", "chuki", "chuke", "daala", "dali"];
/** "ki", "li", "di": past verbs only at the end of their clause. */
const FINAL_ONLY_PAST = new Set(["ki", "kii", "li", "di"]);

/**
 * A loose sound key for romanised and transliterated Hindi: long vowels
 * shortened, a "y" between vowels dropped. "lagayi", "lagaayi" and the
 * transliterated "lagai" (लगाई) share one key.
 */
export function soundKey(word: string): string {
  return word
    .toLowerCase()
    .replace(/aa+/g, "a")
    .replace(/(?:ee|ii)+/g, "i")
    .replace(/(?:oo|uu)+/g, "u")
    .replace(/([aeiou])y(?=[aeiou])/g, "$1")
    .replace(/([aeiou])\1+/g, "$1");
}

function perfectiveForms(): Set<string> {
  const forms = new Set<string>(IRREGULAR_PAST);
  for (const s of CONSONANT_STEMS) for (const e of ["a", "aa", "i", "ii", "e", "ee"]) forms.add(s + e);
  for (const s of VOWEL_STEMS) for (const e of ["ya", "yaa", "yi", "yii", "ye", "i", "ii", "e"]) forms.add(s + e);
  // Causatives of consonant stems: lag → lagaya, lagayi.
  for (const s of CONSONANT_STEMS) for (const e of ["aya", "ayi", "aye", "ai"]) forms.add(s + e);
  return forms;
}

const PERFECTIVE = perfectiveForms();
const PERFECTIVE_KEYS = new Set([...PERFECTIVE].map(soundKey));
/** Not verbs, whatever their ending. */
const NOT_VERBS = new Set(["kahi", "sahi", "nahi", "nahin", "abhi", "kabhi", "bhi", "sabhi", "wahi", "yahi", "vahi", "koi", "kai", "bhai", "kal", "aaj", "aj", "subah", "raat", "din", "mein", "me", "se", "ko", "ka", "ke", "ne"]);

function isPerfective(w: string): boolean {
  if (w.length < 3 || NOT_VERBS.has(w)) return false;
  return PERFECTIVE.has(w) || PERFECTIVE_KEYS.has(soundKey(w));
}

const FUTURE_ENDING = /(?:unga|ungi|unge|enge|oge|ogi|ega|egi|ayega|ayegi|aunga|aungi)$/;
const INFINITIVE = /(?:na|ni|ne|naa)$/;
const CLAUSE_END = new Set([".", ",", "!", "?", ";", "।", "aur", "and", "fir", "phir", "then", "but", "lekin", "par"]);

export interface TenseReading {
  tense: Tense;
  evidence: string[];
}

/** The tense of a run of tokens, with the words that decided it. */
export function readTense(tokens: Token[]): TenseReading {
  let past = 0;
  let future = 0;
  let present = 0;
  const evidence: string[] = [];
  const words = tokens.filter((t) => t.kind !== "symbol");
  for (let k = 0; k < words.length; k++) {
    const t = words[k];
    const w = t.norm;
    const next = words[k + 1]?.norm;
    const atEnd = k === words.length - 1 || (next !== undefined && CLAUSE_END.has(next));
    if (t.kind === "punct") continue;
    if (FUTURE_WORDS.has(w) || FUTURE_AUX.has(w) || (w.length > 4 && FUTURE_ENDING.test(w))) {
      future++;
      evidence.push(`future:${w}`);
    } else if (INFINITIVE.test(w) && w.length > 3 && next !== undefined && OBLIGATION_AUX.has(next)) {
      // "padhna hai", "karni hai": still to be done.
      future++;
      evidence.push(`obligation:${w}`);
    } else if (ERGATIVE.has(w)) {
      past += 2;
      evidence.push(`ergative:${w}`);
    } else if (PAST_AUX.has(w)) {
      past += 2;
      evidence.push(`past_aux:${w}`);
    } else if (PAST_WORDS.has(w) || (t.kind === "word" && w.length > 4 && /ed$/.test(w))) {
      past++;
      evidence.push(`past:${w}`);
    } else if (FINAL_ONLY_PAST.has(w)) {
      if (atEnd && k > 0) {
        past++;
        evidence.push(`past_final:${w}`);
      }
    } else if (COMPLETIVE.includes(w) && k > 0) {
      past++;
      evidence.push(`completive:${w}`);
    } else if (t.kind === "word" && isPerfective(w)) {
      past++;
      evidence.push(`perfective:${w}`);
    } else if (PRESENT_WORDS.has(w)) {
      present++;
      evidence.push(`present:${w}`);
    }
  }
  const tense: Tense = future > past ? "future" : past ? "past" : present ? "present" : "unknown";
  return { tense, evidence };
}
