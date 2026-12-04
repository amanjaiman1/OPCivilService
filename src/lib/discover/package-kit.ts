import { FEATURE_KEYS } from "../features";
import { DEMONSTRATIONS } from "./demonstrations";
import { DESTINATIONS } from "./destinations";
import { EVIDENCE_PAIRS } from "./evidence";
import example from "./packages/the-next-evolution.discover.json";
import { MAX_PACKAGE_BYTES, PACKAGE_EXTENSION, PACKAGE_FORMAT, PACKAGE_FORMAT_VERSION } from "./package-format";
import {
  CHAPTER_ARTS,
  CHAPTER_LAYOUTS,
  DISCOVER_SURFACES,
  EXHIBIT_ARTS,
  EXHIBIT_SIZES,
  INVITATION_APPEARANCES,
  INVITATION_AUDIENCES,
  INVITATION_LIMITS,
  INVITATION_TIMINGS,
  MOTION_PROFILES,
  PACKAGE_AVAILABILITY_KINDS,
  PACKAGE_FEATURE_CATEGORIES,
  PACKAGE_REACH,
  PACKAGE_VISUALS,
  RELEASE_CATEGORIES,
  RELEASE_CATEGORY_LABEL,
} from "./schema";
import type { PreparationKit } from "./studio-api";
import { MAX_DEFINED_FEATURES, MAX_DEFINED_NOTES, MAX_SOURCE_FILES, MAX_STEPS, STEP_MAX, TEXT_LIMITS, WALKTHROUGH_IDS } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER ONE — the preparation kit (Prepare with AI)
   Everything an outside assistant needs to prepare a release package
   this version of DoOrDie accepts: the specification, written from the
   validator's own limits and vocabularies; the allowlists of this very
   build (destinations, samples, walkthroughs, presets, product
   features); a valid example; and the instructions. Nothing here calls
   an AI service, reads GitHub, or holds anything private: it is built
   from the same constants the server checks packages against, so it
   can't drift from them (tests/discover-package.test.ts holds the
   example valid against the validator).
   ════════════════════════════════════════════════════════════════ */

const REPOSITORY = "amanjaiman1/OPCivilService";
const list = (xs: readonly string[]) => xs.map((x) => `\`${x}\``).join(", ");
const row = (cells: (string | number)[]) => `| ${cells.map((c) => String(c).replace(/\|/g, "\\|")).join(" | ")} |`;

