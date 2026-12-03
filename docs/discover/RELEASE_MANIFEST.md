# Release manifest

A Discover release is data: a typed, versioned manifest that arranges inventory features into chapters. It's validated at the trust boundary before anything reads it. The types are in `src/lib/discover/schema.ts`, the validator in `validate.ts`, and the catalog in `catalog.ts`.

## Shape

```ts
interface DiscoverRelease {
  id: string;                 // "the-next-chapter": lower-case words and single hyphens, ≤ 48 characters
  schemaVersion: number;      // 1. Any other version is refused before anything else is read
  revision: number;           // raised with every published change
  slug: string;
  kind: "major" | "minor";    // a minor release is never announced by itself
  title: string;              // ≤ 60
  subtitle: string;           // ≤ 120
  summary: string;            // ≤ 320
  status: "draft" | "review" | "published" | "archived";
  source: ReleaseSource;      // exact boundary: PR range, base and target commits, audit time, included and excluded PRs
  chapters: DiscoverChapter[];          // 1–12
  previousReleaseId?: string;           // history
  publishedAt?: string;                 // only when published or archived
  availability: { students: boolean; demo: boolean; public: boolean };
  announcement: { enabled: boolean; announceRevision: number; popupCampaignId?: string };
  releaseNotes: string[];               // student-visible release notes listed under All changes
}

interface DiscoverChapter {
  id: string;
  eyebrow?: string;           // "Chapter 01"
  title: string;              // "Intelligent Preparation"
  headline: string;           // "Your thoughts become progress. Your time becomes momentum."
  introduced: string;         // 1. what was introduced
  matters: string;            // 2. why it matters
  features: { feature: string; role: "lead" | "supporting" }[];   // inventory ids, at least one lead
  presentation: { layout: ChapterLayout; art: ChapterArt; motion: MotionProfile };
  demonstration?: { id: string; fallback: "explain" };            // 3. experience it
  actions: DiscoverAction[];  // 4. use it yourself (≤ 4)
}

type DiscoverAction =
  | { kind: "open"; label: string; destination: string }          // an id in destinations.ts, never a URL
  | { kind: "surface"; label: string; surface: "capture" | "focus" | "echo" | "help" | "appearance" }
  | { kind: "walkthrough"; label: string; walkthrough: WalkthroughId }
  | { kind: "demonstration"; label: string; demonstration: string }
  | { kind: "release-notes"; label: string };
```

A chapter carries no feature copy. The words come from the inventory entry the chapter names (`name`, `summary`, `detail`, `problem`, `benefit`, `limitations`, `availability`), so the same improvement can't be described two ways. `catalog.ts` `resolveRelease()` produces the release as students read it: chapters with their features' words, and All changes. All changes holds every chapter feature, the notes-only features from the release's pull requests that are offered to someone, and the listed release notes.

## The initial release: The Next Chapter

`src/lib/discover/releases/the-next-chapter.ts`: draft, revision 1, major, schema 1. It covers PR #86 to #111 (24 included, #90 and #109 excluded) in seven chapters, with 48 features placed, 3 more listed in All changes, and 20 release notes. The manifest is 8,454 bytes as JSON (2,949 gzipped).

| Chapter | Headline | Lead features | Demonstration | Use it yourself |
| --- | --- | --- | --- | --- |
| 01 Intelligent Preparation | Your thoughts become progress. Your time becomes momentum. | `echo-typed-entry`, `focus-mode`, `intent-goals` | `intent-goal` | Write a goal; Open Focus; Open Echo |
| 02 A More Personal Space | A little space for yourself. | `diary-library`, `diary-writing` | `solace-diary-writing` | Write a new entry; the diary walkthrough |
| 03 Effortless Navigation | Everything you need, closer than ever. | `radial-command-dock`, `log-today-crown` | `dock-interaction` | Log today; Go to Home |
| 04 Beauty in Every Detail | Beauty with purpose. | `four-themes`, `crimson-liquid-glass` | `appearance-preview` | Open Appearance |
| 05 Learn as You Explore | Never wonder where to begin. | `form-walkthroughs`, `how-to-fill` | `daily-capture-connected` | Daily Capture walkthrough; all walkthroughs; Score a mock |
| 06 A Stronger Foundation | Built with care, beyond what you see. | `restore-from-file-safeguards`, `independent-backups` | none (a still chapter) | Your data settings; How consent works |
| 07 A Growing DoOrDie | Always evolving around your journey. | `interactive-notices`, `first-impression-home` | none | Meet the creator; See all changes |

The audit found no category beyond the seven proposed. Administrative infrastructure and developer-only work stay in this documentation and out of student-facing chapters.

## Validation

`validateRelease(input, context)` accepts a release only if every check below passes. It reports every issue at once, each with a path such as `release.chapters[2].features[0].feature`. Nothing is coerced or given a default.

