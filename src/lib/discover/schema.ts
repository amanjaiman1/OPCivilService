import type { FeatureKey } from "../features";
import type { Permission } from "../platform/roles";
import type { WalkthroughId } from "../walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the shapes
   A release is data: chapters that tell what changed, why it matters,
   how to experience it and how to start using it. The words a student
   reads about each improvement live once, in the feature inventory
   (inventory.ts); a release only arranges inventory entries into
   chapters, so the same improvement can't be described two ways.

   Nothing here can run code. Demonstrations, destinations and app
   surfaces are named by identifiers that resolve through allowlists
   (demonstrations.ts, destinations.ts). Text is plain text: no HTML,
   no markdown, no links inside sentences. validate.ts enforces all of
   it at the trust boundary, for every release, whatever its source.

   Pure types and constants only: no imports with side effects, so the
   whole module costs nothing in a bundle that only needs the types.
   ════════════════════════════════════════════════════════════════ */

/** The manifest format this code reads. A manifest written for another version is refused, not guessed at. */
export const DISCOVER_SCHEMA_VERSION = 1;
export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [DISCOVER_SCHEMA_VERSION];

/** Identifiers: lower-case words joined by single hyphens, so they read well in a URL and never need escaping. */
export const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const ID_MAX = 48;

/** Workspace addresses with a meaning of their own (integration.ts): never a release's or a chapter's id. */
export const RESERVED_RELEASE_IDS: readonly string[] = ["history"];
export const RESERVED_CHAPTER_IDS: readonly string[] = ["all-changes", "complete"];

/** A release, chapter, feature or demonstration id. Here, not in validate.ts, so light modules can check one without the validator. */
export const isDiscoverId = (v: unknown): v is string => typeof v === "string" && v.length <= ID_MAX && ID_PATTERN.test(v);

/* ── a release ───────────────────────────────────────────────── */

/** A major release opens with a welcome and may be announced; a minor one is listed and never announced by itself. */
export type ReleaseKind = "major" | "minor";

/**
 * What kind of release it is, in the owner's words (Release Studio's
 * identity stage). Only a major release is a "major" kind; the other four
 * are listed and never announced by themselves.
 */
export type ReleaseCategory = "major-release" | "feature-update" | "experience-refinement" | "reliability-update" | "seasonal-update";
export const RELEASE_CATEGORIES: readonly ReleaseCategory[] = ["major-release", "feature-update", "experience-refinement", "reliability-update", "seasonal-update"];
export const RELEASE_CATEGORY_LABEL: Readonly<Record<ReleaseCategory, string>> = Object.freeze({
  "major-release": "Major release",
  "feature-update": "Feature update",
  "experience-refinement": "Experience refinement",
  "reliability-update": "Reliability update",
  "seasonal-update": "Seasonal update",
});
/** The kind a category implies. */
export const categoryKind = (c: ReleaseCategory): ReleaseKind => (c === "major-release" ? "major" : "minor");

/**
 * The words Release Studio may change for one feature in one release.
 * The inventory keeps the facts (what it is, where it lives, who can use
 * it, the pull requests); a release may say them in its own words.
 */
export interface FeatureCopy {
  name?: string;
  summary?: string;
  benefit?: string;
  detail?: string;
}
export const FEATURE_COPY_FIELDS = ["name", "summary", "benefit", "detail"] as const;
export type FeatureCopyField = (typeof FEATURE_COPY_FIELDS)[number];

/** What the closing page says once a student has been through the release. */
export interface ReleaseCompletion {
  headline: string;
  message: string;
}

/** The closing page's words when a release doesn't set its own. */
export const DEFAULT_COMPLETION: Readonly<ReleaseCompletion> = Object.freeze({
  headline: "Everything we build begins with your journey.",
  message: "Now make it yours.",
});

