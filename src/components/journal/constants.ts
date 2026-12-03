export const MOOD_LABELS = ["", "Drained", "Low", "Steady", "Good", "In flow"];
export const ENERGY_LABELS = ["", "Empty", "Low", "Okay", "High", "Charged"];
export const MOTIVATION_LABELS = ["", "Lost", "Shaky", "Steady", "Driven", "On fire"];
export const FOCUS_LABELS = ["", "Scattered", "Patchy", "Okay", "Sharp", "Locked in"];

// A fresh day and a stored day opened for editing are journal rules, kept in
// lib so everything that builds a day builds it the same way.
export { emptyEntry, toDraft } from "@/lib/journal-draft";

/**
 * Merge an edited list of label strings back into structured objects,
 * preserving any existing object whose key matches (so seeded extras like
 * scores or page ranges aren't lost on edit).
 */
export function mergeByKey<T>(
  labels: string[],
  existing: T[],
  key: keyof T,
): T[] {
  return labels.map(
    (s) =>
      existing.find((e) => (e[key] as unknown) === s) ??
      ({ [key]: s } as unknown as T),
  );
}
