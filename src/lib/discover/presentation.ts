import type { ChapterArt, ChapterLayout, MotionProfile } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the presentation contract for Phase 02
   Phase 02 designs and builds the gallery; these are the limits it
   builds within, fixed now so every release can rely on them. The
   tests hold them to the app's existing rules (the four themes,
   reduced motion, WCAG 2.2.2's five seconds for unrequested movement).
   ════════════════════════════════════════════════════════════════ */

/** The four themes the gallery must look right in. No fifth theme: Discover uses each theme's own tokens. */
export const DISCOVER_THEMES = ["lavender", "light", "dark", "crimson-liquid-glass"] as const;

/** Every chapter tells these four steps, in this order. */
export const STORY_STEPS = ["introduced", "matters", "experience", "use"] as const;
export type StoryStep = (typeof STORY_STEPS)[number];

/** The motion states a Phase 02 element moves through. `still` is where reduced motion puts everything. */
export type MotionState = "entering" | "present" | "leaving" | "still";

/** Durations, in ms. Nothing loops; anything that moves without being asked stops within MAX_UNREQUESTED_MOTION_MS. */
export const MOTION = Object.freeze({
  chapterEnter: 420,
  chapterLeave: 240,
  featureStagger: 60,
  demoSwap: 180,
  /** WCAG 2.2.2: unrequested movement may last up to five seconds. */
  maxUnrequestedMotionMs: 5000,
});

/** Motion profiles, and what reduced motion turns each into. */
export const REDUCED_MOTION: Readonly<Record<MotionProfile, MotionProfile>> = Object.freeze({ still: "still", calm: "still", lively: "still" });

/** Widths the gallery is checked at, as the app's other suites are. */
export const DISCOVER_WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920] as const;
export const MIN_TOUCH_TARGET_PX = 44;

/** Layouts that collapse to one column below this width. */
export const SINGLE_COLUMN_BELOW_PX = 768;

/**
 * Accessibility contract for the workspace:
 * - each chapter is a landmark region named by its title;
 * - moving between chapters announces the chapter once, politely;
 * - ArrowLeft and ArrowRight move between chapters, Home and End to the
 *   first and last, Escape leaves a demonstration (never the page);
 * - focus moves to the chapter heading on change and returns to the
 *   opener when the workspace closes;
 * - a demonstration is labelled as an example, and "Use it yourself"
 *   actions are separate buttons outside it;
 * - reduced transparency and lite graphics draw solid surfaces without blur.
 */
export const KEYS = Object.freeze({ next: "ArrowRight", previous: "ArrowLeft", first: "Home", last: "End", leaveDemo: "Escape" });

/** How each layout behaves on small screens, for Phase 02's CSS. */
export const LAYOUT_RULES: Readonly<Record<ChapterLayout, { columns: { narrow: 1; wide: 1 | 2 }; demoPlacement: "inline" | "beside" | "none" }>> = Object.freeze({
  editorial: { columns: { narrow: 1, wide: 1 }, demoPlacement: "inline" },
  "split-demo": { columns: { narrow: 1, wide: 2 }, demoPlacement: "beside" },
  gallery: { columns: { narrow: 1, wide: 2 }, demoPlacement: "inline" },
  "before-after": { columns: { narrow: 1, wide: 2 }, demoPlacement: "inline" },
  quiet: { columns: { narrow: 1, wide: 1 }, demoPlacement: "none" },
});

/** Art is drawn from theme tokens in SVG or CSS. No images or video for any of these. */
export const ART_IS_DRAWN: Readonly<Record<ChapterArt, true>> = Object.freeze({
  "echo-orb": true,
  "focus-clock": true,
  notebook: true,
  dock: true,
  themes: true,
  walkthrough: true,
  shield: true,
  horizon: true,
});