/**
 * Where a release is in its life.
 *
 * - `draft`: being written. Visible only to the owner's preview (Phase 03).
 * - `review`: complete and validated, waiting for the owner's approval.
 * - `published`: what students see. Its content is frozen: the catalog
 *   records a fingerprint per published revision, and a changed word
 *   without a new revision fails validation.
 * - `archived`: kept in history, never offered as the latest.
 */
export type ReleaseStatus = "draft" | "review" | "published" | "archived";
export const RELEASE_STATUSES: readonly ReleaseStatus[] = ["draft", "review", "published", "archived"];

/** What the release was prepared from: exact boundaries in the repository's history. */
export interface ReleaseSource {
  repository: string;
  /** The first and last merged pull requests the release covers. */
  firstPr: number;
  lastPr: number;
  /** `main` just before the first included pull request merged (40 hex digits). */
  baseCommit: string;
  /** `main` at the audit; everything included is an ancestor of it (40 hex digits). */
  targetCommit: string;
  /** When the audit was taken (ISO 8601, UTC). */
  auditedAt: string;
  /** Merged pull requests whose changes the release describes, ascending. */
  includedPrs: number[];
  /** Pull requests in the range left out, ascending, each with its reason in the ledger (pr-ledger.ts). */
  excludedPrs: number[];
}

/**
 * Whether a release may be announced, and when an announcement may come
 * back. A student who dismissed or finished a release is announced to
 * again only for a later revision whose `announceRevision` is higher: the
 * owner's explicit decision that the change is worth an interruption.
 */
export interface ReleaseAnnouncement {
  /** Announce at all (a major release normally does; a minor one never does). */
  enabled: boolean;
  /** Raised only when a revision deserves a fresh announcement. Starts at 1. */
  announceRevision: number;
  /** The Popup Studio campaign that carries the announcement, once Release Studio links one (Phase 03). */
  popupCampaignId?: string;
  /**
   * The announcement Release Studio proposes (Discover ONE): its words and
   * look, used when the owner chooses Publish & announce. Not part of what
   * students read in Discover, so changing it never needs a new preview.
   */
  invitation?: AnnouncementInvitation;
}

/** How the announcement looks: three approved combinations of Popup Studio's icon, tone and layout. */
export type InvitationAppearance = "spotlight" | "calm" | "celebration";
export const INVITATION_APPEARANCES: readonly InvitationAppearance[] = ["spotlight", "calm", "celebration"];
/** Who Popup Studio offers it to (Discover still leaves out anyone who has explored the release). */
export type InvitationAudience = "everyone" | "active";
export const INVITATION_AUDIENCES: readonly InvitationAudience[] = ["everyone", "active"];
/** When in a visit it may appear: Popup Studio's two interrupt policies. */
export type InvitationTiming = "next_opening" | "safe_moment";
export const INVITATION_TIMINGS: readonly InvitationTiming[] = ["next_opening", "safe_moment"];

export interface AnnouncementInvitation {
  /** The small line above the headline; the release's title when absent. */
  eyebrow?: string;
  headline: string;
  /** One sentence under the headline. */
  message: string;
  /** The button that opens the release. */
  action: string;
  appearance?: InvitationAppearance;
  audience?: InvitationAudience;
  timing?: InvitationTiming;
}

/** The announcement's words when a release doesn't propose its own (Popup Studio's What's new template). */
export const DEFAULT_INVITATION: Readonly<Omit<AnnouncementInvitation, "eyebrow">> = Object.freeze({
  headline: "A lot has changed.",
  message: "Discover the improvements we have been building around your preparation.",
  action: "Explore what's new",
  appearance: "spotlight",
  audience: "everyone",
  timing: "next_opening",
});
export const INVITATION_LIMITS = Object.freeze({ eyebrow: 40, headline: 90, message: 160, action: 32 });

/** Who may see the release at all. Availability of each feature is decided separately (availability.ts). */
export interface ReleaseAvailability {
  /** Signed-in students in the app. */
  students: boolean;
  /** The public demo, on its sample account. */
  demo: boolean;
  /** The public /whats-new page, limited to features marked public-safe. */
  public: boolean;
}

