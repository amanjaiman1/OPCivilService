import type { CACategory, CurrentAffair, ISODate } from "./types";
import { toISODate, uid } from "./utils";

/* ════════════════════════════════════════════════════════════════
   CURRENT AFFAIRS — the form's rules, shared
   What a new note starts as, the categories it can be filed under and
   how its tags are read, so the Current Affairs page and Project Echo
   save notes the same way.
   ════════════════════════════════════════════════════════════════ */

/** The categories the form offers, in its order. */
export const CA_CATEGORIES: CACategory[] = [
  "Polity",
  "Economy",
  "Environment",
  "International",
  "Science & Tech",
  "Society",
  "Schemes",
  "Reports & Indices",
  "Geography",
  "Misc",
];

/**
 * A new note as the form starts it: today, Polity, relevant to Prelims and
 * Mains, not bookmarked. `at` fixes the id and the date for a caller that
 * must not read the device clock (Project Echo).
 */
export function emptyCA(at: { id?: string; date?: ISODate } = {}): CurrentAffair {
  return {
    id: at.id ?? uid("ca"),
    date: at.date ?? toISODate(new Date()),
    title: "",
    source: "",
    category: "Polity",
    tags: [],
    summary: "",
    prelimsRelevant: true,
    mainsRelevant: true,
    bookmarked: false,
  };
}

/** Tags as the form reads them: comma-separated, trimmed, blanks dropped. */
export function caTagsFrom(input: string): string[] {
  return input
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

/** The form saves a note once it has a title. */
export function caIsComplete(c: Pick<CurrentAffair, "title">): boolean {
  return Boolean(c.title.trim());
}
