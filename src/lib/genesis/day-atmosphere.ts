/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — the day's atmosphere
   Home's light follows the device's local clock: dawn, morning,
   afternoon, evening and night. The phase only colours the Living
   Horizon and chooses the greeting's words. It never changes the theme
   the person picked, and it never decides what Home recommends beyond
   one rule: at night, Home doesn't push more study (lib/genesis/next-step.ts).

   Time decides the atmosphere. Records decide the recommendations.
   ════════════════════════════════════════════════════════════════ */

export type DayPhase = "dawn" | "morning" | "afternoon" | "evening" | "night";

export const DAY_PHASES: readonly DayPhase[] = ["dawn", "morning", "afternoon", "evening", "night"];

/** Where each phase starts, in hours of the local day. Night runs past midnight into dawn. */
export const PHASE_STARTS: Readonly<Record<DayPhase, number>> = {
  dawn: 5,
  morning: 7,
  afternoon: 12,
  evening: 17,
  night: 21,
};

/** The phase of a moment, read in the device's own time zone. */
export function phaseOf(date: Date): DayPhase {
  const h = date.getHours();
  if (h >= PHASE_STARTS.night || h < PHASE_STARTS.dawn) return "night";
  if (h >= PHASE_STARTS.evening) return "evening";
  if (h >= PHASE_STARTS.afternoon) return "afternoon";
  if (h >= PHASE_STARTS.morning) return "morning";
  return "dawn";
}

/**
 * The next moment the phase changes after `date`: the next boundary hour,
 * today or tomorrow. A timer set for it fires once per phase, not every
 * minute.
 */
export function nextPhaseChange(date: Date): Date {
  const starts = Object.values(PHASE_STARTS).sort((a, b) => a - b);
  for (const hour of starts) {
    const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0, 0, 0);
    if (at.getTime() > date.getTime()) return at;
  }
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, starts[0], 0, 0, 0);
}

/** "Good morning". Dawn is still morning to a person. */
export function greetingFor(phase: DayPhase): string {
  if (phase === "dawn" || phase === "morning") return "Good morning";
  if (phase === "afternoon") return "Good afternoon";
  if (phase === "evening") return "Good evening";
  return "Good night";
}

/** One quiet line under the greeting, the same every day of that phase. */
export function taglineFor(phase: DayPhase): string {
  switch (phase) {
    case "dawn":
      return "A quiet start. The day is yours to shape.";
    case "morning":
      return "A new day, a little closer to your ambition.";
    case "afternoon":
      return "Keep moving, one meaningful step at a time.";
    case "evening":
      return "A good moment to record what the day held.";
    case "night":
      return "Rest is part of the preparation.";
  }
}

/** The first word of a name, for the greeting; a friendly word when there's none. */
export function firstNameOf(name: string | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first || "there";
}