export interface DiscoverRelease {
  id: string;
  schemaVersion: number;
  /** Raised with every published change. A draft carries the revision it will publish as. */
  revision: number;
  slug: string;
  kind: ReleaseKind;
  /** The campaign name: "The Next Chapter". */
  title: string;
  subtitle: string;
  summary: string;
  status: ReleaseStatus;
  source: ReleaseSource;
  chapters: DiscoverChapter[];
  /** The release before this one, in history. */
  previousReleaseId?: string;
  /** Set when published (ISO 8601). */
  publishedAt?: string;
  availability: ReleaseAvailability;
  announcement: ReleaseAnnouncement;
  /** Release-note entries (release-notes.ts) listed under All changes, beyond the chapters' features. */
  releaseNotes: string[];
  /** The gallery's exhibits, in order of importance. Optional: a release without one shows its chapters instead. */
  gallery?: GalleryExhibit[];

  /* ── Release Studio (Phase 03): all optional, so a code manifest can leave them out ── */

  /** The release's working name in Release Studio ("December 2026 release"). Students read `title`. */
  name?: string;
  /** What kind of release it is. Implies `kind` (categoryKind). */
  category?: ReleaseCategory;
  /** This release's words for a feature, over the inventory's. Only for features the release shows. */
  copy?: Record<string, FeatureCopy>;
  /** Inventory entries the owner left out of All changes (a detail only developers would care about). */
  excluded?: string[];
  /** Entries this release treats as replaced by another of its features: shown nowhere, kept for the record. */
  superseded?: Record<string, string>;
  /** The closing page's words (DEFAULT_COMPLETION when absent). */
  completion?: ReleaseCompletion;

  /* ── Discover ONE: what a release package describes itself ── */

  /**
   * Improvements and release notes the release describes itself, for
   * pull requests this version's code inventory doesn't know (a release
   * prepared as a package, outside a code change). They are words and
   * references only: what they may point at (destinations, samples,
   * walkthroughs, product features) is still this version's allowlists,
   * and what they say is frozen into each published revision.
   */
  definitions?: ReleaseDefinitions;
}

/* ── the gallery ─────────────────────────────────────────────── */

/** Art the workspace draws for an exhibit, from theme tokens and real components. Never an image from a manifest. */
export type ExhibitArt = "echo-orb" | "focus-ring" | "intent-structure" | "solace-paper" | "flow-stages" | "fluid-loaders" | "crimson-glass" | "dock" | "guidance" | "trust";
export const EXHIBIT_ARTS: readonly ExhibitArt[] = ["echo-orb", "focus-ring", "intent-structure", "solace-paper", "flow-stages", "fluid-loaders", "crimson-glass", "dock", "guidance", "trust"];

/** How much room an exhibit takes in the asymmetric gallery: its importance, not its shape. */
export type ExhibitSize = "hero" | "large" | "wide" | "standard";
export const EXHIBIT_SIZES: readonly ExhibitSize[] = ["hero", "large", "wide", "standard"];

/** One exhibit: an inventory feature, shown with its own art direction, opening its chapter at the feature. */
export interface GalleryExhibit {
  id: string;
  /** An inventory feature placed in `chapter`. */
  feature: string;
  chapter: string;
  /** A subtle identity label: the internal project name, never the headline. */
  label: string;
  headline: string;
  /** One sentence: what gets easier. */
  statement: string;
  art: ExhibitArt;
  size: ExhibitSize;
}

/* ── a chapter ───────────────────────────────────────────────── */

/**
 * Every chapter tells the same four things, in order:
 *   1. what was introduced (`headline`, `introduced`),
 *   2. why it matters (`matters`),
 *   3. experience it (`demonstration`, synthetic and isolated),
 *   4. use it yourself (`actions`, the real feature, clearly separate).
 */
