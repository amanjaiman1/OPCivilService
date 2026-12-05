/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — a Focus session prepared by Echo
   "Focus on Fundamental Rights for 25 minutes": Echo prepares the
   setup, the student starts it. The preset waits here for Focus's
   setup to read once, for a minute at most; nothing starts a timer by
   itself, and nothing is stored.
   ════════════════════════════════════════════════════════════════ */

export interface FocusPreset {
  subjectId: string | null;
  topicId: string | null;
  minutes: number;
  objective: string;
}

let waiting: (FocusPreset & { at: number }) | null = null;

export function prepareFocusPreset(preset: FocusPreset): void {
  const minutes = Math.round(Number(preset.minutes));
  waiting = { ...preset, minutes: Number.isFinite(minutes) ? Math.min(240, Math.max(5, minutes)) : 25, objective: preset.objective.slice(0, 120), at: Date.now() };
}

/** The preset, once: read by Focus's setup as it opens. */
export function takeFocusPreset(maxAgeMs = 60_000): FocusPreset | null {
  const p = waiting;
  waiting = null;
  if (!p || Date.now() - p.at > maxAgeMs) return null;
  return { subjectId: p.subjectId, topicId: p.topicId, minutes: p.minutes, objective: p.objective };
}
