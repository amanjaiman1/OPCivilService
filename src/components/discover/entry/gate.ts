/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the entry points, as the rest of the app gets them
   Home's card, Settings' Product updates, Help's row, and the popup
   host's two rules for a release's announcement. Where Discover is off
   (production unless set to live: lib/discover/mode.ts) each is a
   stand-in that draws or decides nothing, and the build leaves out
   everything behind it (docs/discover/PHASE_03_REPORT.md, Performance).

   That needs the condition written out on every line. While webpack
   reads this file, `process.env.NEXT_PUBLIC_DISCOVER_MODE` is already a
   constant, so it evaluates each condition and never follows a
   `require` in a branch that can't run. An `import` at the top would be
   followed whatever the condition: the modules behind these aren't
   free of side effects, so they would ship to every app page.
   tests/discover-integration.test.ts keeps every export this way.
   ════════════════════════════════════════════════════════════════ */

/* eslint-disable @typescript-eslint/no-require-imports -- the dead branch must hold no import (above) */

import type { DiscoverSummary } from "@/lib/discover/summary";

const Nothing = (_props: unknown) => null;

/** Home's card: "WHAT'S NEW · A new chapter begins." */
export const HomeCard: typeof import("./home-card").HomeCard =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live" ? require("./home-card").HomeCard : Nothing;

/** Settings' Product updates section. */
export const ProductUpdates: typeof import("./product-updates").ProductUpdates =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live" ? require("./product-updates").ProductUpdates : Nothing;

/** Whether Settings has that section (and its jump link) for this viewer. */
export const useHasProductUpdates: (summary: DiscoverSummary | null) => boolean =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live" ? require("./product-updates").useHasProductUpdates : () => false;

/** "What's new in DoOrDie", at the top of Help & feedback and of the demo's help. */
export const WhatsNewHelpEntry: typeof import("./help-entry").WhatsNewHelpEntry =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live" ? require("./help-entry").WhatsNewHelpEntry : Nothing;

/** Whether a Popup Studio campaign is a release's announcement, and whether this student gets it ("other": Popup Studio alone decides). */
export const campaignDecision: typeof import("@/lib/discover/announcement").campaignDecision =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live" ? require("@/lib/discover/announcement").campaignDecision : () => "other";

/** What a release's announcement waits for, beyond Popup Studio's own moments. */
export const discoverHold: typeof import("@/lib/discover/eligibility").discoverHold =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live" ? require("@/lib/discover/eligibility").discoverHold : () => null;

/** Whether a signed-in student has a release to open (the popup's "Explore what's new" button needs one). */
export const studentHasRelease: (summary: DiscoverSummary | null) => boolean =
  process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live"
    ? (summary) => Boolean((require("@/lib/discover/summary") as typeof import("@/lib/discover/summary")).latestFor(summary, "student"))
    : () => false;