export interface DiscoverChapter {
  id: string;
  /** A short line above the title: "Chapter 01". */
  eyebrow?: string;
  /** The chapter's name: "Intelligent Preparation". */
  title: string;
  /** Its message: "Your thoughts become progress. Your time becomes momentum." */
  headline: string;
  /** One or two sentences: what was introduced. */
  introduced: string;
  /** One or two sentences: why it matters to a student. */
  matters: string;
  features: ChapterFeature[];
  presentation: ChapterPresentation;
  demonstration?: DemonstrationReference;
  actions: DiscoverAction[];
  /** Show the repository's before-and-after pairs for the chapter's features (evidence.ts). Shown unless false. */
  evidence?: boolean;
}

/** An inventory feature placed in a chapter. The words come from the inventory. */
export interface ChapterFeature {
  feature: string;
  /** `lead` features carry the chapter; `supporting` ones are listed under them. */
  role: "lead" | "supporting";
}

/* ── presentation (Phase 02 draws it; Phase 01 fixes the vocabulary) ── */

/** How a chapter is laid out. Each is a layout Phase 02 implements once and every release reuses. */
export type ChapterLayout = "editorial" | "split-demo" | "gallery" | "before-after" | "quiet";
export const CHAPTER_LAYOUTS: readonly ChapterLayout[] = ["editorial", "split-demo", "gallery", "before-after", "quiet"];

/** Art drawn by the app from theme tokens (inline SVG or CSS), never a downloaded image or video. */
export type ChapterArt = "echo-orb" | "focus-clock" | "notebook" | "dock" | "themes" | "walkthrough" | "shield" | "horizon";
export const CHAPTER_ARTS: readonly ChapterArt[] = ["echo-orb", "focus-clock", "notebook", "dock", "themes", "walkthrough", "shield", "horizon"];

/** How much a chapter moves when motion is allowed. Reduced motion is always `still`. */
export type MotionProfile = "still" | "calm" | "lively";
export const MOTION_PROFILES: readonly MotionProfile[] = ["still", "calm", "lively"];

export interface ChapterPresentation {
  layout: ChapterLayout;
  art: ChapterArt;
  motion: MotionProfile;
}

export interface DemonstrationReference {
  /** An id in the demonstration registry (demonstrations.ts). */
  id: string;
  /** What to show where the demonstration isn't available to this viewer: a still, synthetic explanation. */
  fallback: "explain";
}

/* ── actions: "use it yourself" ──────────────────────────────── */

/** App surfaces that open over any page. Each maps to an existing opener (integration.ts). */
export type DiscoverSurface = "capture" | "focus" | "echo" | "help" | "appearance";
export const DISCOVER_SURFACES: readonly DiscoverSurface[] = ["capture", "focus", "echo", "help", "appearance"];

/**
 * What a button in a chapter does. There is no kind that takes a URL:
 * every destination is an id in destinations.ts, so a manifest can't
 * send anyone off the site or to a page that doesn't exist.
 */
export type DiscoverAction =
  /** Go to a real page of the app or the public site. */
  | { kind: "open"; label: string; destination: string }
  /** Open a real app surface (Daily Capture, Focus, Echo, Help, Appearance). */
  | { kind: "surface"; label: string; surface: DiscoverSurface }
  /** Play the existing How to fill walkthrough for a form. */
  | { kind: "walkthrough"; label: string; walkthrough: WalkthroughId }
  /** Start a registered, synthetic demonstration. */
  | { kind: "demonstration"; label: string; demonstration: string }
  /** Open the All changes list. */
  | { kind: "release-notes"; label: string };

/* ── the feature inventory ───────────────────────────────────── */

/** The ten kinds of change the audit sorts every improvement into. */
export type ChangeCategory =
  | "major-capability"
  | "redesign"
  | "navigation"
  | "guidance"
  | "reliability"
  | "privacy-security"
  | "administration"
  | "developer"
  | "superseded"
  | "restricted";
