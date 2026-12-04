/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — before and after, from the repository's evidence
   Each comparison is a pair of real screenshots that a project captured
   for its own pull request: the "before" from main as it was, the
   "after" from the branch that changed it. Nothing here is drawn,
   mocked up or reconstructed. scripts/discover/evidence-assets.mjs
   copies each one to public/discover/evidence as a small WebP; a test
   checks every file exists and every source is the one named here.

   Where no authentic "before" exists (the loaders, the themes), a
   chapter explains the change with the current interface instead.
   ════════════════════════════════════════════════════════════════ */

export interface EvidenceImage {
  /** Under public/: /discover/evidence/<name>.webp. */
  src: string;
  width: number;
  height: number;
  alt: string;
  /** The repository file it was made from. */
  source: string;
}

export interface EvidencePair {
  id: string;
  /** The inventory feature it illustrates. */
  feature: string;
  /** "slider" for two frames of the same size; "paired" side by side (stacked on phones) otherwise. */
  kind: "slider" | "paired";
  before: EvidenceImage & { label: string };
  after: EvidenceImage & { label: string };
  /** The pull request whose evidence it is. */
  pr: number;
  caption: string;
}

export const EVIDENCE_PAIRS: readonly EvidencePair[] = [
  {
    id: "intent-goal-form",
    feature: "intent-goals",
    kind: "paired",
    pr: 100,
    caption: "The goal form on opening, as INTENT changed it: seven fields and three choices before, one sentence after. Short Term Goals has been redesigned since; it still starts from one sentence.",
    before: { label: "Before INTENT", src: "/discover/evidence/intent-goal-before.webp", width: 1200, height: 1406, alt: "The earlier goal form, with a long list of fields and a 16-option What feeds it menu.", source: "docs/intent/evidence/before-goal-create-default.jpg" },
    after: { label: "With INTENT", src: "/discover/evidence/intent-goal-after.webp", width: 1200, height: 844, alt: "The goal form as INTENT left it: one sentence box and a few templates.", source: "docs/intent/evidence/01-goal-create-default.jpg" },
  },
  {
    id: "intent-habit-form",
    feature: "intent-habits",
    kind: "paired",
    pr: 100,
    caption: "The habit form on opening, as INTENT changed it: 31 choices before, one sentence after. My Habits has been redesigned since; it still starts from one sentence.",
    before: { label: "Before INTENT", src: "/discover/evidence/intent-habit-before.webp", width: 1200, height: 1406, alt: "The earlier habit form, with its tracking choices laid out up front.", source: "docs/intent/evidence/before-habit-create-default.jpg" },
    after: { label: "With INTENT", src: "/discover/evidence/intent-habit-after.webp", width: 1200, height: 844, alt: "The habit form as INTENT left it: one sentence box and a few templates.", source: "docs/intent/evidence/12-habit-create-default.jpg" },
  },
  {
    id: "solace-library",
    feature: "diary-library",
    kind: "slider",
    pr: 110,
    caption: "The Personal Diary on opening: a list beside an empty editor before, a library to write from and read back after.",
    before: { label: "Before SOLACE", src: "/discover/evidence/solace-library-before.webp", width: 1200, height: 750, alt: "The earlier diary: a list of entries beside an empty editor.", source: "docs/solace/evidence/before/library-desktop.jpg" },
    after: { label: "With SOLACE", src: "/discover/evidence/solace-library-after.webp", width: 1200, height: 750, alt: "The diary now: A little space for yourself, Write a new entry, today's prompt and your entries.", source: "docs/solace/evidence/after/02-library-desktop.jpg" },
  },
  {
    id: "flow-echo-review",
    feature: "flow-guided-paths",
    kind: "slider",
    pr: 106,
    caption: "Echo's review: every detail at once before, one decision at a time after.",
    before: { label: "Before FLOW", src: "/discover/evidence/flow-echo-review-before.webp", width: 1200, height: 750, alt: "Echo's earlier review screen, with every proposal and option shown together.", source: "docs/flow/evidence/before/echo-review-desktop.jpg" },
    after: { label: "With FLOW", src: "/discover/evidence/flow-echo-review-after.webp", width: 1200, height: 750, alt: "Echo's review now: the changes grouped by module, with one Confirm and save button.", source: "docs/flow/evidence/after/echo-05-review-desktop.jpg" },
  },
  {
    id: "dock",
    feature: "radial-command-dock",
    kind: "paired",
    pr: 111,
    caption: "The dock at the start of this release, and the dock now: Home, the Crown with Log today, and Personal note.",
    before: { label: "Before", src: "/discover/evidence/dock-before.webp", width: 300, height: 100, alt: "The earlier dock, before the command wheel.", source: "docs/dock/evidence/before-mobile-lavender-dock.png" },
    after: { label: "Now", src: "/discover/evidence/dock-after.webp", width: 828, height: 366, alt: "The dock now: Home, the Crown reading Log today, and Personal note.", source: "docs/dock/evidence/diamond-crystal/after/at-home-390.png" },
  },
];

/** Screenshots captured from this branch's own build, for the walkthrough-on-a-phone demonstration. */
export const PHONE_EVIDENCE: readonly EvidenceImage[] = [
  { src: "/discover/evidence/how-to-fill-phone.webp", width: 780, height: 1688, alt: "My Habits on a phone, with How to fill beside the page's title.", source: "docs/discover/evidence/phase02/source/how-to-fill-phone.png" },
  { src: "/discover/evidence/walkthrough-phone.webp", width: 780, height: 1688, alt: "The My Habits walkthrough playing on a phone, its form and caption both on screen.", source: "docs/discover/evidence/phase02/source/walkthrough-phone.png" },
];

export function evidenceFor(feature: string): EvidencePair | undefined {
  return EVIDENCE_PAIRS.find((p) => p.feature === feature);
}
