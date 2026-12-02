/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — putting window transcripts together
   Windows cut without a pause overlap by a second, so the words at the
   boundary are heard twice. This removes the repeat: the longest run of
   words (up to eight) that ends the previous text and starts the next,
   compared without case or punctuation, allowing one differing word in
   runs of three or more (a word cut in half at the edge). Nothing else
   is changed: no word is added, corrected or reordered.
   ════════════════════════════════════════════════════════════════ */

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/** `next` with the words it repeats from the end of `prev` removed. */
export function dropOverlap(prev: string, next: string, maxWords = 8): string {
  const a = prev.split(/\s+/).filter(Boolean);
  const b = next.split(/\s+/).filter(Boolean);
  const limit = Math.min(maxWords, a.length, b.length);
  for (let k = limit; k >= 1; k--) {
    let mismatches = 0;
    for (let i = 0; i < k; i++) if (norm(a[a.length - k + i]) !== norm(b[i])) mismatches++;
    if (mismatches === 0 || (k >= 3 && mismatches === 1 && norm(b[k - 1]) === norm(a[a.length - 1]))) return b.slice(k).join(" ");
  }
  return b.join(" ");
}

export interface WindowText {
  windowIndex: number;
  text: string;
  /** Shares audio with the window before it. */
  overlapsPrevious: boolean;
}

/** One text for windows in order, each window once (a later result for a window replaces the earlier one). */
export function joinWindows(parts: readonly WindowText[]): string {
  const byIndex = new Map<number, WindowText>();
  for (const p of parts) byIndex.set(p.windowIndex, p);
  const ordered = [...byIndex.values()].sort((x, y) => x.windowIndex - y.windowIndex);
  let text = "";
  for (const p of ordered) {
    const piece = p.overlapsPrevious && text ? dropOverlap(text, p.text) : p.text.trim();
    if (!piece) continue;
    text = text ? `${text} ${piece}` : piece;
  }
  return text.trim();
}

/**
 * Phrases Whisper is known to produce from silence or noise when it hears
 * no words (learned from subtitles). Dropped only when the audio held
 * less than 1.5 s of detected speech; said deliberately in a longer
 * recording, they are kept.
 */
const SILENCE_PHRASES = [
  "thank you", "thanks for watching", "thank you for watching", "subscribe", "please subscribe", "bye", "you", "so", "okay",
  "subtitles by the amaraorg community", "धन्यवाद", "शुक्रिया", "शुक्रिया देखने के लिए", "सब्सक्राइब", "thank you so much",
];

/**
 * Whisper's own test for "nothing was said": its no-speech probability above 0.6 and a
 * mean token log-probability below -1 (the reference decoder's thresholds). The text it
 * wrote anyway is dropped.
 */
export function heardNothing(noSpeechProbability: number, avgLogProb: number): boolean {
  return noSpeechProbability > 0.6 && avgLogProb < -1;
}

export function isSilenceArtefact(text: string, speechMs: number): boolean {
  const t = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  if (!t) return true;
  return speechMs < 1500 && SILENCE_PHRASES.includes(t);
}