| Check | Refused when |
| --- | --- |
| Shape | Not an object, a required key missing, or **any key the schema doesn't define** (anywhere: release, source, chapter, presentation, action) |
| Schema version | Anything but 1 (including `"1"`): refused before anything else is read |
| Identifiers | Not lower-case words with single hyphens, longer than 48, or repeated (chapters, features across chapters, release notes) |
| References | A feature not in the inventory, a release note that doesn't exist or isn't for students, a walkthrough that doesn't exist |
| Placement | A notes-only, restricted, administrative, developer or superseded entry placed in a chapter; a chapter without a lead feature |
| Availability | A placed feature that is archived, unreleased or removed; a release with no availability declaration; a malformed requirement in the inventory |
| Destinations | Any destination that isn't an id in `destinations.ts`: no URL, no `//host`, no `javascript:` can be expressed |
| Demonstrations | An id not in the registry, or one that shows none of its chapter's features |
| Words | Empty, too long, leading or trailing space, markup (`<`, `>`, backticks, `**`, `](`), links (`http://`, `www.`), `javascript:`, `data:`, control characters |
| Claims | Absolute promises, a retired theme by name, or Hindi or Hinglish speech offered |
| Status | A published or archived release without `publishedAt`, or a draft with one |
| Source | Commits that aren't 40 hex digits, an empty range, a pull request in the range that is neither included nor excluded, one that is both, unordered lists, or first and last pull requests that aren't included ones |
| Announcement | A minor release announced, `announceRevision` above the release's revision, a campaign id that isn't a UUID |
| Fingerprint | A published revision whose content changed, a published revision with no recorded fingerprint, or a draft at or below a published revision |

`validateCatalog()` adds history checks:
- ids and slugs are unique;
- `previousReleaseId` exists;
- each release's range starts after the previous one ends, with no overlap;
- publication times are in order;
- there is exactly one first release.

The inventory has its own validator (`inventoryIssues`), covering shape, ids, words, availability, superseded entries naming a live replacement, and public-safe entries that are never restricted, staff-only or unreleased.

### Published-version integrity

A release's fingerprint is two 32-bit FNV-1a passes over canonical JSON (sorted keys) of the resolved release, so it covers the inventory words and notes it shows as well as the manifest. Publishing a revision adds its line to `PUBLISHED_FINGERPRINTS` in `catalog.ts`, in the same pull request that sets `status: "published"`. From then on, any change to what students read, including an inventory sentence, fails validation until it's published as a new revision. The fingerprint detects change; it isn't a security measure.

`tests/discover-manifest.test.ts` covers all of the above with 21 tests, including a published copy that's edited (refused), an inventory entry it shows that changes (refused), and the next revision as a draft (accepted).

## Preparing the next release

The workflow is repeatable, auditable and owner-controlled. Nothing runs in a student's browser, no token is needed beyond the owner's own `gh` sign-in, and no AI service writes the content.

1. **Find the preceding release and its exact commit.** It's in the catalog: `source.targetCommit`.
2. **List what merged since:**
   ```bash
   npm run discover:intel -- --since the-next-chapter --out candidates.json
   ```
   The script reads first-parent merges from git. It finds pull requests carried inside a combining one (subjects `Merge pull request #N from …` or `Merge #N: …`). With `gh` available, it asks GitHub which pull requests in the range are open or closed without merging. It verifies every released merge commit is an ancestor of the target. It writes `candidates.json` and `candidates.md`: each pull request's disposition, the files and areas it changed, and whether the inventory describes it yet.
3. **Consolidate.** Combining pull requests are marked `combined`, the ones they carried `merged-via-combined`, and open or unmerged ones excluded. A pull request GitHub calls merged but that isn't in the history is `merged-elsewhere`, never released.
4. **Verify against the code.** For each uncovered pull request, read its description and changed files, then the code at the target. Add an inventory entry or a release note citing the pull request and the files that implement it. The script never invents a student benefit; that's written by a person.
5. **Prepare the manifest.** Add `releases/<id>.ts` with `previousReleaseId`, the new boundary and the chapters, add the ledger entries, and register the release in `RELEASE_CATALOG`.
6. **Validate:**
   ```bash
   npm run discover:validate            # the report; exits 1 on any issue
   npm run discover:validate -- --matrix   # the coverage table for MERGED_PR_AUDIT.md
   npm test                             # the same checks and more
   ```
7. **Owner review.** Open a pull request. The Vercel preview and, from Phase 03, Release Studio's preview show the draft.
8. **Publish only after explicit approval.** In Phase 03 this is Release Studio's Publish, by a holder of `releases.publish`, naming the previewed fingerprint. The fingerprint is then recorded in `PUBLISHED_FINGERPRINTS`.

Run at the audit, `npm run discover:intel -- --since d3907d0… --until origin/main` reproduced this release's ledger exactly: 26 pull requests, 24 released, 0 disagreements, 0 unknown, 0 uncovered. Run from the new release (`--since the-next-chapter`), it reports that nothing has merged since.

## Phase 02 additions

- **`gallery`** (optional, schema version 1, additive): up to 16 exhibits, each an inventory feature placed in the named chapter, with a label, a headline, one statement, an `art` from `EXHIBIT_ARTS` and a `size` from `EXHIBIT_SIZES`. No image, URL or markup: the workspace draws the art. A release without one shows its chapters instead.
- **Reserved addresses**: a release can't be called `history`, and a chapter can't be called `all-changes` or `complete`; those are workspace pages (`RESERVED_RELEASE_IDS`, `RESERVED_CHAPTER_IDS`).