export const CHANGE_CATEGORIES: readonly ChangeCategory[] = [
  "major-capability",
  "redesign",
  "navigation",
  "guidance",
  "reliability",
  "privacy-security",
  "administration",
  "developer",
  "superseded",
  "restricted",
];

/** What the code says about the thing described, at the audit's target commit. */
export type ImplementationStatus = "shipped" | "shipped-default-off" | "superseded" | "removed";

/**
 * What a student needs for a feature to be usable. availability.ts turns
 * this, plus who is looking, into one of the states a page shows.
 */
export type AvailabilityRequirement =
  /** Works for anyone with the product feature (lib/features.ts). */
  | { kind: "feature"; feature: FeatureKey }
  /** Applies on its own, with nothing to open (a fix, a safeguard). */
  | { kind: "background" }
  /** The public website: no account needed. */
  | { kind: "public" }
  /** Echo's workspace, or one of its inputs. Build switch, runtime control and device all count. */
  | { kind: "echo"; input: "workspace" | "typed" | "voice" }
  /** Focus Mode. Build switch and runtime control both count. */
  | { kind: "focus" }
  /** Only for Admin Center roles holding this permission. */
  | { kind: "permission"; permission: Permission | DiscoverStaffPermission }
  /** Implemented, kept off: not offered to anyone yet. */
  | { kind: "unreleased"; reason: string }
  /** Replaced or retired; kept so history reads correctly. */
  | { kind: "archived"; replacedBy?: string };

/** Release Studio's permissions (studio.ts, and roles.ts since Phase 03). */
export type DiscoverStaffPermission = "releases.manage" | "releases.publish" | "releases.analytics.read";

/** Where a student meets the feature, as the account mode that reaches it. */
export type AccountReach = "any" | "cloud" | "demo" | "public" | "staff";

/** How the Phase 02 gallery shows a feature. */
export type FeatureVisual = "spotlight" | "before-after" | "gallery" | "card" | "list";

export interface FeatureEntry {
  /** Stable for ever: chapters, progress and history refer to it. */
  id: string;
  /** The internal project, as the repository names it: "ECHO", "SOLACE". */
  project: string;
  /** What a student calls it. */
  name: string;
  /** One sentence. */
  summary: string;
  /** A few sentences, plain and accurate. */
  detail: string;
  /** The difficulty it removes, in the student's terms. */
  problem: string;
  /** What gets easier. */
  benefit: string;
  /** Where to find it (destinations.ts), if anywhere. */
  destination?: string;
  /** The pull requests that introduced or changed it, ascending. */
  sourcePrs: number[];
  /** Files that implement it at the target commit; a test checks each one exists. */
  sourceFiles: string[];
  category: ChangeCategory;
  status: ImplementationStatus;
  availability: AvailabilityRequirement;
  reach: AccountReach;
  /** What it doesn't do, said plainly. */
  limitations: string[];
  /** A registered demonstration that shows it, if one is planned. */
  demonstration?: string;
  /** The How to fill walkthrough that already teaches it, if any. */
  walkthrough?: WalkthroughId;
  visual: FeatureVisual;
  /** Safe to describe on the public website. */
  publicSafe: boolean;
  /** Listed only in All changes, not given a place in a chapter. */
  notesOnly: boolean;
  /** For superseded entries: the entry that replaced it. */
  supersededBy?: string;
  /**
   * How it works, in two to five short steps: what "Experience it" shows
   * when there's no sample to try. Words only; the app draws them.
   */
  steps?: string[];
}

/* ── package-defined content (Discover ONE) ─────────────────── */

/**
 * The kinds of change a package may describe: what students meet.
 * Administration, developer, superseded and restricted work is described
 * in code only, where a pull request is reviewed.
 */
export const PACKAGE_FEATURE_CATEGORIES = ["major-capability", "redesign", "navigation", "guidance", "reliability", "privacy-security"] as const satisfies readonly ChangeCategory[];
export type PackageFeatureCategory = (typeof PACKAGE_FEATURE_CATEGORIES)[number];

