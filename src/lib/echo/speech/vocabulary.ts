/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — words the recogniser should expect
   A general speech model has never heard of Laxmikanth or CSAT. Whisper
   can be given text "said before" the audio, and spells names in it
   the way that text does, so a short list of exam vocabulary goes in
   front of every window the recogniser hears as English.

   The list is the syllabus and the standard books, the same for every
   account: nothing from a person's records goes into it unless the
   person turns that on (`withAccountTerms`), and even then only names
   (never notes, entries or numbers), capped, and only on the device.

   A prompt can make a model write a listed word that wasn't said, most
   of all on silence. Silence never reaches the model (vad.ts), and the
   benchmark reports runs with and without the prompt
   (docs/echo/AUDIO_BENCHMARKS.md).
   ════════════════════════════════════════════════════════════════ */

/** Exam vocabulary: the standard syllabus's subjects, books and frequent topics. */
export const DOMAIN_TERMS: readonly string[] = [
  "UPSC",
  "CSAT",
  "GS",
  "Prelims",
  "Mains",
  "Polity",
  "Laxmikanth",
  "Fundamental Rights",
  "Federalism",
  "Preamble",
  "DPSP",
  "Parliament",
  "Judiciary",
  "Modern History",
  "Art and Culture",
  "Geography",
  "Economy",
  "Ramesh Singh",
  "Spectrum",
  "NCERT",
  "Environment",
  "Ethics",
  "Essay",
  "Current Affairs",
  "International Relations",
  "Science and Technology",
  "Internal Security",
  "Indian Society",
  "Social Justice",
  "answer writing",
  "revision",
  "mock test",
  "meditation",
];

/** At most this many words of prompt: a quarter of Whisper's context, as the recogniser also caps it. */
export const MAX_PROMPT_WORDS = 48;

export interface VocabularyOptions {
  /** Names from the person's own records (subjects, books, topics), only when they turned it on. */
  withAccountTerms?: readonly string[];
}

/** Terms with case-insensitive duplicates and anything but plain names removed. */
function clean(terms: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of terms) {
    const t = raw.replace(/[\s]+/g, " ").trim();
    // A name, not a sentence: letters, digits, spaces, & and hyphens, a few words long.
    if (!t || t.length > 40 || !/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} &.'-]*$/u.test(t) || t.split(" ").length > 4) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function capped(terms: readonly string[]): string[] {
  const out: string[] = [];
  let words = 0;
  for (const t of terms) {
    const n = t.split(" ").length;
    if (words + n > MAX_PROMPT_WORDS) break;
    out.push(t);
    words += n;
  }
  return out;
}

/**
 * The prompt text: "UPSC, CSAT, Polity, Laxmikanth, …", capped. A person's own names, when
 * they turned that on, go first: they are what the general list can't know.
 */
export function vocabularyPrompt(options: VocabularyOptions = {}): string {
  return `${capped(clean([...(options.withAccountTerms ?? []), ...DOMAIN_TERMS])).join(", ")}.`;
}

/**
 * The prompt per detected language, as the app uses it: the vocabulary for English
 * speech, and none for Hindi. Measured on the development clips
 * (docs/echo/AUDIO_BENCHMARKS.md): the English list in front of Hindi speech made
 * Whisper base translate it into English, and a Hinglish list made both models put
 * commas between words. Hindi is transcribed without a prompt.
 */
export function vocabularyPrompts(options: VocabularyOptions = {}): { en: string } {
  return { en: vocabularyPrompt(options) };
}