/** The package format, from the validator's own numbers. */
export function specificationMarkdown(): string {
  const L = TEXT_LIMITS;
  return [
    `## The Discover package (format version ${PACKAGE_FORMAT_VERSION})`,
    "",
    `One JSON file, named \`<release-id>${PACKAGE_EXTENSION}\`, at most ${Math.round(MAX_PACKAGE_BYTES / 1000)} KB, holding exactly:`,
    "",
    "```json",
    `{ "format": "${PACKAGE_FORMAT}", "formatVersion": ${PACKAGE_FORMAT_VERSION}, "release": { … }, "prepared": { "by": "…", "at": "ISO time", "notes": "…" } }`,
    "```",
    "",
    "`prepared` is optional. No other top-level keys. Every object accepts only the keys listed here: an unknown key is refused.",
    "",
    "### `release`",
    "",
    "| Key | Rule |",
    "| --- | --- |",
    row(["`id`, `slug`", "lower-case words joined by single hyphens, at most 48 characters; not `history`. Use the same value for both."]),
    row(["`schemaVersion`", "`1`"]),
    row(["`revision`", "`1`"]),
    row(["`status`", '`"draft"` (a package never publishes anything)']),
    row(["`kind`, `category`", `category is one of ${list(RELEASE_CATEGORIES)}; kind is \`major\` for \`major-release\`, else \`minor\`. Only a major release can be announced.`]),
    row(["`name`", `optional working name, at most ${L.featureName} characters (students don't see it)`]),
    row(["`title`", `at most ${L.title} characters`]),
    row(["`subtitle`", `at most ${L.subtitle}`]),
    row(["`summary`", `at most ${L.summary}`]),
    row(["`previousReleaseId`", "optional: the id of the latest published release, whose range ends before this one starts"]),
    row(["`source`", "`repository` (owner/name), `firstPr`, `lastPr`, `baseCommit` (main before the first PR, 40 hex), `targetCommit` (main after the last, 40 hex), `auditedAt` (ISO UTC), `includedPrs`, `excludedPrs` (ascending; together exactly every number from firstPr to lastPr; first and last must be included)"]),
    row(["`availability`", "`{ students, demo, public }`, each true or false"]),
    row(["`announcement`", "`{ enabled, announceRevision: 1, invitation }`; enabled only for a major release"]),
    row(["`announcement.invitation`", `optional: \`headline\` (3 to ${INVITATION_LIMITS.headline}), \`message\` (≤ ${INVITATION_LIMITS.message}), \`action\` (≤ ${INVITATION_LIMITS.action}), optional \`eyebrow\` (≤ ${INVITATION_LIMITS.eyebrow}), \`appearance\` (${list(INVITATION_APPEARANCES)}), \`audience\` (${list(INVITATION_AUDIENCES)}), \`timing\` (${list(INVITATION_TIMINGS)})`]),
    row(["`chapters`", "1 to 12 chapters (below)"]),
    row(["`releaseNotes`", "ids of notes to list under All changes (from `definitions.notes`)"]),
    row(["`gallery`", "optional, 1 to 16 exhibits (below)"]),
    row(["`completion`", `optional \`{ headline (≤ ${L.headline}), message (≤ ${L.paragraph}) }\` for the closing page`]),
    row(["`definitions`", "`{ features: [...], notes: [...] }`: what this release describes (below)"]),
    "",
    "### A chapter",
    "",
    "| Key | Rule |",
    "| --- | --- |",
    row(["`id`", "an id, unique in the release; not `all-changes` or `complete`"]),
    row(["`eyebrow`", `optional, ≤ ${L.eyebrow} ("Chapter 01")`]),
    row(["`title`", `≤ ${L.chapterTitle}`]),
    row(["`headline`", `≤ ${L.headline}`]),
    row(["`introduced`, `matters`", `≤ ${L.paragraph} each: what changed, and why it matters to a student`]),
    row(["`features`", "1 to 24 `{ feature, role }`, role `lead` or `supporting`; at least one lead; each feature in one chapter only"]),
    row(["`presentation`", `\`{ layout, art, motion }\`: layout ${list(CHAPTER_LAYOUTS)}; art ${list(CHAPTER_ARTS)}; motion ${list(MOTION_PROFILES)}`]),
    row(["`demonstration`", "optional `{ id, fallback: \"explain\" }`: a registered sample that shows one of the chapter's features"]),
    row(["`actions`", `up to 4 buttons, label ≤ ${L.label}: \`{ kind: "open", label, destination }\`, \`{ kind: "surface", label, surface }\`, \`{ kind: "walkthrough", label, walkthrough }\`, \`{ kind: "demonstration", label, demonstration }\`, \`{ kind: "release-notes", label }\``]),
    row(["`evidence`", "optional false to hide the repository's before-and-after pictures"]),
    "",
    "### A gallery exhibit",
    "",
    `\`{ id, feature, chapter, label (≤ ${L.eyebrow}), headline (≤ ${L.title}), statement (≤ ${L.featureSentence}), art, size }\`: the feature must be in that chapter; art ${list(EXHIBIT_ARTS)}; size ${list(EXHIBIT_SIZES)}.`,
    "",
    `### \`definitions.features\` (at most ${MAX_DEFINED_FEATURES})`,
    "",
    "| Key | Rule |",
    "| --- | --- |",
    row(["`id`", "an id no improvement of this version already uses (see the registry)"]),
    row(["`project`", "≤ 40, the internal project name (\"ASCEND\")"]),
    row(["`name`", `≤ ${L.featureName}, what a student calls it`]),
    row(["`summary`, `problem`, `benefit`", `≤ ${L.featureSentence} each: one sentence; the difficulty it removes; what gets easier`]),
    row(["`detail`", `≤ ${L.featureDetail}: a few accurate sentences`]),
    row(["`sourcePrs`", "1 or more, ascending, all from this release's `includedPrs`"]),
    row(["`sourceFiles`", `1 to ${MAX_SOURCE_FILES} repository paths that implement it at the target commit`]),
    row(["`commits`", "optional, 1 to 12 commits (7 to 40 hex)"]),
    row(["`evidence`", "optional, ≤ 300: what you checked in the merged code (for the owner; students never see it)"]),
    row(["`category`", list(PACKAGE_FEATURE_CATEGORIES)]),
    row(["`availability`", `one of: ${PACKAGE_AVAILABILITY_KINDS.map((k) => (k === "feature" ? '`{ "kind": "feature", "feature": <product feature> }`' : k === "echo" ? '`{ "kind": "echo", "input": "workspace" | "typed" | "voice" }`' : `\`{ "kind": "${k}" }\``)).join(", ")}`]),
    row(["`reach`", list(PACKAGE_REACH)]),
    row(["`limitations`", `up to 6 sentences, ≤ ${L.featureSentence} each (may be empty)`]),
    row(["`destination`, `walkthrough`, `demonstration`", "optional registered ids"]),
    row(["`steps`", `optional, 1 to ${MAX_STEPS} short steps (≤ ${STEP_MAX} each): "Experience it" shows them when a chapter has no sample`]),
    row(["`visual`", list(PACKAGE_VISUALS)]),
    row(["`publicSafe`", "true only for what anyone may read about on the public website"]),
    row(["`notesOnly`", "true to list it under All changes instead of a chapter"]),
    "",
    `### \`definitions.notes\` (at most ${MAX_DEFINED_NOTES})`,
    "",
    `\`{ id, title (≤ ${L.featureName}), detail (≤ ${L.featureDetail}), category, sourcePrs, sourceFiles?, commits? }\`: smaller changes students read under All changes. Category as for features; pull requests from this release only.`,
    "",
    "### Words",
    "",
    "Plain text only: no HTML, Markdown, links, backticks or addresses. No absolute promises (\"100%\", \"guaranteed\", \"never fails\", \"completely secure\"). Don't name retired themes, and don't offer Hindi or Hinglish speech.",
    "",
    "### What DoOrDie does with it",
    "",
    "- Checks everything above on the server, and refuses a range that overlaps a published release, an id it already has, or pull requests its own audit knows weren't merged.",
    "- Replaces a presentation it doesn't draw with the nearest it does, and leaves out a sample it doesn't have, showing each change to the owner.",
    "- Stores it as a draft. The owner previews the real pages, confirms the facts and publishes; nothing is published or announced by uploading.",
  ].join("\n");
}

