/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID — guided recording, as words
   "Record my day" asks what, which subject or topic, and how long, one
   question at a time (components/echo/echo-record.tsx). The answers
   become the sentence a student would type, and that sentence goes
   through Echo's ordinary reading, review and Confirm: there is no
   second parser and no second way to save. These two functions are
   that translation, kept apart from the screen so the tests can send
   every sentence they make through the real pipeline
   (tests/lucid.test.ts).
   ════════════════════════════════════════════════════════════════ */

const bare = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, "").trim();

/**
 * A subject's or a topic's name as a student would say it: "Ethics (GS4)" is "Ethics", so the brackets
 * aren't read as a second name. Only when no other name in `among` would then be the same; otherwise
 * the whole name, as it is.
 */
export function spokenName(name: string, among: readonly string[]): string {
  const short = bare(name);
  if (!short || short === name) return name;
  const clash = among.some((o) => o !== name && (o.toLowerCase() === short.toLowerCase() || bare(o).toLowerCase() === short.toLowerCase()));
  return clash ? name : short;
}

/** "2 hours", "1 hour", "90 minutes": a time as Echo's reading takes it. */
export function durationWords(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}` : `${minutes} minutes`;
}

export type GuidedRecord =
  | { what: "study"; subject: string; minutes: number; day: "today" | "yesterday" }
  | { what: "topic"; subject: string; topic: string; day: "today" | "yesterday" }
  | { what: "revision"; topic: string; day: "today" | "yesterday" };

/** The sentence a guided recording stands for: the words a student would type, for Echo's ordinary reading. */
export function recordSentence(r: GuidedRecord): string {
  if (r.what === "study") return `${r.day === "yesterday" ? "Yesterday" : "Today"} I studied ${r.subject} for ${durationWords(r.minutes)}`;
  if (r.what === "topic") return `I completed ${r.topic} in ${r.subject} ${r.day}`;
  return `I revised ${r.topic} ${r.day}`;
}
