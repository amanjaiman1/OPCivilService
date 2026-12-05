import type { Chapter, DemoAction, Scene } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — how a demonstration plays
   Natural speed by default, with a slower and a faster choice tucked in
   the lesson's menu. Each step plays its animation; small steps then
   move on by themselves after a moment to read, and the important ones
   (a picture that explains an idea, the connected outcomes, the end)
   wait for Continue. Nothing ever closes by itself: the person decides
   when to leave. With reduced motion every step waits, and nothing
   depends on movement to be understood.

   Times are at 1×; the player divides them by the chosen speed. Pure, so
   the rules and the honest duration in the registry are tested apart
   from the player (tests/lumen.test.ts).
   ════════════════════════════════════════════════════════════════ */

/** The speeds the lesson's menu offers, in order. */
export const PLAYBACK_SPEEDS = [0.75, 1, 1.5] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

/** Natural speed: a demonstration is never artificially slow. */
export const DEFAULT_SPEED: PlaybackSpeed = 1;

export function speedLabel(speed: number): string {
  return speed === 1 ? "Normal" : speed < 1 ? "Slower" : "Faster";
}

/** How long each of the pointer's actions takes at 1×, in ms. The player plays exactly these. */
export const ACTION_MS = {
  /** Before a step's first action, so the eye can find the stage. */
  lead: 300,
  point: 900,
  set: 250,
  typeLead: 350,
  typeChar: 34,
  typeSpace: 55,
  typeTail: 350,
  pickLead: 450,
  pickTail: 450,
  tapLead: 450,
  tapTail: 350,
  saveLead: 600,
  saveTail: 400,
} as const;

/** A form step's reading time after its actions, when it names none. */
export const DEFAULT_HOLD_S = 1.6;

/**
 * How the connected outcomes arrive, in seconds at 1×
 * (components/walkthrough/player/connected.tsx): each starts `gap` after
 * the one before and settles over `duration`; a pulse of light travels its
 * path, `pulseDelay` after it starts, for `pulse`.
 */
export const REVEAL_ROW = { first: 0.35, gap: 0.28, duration: 0.55, pulseDelay: 0.15, pulse: 1.1 } as const;

/** How many outcomes show before "Show more": the most important ones. */
export const OUTCOMES_SHOWN = 4;

/** Reading time assumed at each step that waits for Continue, for the honest duration. */
const READ_AT_PAUSE_MS = 2500;
/** Reading time assumed for each outcome shown, and for the closing step. */
const READ_PER_OUTCOME_MS = 1200;
const READ_FINALE_MS = 5000;

export function actionMs(a: DemoAction): number {
  switch (a.do) {
    case "point":
      return ACTION_MS.point;
    case "set":
      return ACTION_MS.set;
    case "wait":
      return a.ms;
    case "type": {
      let ms = ACTION_MS.typeLead + ACTION_MS.typeTail;
      for (const ch of a.text) ms += ch === " " ? ACTION_MS.typeSpace : ACTION_MS.typeChar;
      return ms;
    }
    case "pick":
      return ACTION_MS.pickLead + ACTION_MS.pickTail;
    case "tap":
      return ACTION_MS.tapLead + ACTION_MS.tapTail;
    case "save":
      return ACTION_MS.saveLead + ACTION_MS.saveTail;
  }
}

/** When the last of `n` outcomes has arrived, in ms at 1×. */
export function revealArrivedMs(n: number): number {
  const shown = Math.min(Math.max(0, n), OUTCOMES_SHOWN);
  return Math.round((REVEAL_ROW.first + Math.max(0, shown - 1) * REVEAL_ROW.gap + REVEAL_ROW.pulseDelay + REVEAL_ROW.pulse) * 1000);
}

/** How long a step plays before it can move on, in ms at 1× (its animation and reading time). */
export function sceneMs(scene: Scene): number {
  switch (scene.kind) {
    case "form":
      return ACTION_MS.lead + scene.actions.reduce((n, a) => n + actionMs(a), 0) + (scene.hold ?? DEFAULT_HOLD_S) * 1000;
    case "visual":
      return scene.seconds * 1000;
    case "ecosystem":
      return revealArrivedMs(scene.links.length) + Math.min(scene.links.length, OUTCOMES_SHOWN) * READ_PER_OUTCOME_MS;
    case "finale":
      return READ_FINALE_MS;
  }
}

/**
 * Whether a step waits for Continue once it has played. Small form steps
 * move on by themselves unless they're marked as a pause; a picture that
 * explains an idea, the connected outcomes and the end always wait. With
 * reduced motion every step waits.
 */
export function waitsForPerson(scene: Scene, reduce = false): boolean {
  if (reduce) return true;
  if (scene.kind === "form") return Boolean(scene.pause);
  if (scene.kind === "visual") return !scene.flow;
  return true;
}

/** How long a demonstration takes at 1× with a moment at each pause, in seconds: the registry's honest duration. */
export function lessonSeconds(chapters: readonly Chapter[]): number {
  let ms = 0;
  for (const scene of chapters.flatMap((c) => c.scenes)) {
    ms += sceneMs(scene);
    if (scene.kind !== "finale" && waitsForPerson(scene)) ms += READ_AT_PAUSE_MS;
  }
  return Math.round(ms / 1000);
}

/** Real milliseconds for a time given at 1×, at a speed. */
export function atSpeed(ms: number, speed: number): number {
  return ms / (speed > 0 ? speed : DEFAULT_SPEED);
}