/** This build's allowlists, as tables. */
export function registriesMarkdown(): string {
  const destinations = Object.entries(DESTINATIONS).map(([id, d]) => row([`\`${id}\``, d.describes, `\`${d.href}\``, d.audience === "public" ? "public website" : "the app"]));
  const demos = DEMONSTRATIONS.map((d) => row([`\`${d.id}\``, d.title, d.purpose, d.features.join(", ")]));
  const evidence = EVIDENCE_PAIRS.map((p) => row([`\`${p.id}\``, `\`${p.feature}\``, p.caption]));
  return [
    "## What this version of DoOrDie supports",
    "",
    "### Destinations (`destination`, `open` actions)",
    "",
    "| Id | Opens | Address | Where |",
    "| --- | --- | --- | --- |",
    ...destinations,
    "",
    "### Samples (`demonstration`)",
    "",
    "Use one only when it shows the improvement as it works now; the owner checks it in the preview. Without one, give the feature `steps`.",
    "",
    "| Id | Title | What a student tries | Built for |",
    "| --- | --- | --- | --- |",
    ...demos,
    "",
    `### Walkthroughs (\`walkthrough\`): ${list(WALKTHROUGH_IDS)}`,
    "",
    `### Surfaces (\`surface\` actions): ${list(DISCOVER_SURFACES)}`,
    "",
    "### Presentation",
    "",
    `- Chapter layouts: ${list(CHAPTER_LAYOUTS)}. \`split-demo\` needs a sample; \`before-after\` suits a chapter with the repository's before-and-after pictures.`,
    `- Chapter art (drawn by the app from the theme): ${list(CHAPTER_ARTS)}.`,
    `- Motion: ${list(MOTION_PROFILES)} (reduced motion is always still).`,
    `- Gallery art: ${list(EXHIBIT_ARTS)}; sizes: ${list(EXHIBIT_SIZES)}.`,
    `- Feature visuals in a package: ${list(PACKAGE_VISUALS)}.`,
    "- Building blocks: an editorial introduction (`introduced`), why it matters with a Before/Now pair for each lead (`problem`, `benefit`), step-by-step explanations (`steps`), samples, the gallery, buttons to the real thing, All changes with release notes, and the closing words (`completion`).",
    "",
    "### Before-and-after pictures (code only)",
    "",
    "Pictures come from the repository and are tied to their improvements; a package can't add them.",
    "",
    "| Pair | Improvement | Caption |",
    "| --- | --- | --- |",
    ...evidence,
    "",
    `### Product features (\`availability.feature\`): ${list(FEATURE_KEYS)}`,
    "",
    `### Release categories: ${RELEASE_CATEGORIES.map((c) => `\`${c}\` (${RELEASE_CATEGORY_LABEL[c]})`).join(", ")}`,
  ].join("\n");
}

/**
 * The instructions for an outside assistant. Placeholders the Studio fills
 * from the owner's form: {{FROM}}, {{TO}}, {{NAME}}, {{DIRECTION}},
 * {{AFTER}} (the published releases, for the range and previousReleaseId).
 */
export function instructionsTemplate(): string {
  return [
    "# Prepare a DoOrDie release package",
    "",
    `You are preparing a release of DoOrDie (the repository \`${REPOSITORY}\`, its \`main\` branch) for students to explore in Discover. Your answer is one file: a valid \`${PACKAGE_EXTENSION}\` package, as specified below. DoOrDie checks it, the owner previews it and publishes it; nothing you write is published without them.`,
    "",
    "## The release",
    "",
    "- Pull requests: #{{FROM}} to #{{TO}}.",
    "- Name: {{NAME}}",
    "- Creative direction: {{DIRECTION}}",
    "- Releases already in Release Studio: {{AFTER}}",
    "",
    "## How to work",
    "",
    `1. Open \`${REPOSITORY}\` on GitHub.`,
    "2. List every pull request numbered from #{{FROM}} to #{{TO}}.",
    "3. For each, check whether it was merged into `main`. A closed one that wasn't merged, or one still open, goes in `excludedPrs`, and nothing of it is described.",
    "4. Read the merged code itself, at the commit on `main` after the last pull request (the release's `targetCommit`): the files each pull request changed, as they are now. A pull request's description says what was intended; describe only what the merged code does.",
    "5. List the distinct things a student can notice. Combine changes to the same feature into one improvement; leave out internal work (tests, tooling, refactors) unless students feel its effect.",
    "6. Leave out anything later removed or replaced, and anything behind a switch that is off by default, staff-only or unreleased.",
    "7. Check where each one is available (which page, whether it needs a signed-in account, Echo or Focus) and say so with `availability` and `reach`.",
    "8. Give the release an identity: a title, a subtitle and a summary that say what got better for a student.",
    "9. Write each improvement in plain, accurate words: a name, one-sentence summary, the difficulty it removes, what gets easier, a few sentences of detail, and its limitations.",
    "10. Arrange the improvements into 2 to 6 chapters that each tell one story; give each a lead.",
    "11. Choose presentation from the supported presets only, and give the release its own look: vary layouts, art and motion between chapters.",
    "12. Use only the destinations, walkthroughs and samples listed below. Use a sample only if it shows the improvement as it works now; otherwise write `steps`.",
    "13. Put smaller changes students would care about in `definitions.notes`, and list their ids in `releaseNotes`.",
    "14. Write the student announcement in `announcement.invitation` (for a major release).",
    "15. Record, for every improvement and note, its pull requests, the files that implement it, its commits, and in `evidence` what you checked in the code.",
    `16. Produce one JSON file named \`<release-id>${PACKAGE_EXTENSION}\`.`,
    "17. Check it against the specification below: every key allowed, every limit kept, every id registered. Then answer with the file alone.",
    "",
    "Don't invent features, numbers or promises. If you can't confirm something in the merged code, leave it out and say so in `prepared.notes`.",
  ].join("\n");
}

/** The whole kit, for the Studio's page and its downloads. */
export function preparationKit(input: { releases: { key: string; status: string; firstPr: number; lastPr: number }[]; title?: (key: string) => string }): PreparationKit {
  return {
    generatedAt: new Date().toISOString(),
    formatVersion: PACKAGE_FORMAT_VERSION,
    specification: specificationMarkdown(),
    registries: registriesMarkdown(),
    instructions: instructionsTemplate(),
    example: { fileName: `${example.release.id}${PACKAGE_EXTENSION}`, package: example },
    releases: input.releases.map((r) => ({ key: r.key, title: input.title?.(r.key) ?? r.key, status: r.status, firstPr: r.firstPr, lastPr: r.lastPr })),
    repository: REPOSITORY,
  };
}

/** The example package, as the kit ships it. */
export const EXAMPLE_PACKAGE: unknown = example;