/**
 * What a package-defined improvement may need, all checked by the running
 * app (availability.ts): a package can say a feature needs less than
 * everything, never grant it. Staff-only, unreleased and retired work
 * can't be declared by a package.
 */
export const PACKAGE_AVAILABILITY_KINDS = ["feature", "background", "public", "echo", "focus"] as const satisfies readonly AvailabilityRequirement["kind"][];
export const PACKAGE_REACH = ["any", "cloud", "demo", "public"] as const satisfies readonly AccountReach[];
/** How a package may show an improvement: before-and-after pairs need the repository's own screenshots (evidence.ts). */
export const PACKAGE_VISUALS = ["spotlight", "gallery", "card", "list"] as const satisfies readonly FeatureVisual[];

/** One improvement a package describes: the inventory's facts, written by whoever prepared the package. */
export interface PackageFeature {
  id: string;
  project: string;
  name: string;
  summary: string;
  detail: string;
  problem: string;
  benefit: string;
  destination?: string;
  /** Pull requests of this release only, ascending. */
  sourcePrs: number[];
  /** Repository paths that implement it at the release's target commit. Not checked against GitHub. */
  sourceFiles: string[];
  /** Commits that implement it (7 to 40 hex digits). */
  commits?: string[];
  /** What the preparer checked in the merged code, in a sentence (for the owner's review; never shown to students). */
  evidence?: string;
  category: PackageFeatureCategory;
  availability: AvailabilityRequirement;
  reach: (typeof PACKAGE_REACH)[number];
  limitations: string[];
  demonstration?: string;
  walkthrough?: WalkthroughId;
  steps?: string[];
  visual: (typeof PACKAGE_VISUALS)[number];
  publicSafe: boolean;
  notesOnly: boolean;
}

/** A smaller change a package describes, for All changes. Always for students. */
export interface PackageNote {
  id: string;
  title: string;
  detail: string;
  category: PackageFeatureCategory;
  sourcePrs: number[];
  sourceFiles?: string[];
  commits?: string[];
}

export interface ReleaseDefinitions {
  features: PackageFeature[];
  notes: PackageNote[];
}

/* ── detailed release notes (smaller fixes, engineering) ─────── */

export type ReleaseNoteAudience = "students" | "public" | "administrators" | "developers";

export interface ReleaseNote {
  id: string;
  title: string;
  /** One or two sentences. */
  detail: string;
  category: ChangeCategory;
  audience: ReleaseNoteAudience;
  sourcePrs: number[];
  sourceFiles: string[];
  /** Shown to students in All changes (administrator and developer notes stay in the docs). */
  studentVisible: boolean;
}

/* ── the pull-request ledger ─────────────────────────────────── */

/**
 * How the audit treated one pull request.
 *
 * - `included`: merged into the target's first-parent history; its changes are described.
 * - `merged-via-combined`: merged (GitHub marks it so) by being part of a combining
 *   pull request; its changes are described once, under its own number.
 * - `combined`: the combining pull request itself; only its own follow-up fixes are described.
 * - `excluded-open`: still open at the audit; nothing of it is released.
 * - `excluded-unmerged`: closed without merging; nothing of it is released.
 */
export type PrDisposition = "included" | "merged-via-combined" | "combined" | "excluded-open" | "excluded-unmerged";

export interface PrRecord {
  number: number;
  title: string;
  disposition: PrDisposition;
  /** The merge commit on main, for merged pull requests (40 hex digits). */
  mergeCommit?: string;
  mergedAt?: string;
  /** For `merged-via-combined`: the pull request that carried it. */
  via?: number;
  /** For `combined`: the pull requests it carried. */
  carries?: number[];
  /** What the audit found worth recording: supersessions, exclusions, defaults. */
  note: string;
}

/** The exact range a release inventory was taken over. */
export interface ReleaseBoundary {
  repository: string;
  firstPr: number;
  lastPr: number;
  baseCommit: string;
  targetCommit: string;
  auditedAt: string;
}
