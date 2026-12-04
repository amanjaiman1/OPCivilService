import type { PopupDefinition } from "../popups/types";
import type { PublicReleaseView } from "./public-view";
import type { AccountReach, AnnouncementInvitation, AvailabilityRequirement, ChangeCategory, DiscoverRelease, ImplementationStatus, ReleaseCategory, ReleaseNoteAudience } from "./schema";
import type { PublicationKind, ReleaseLifecycle, WorkingState } from "./studio";
import type { ReleaseCheck } from "./studio-check";
import type { DiscoverView } from "./view";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what Release Studio's API says
   The shapes the Admin API returns for /api/admin/releases and the
   Studio's pages read. Types only (and one list), so the pages carry
   none of the server's code.
   ════════════════════════════════════════════════════════════════ */

/** The kinds a publish request may ask for (a rollback has its own route). */
export const PUBLICATION_KINDS_FOR_REQUEST = ["release", "correction", "experience"] as const;

export interface StudioPopupBrief {
  id: string;
  name: string;
  status: "draft" | "published" | "paused" | "ended" | "archived";
  state: string;
}

/** One release, as the overview lists it. */
export interface StudioReleaseBrief {
  id: string;
  key: string;
  slug: string;
  status: ReleaseLifecycle;
  workingState: WorkingState;
  version: number;
  currentRevision: number | null;
  announceRevision: number | null;
  firstPr: number;
  lastPr: number;
  title: string;
  subtitle: string;
  name: string | null;
  category: ReleaseCategory | null;
  kind: "major" | "minor";
  popupCampaignId: string | null;
  popup: StudioPopupBrief | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  publishedAt: string | null;
  revisedAt: string | null;
  archivedAt: string | null;
  createdByEmail: string | null;
  updatedByEmail: string | null;
  publishedByEmail: string | null;
}

export interface StudioActivity {
  id: number;
  action: string;
  targetId: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actorRole: "super_admin" | "admin" | "moderator" | null;
  actorEmail: string | null;
}

export interface CatalogSeed {
  id: string;
  title: string;
  subtitle: string;
  firstPr: number;
  lastPr: number;
  chapters: number;
}

export interface StudioReleaseList {
  generatedAt: string;
  releases: StudioReleaseBrief[];
  counts: Partial<Record<ReleaseLifecycle, number>>;
  activity: StudioActivity[];
  /** Catalog releases not in the Studio yet, ready to import. */
  seeds: CatalogSeed[];
}

export interface StudioRevision {
  revision: number;
  kind: PublicationKind;
  fingerprint: string;
  announceRevision: number;
  restoredFrom: number | null;
  reason: string | null;
  createdAt: string;
  hasPublicPage: boolean;
  actorEmail: string | null;
}

export interface StudioHistoryEntry {
  id: number;
  action: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actorRole: "super_admin" | "admin" | "moderator" | null;
  actorEmail: string | null;
}

/** One release, whole, with its checks. */
export interface ReleaseDetail extends StudioReleaseBrief {
  /** The working copy, as stored: always a draft, numbered for its next revision. */
  working: DiscoverRelease;
  /** The manifest students read now, when published. */
  current: DiscoverRelease | null;
  revisions: StudioRevision[];
  history: StudioHistoryEntry[];
  others: { key: string; status: ReleaseLifecycle; firstPr: number; lastPr: number }[];
  check: ReleaseCheck;
  /** How the working copy may be published, once it passes. */
  kinds: PublicationKind[];
}

export interface CheckResponse {
  check: ReleaseCheck;
  kinds: PublicationKind[];
  /** Every page of the preview, by its address, when asked for and the release is valid. */
  views: Record<string, DiscoverView> | null;
  /** What /whats-new would show (null when the release isn't for the public website). */
  publicView?: PublicReleaseView | null;
}

/** An inventory entry's facts, as the editor shows them. The words may be the release's own (copy). */
export interface InventoryFact {
  id: string;
  project: string;
  name: string;
  summary: string;
  benefit: string;
  detail: string;
  category: ChangeCategory;
  status: ImplementationStatus;
  availability: AvailabilityRequirement;
  reach: AccountReach;
  publicSafe: boolean;
  notesOnly: boolean;
  sourcePrs: number[];
  sourceFiles: string[];
  limitations: string[];
  demonstration: string | null;
  supersededBy: string | null;
  /** Described by the release itself (a Discover package), not by this version's code. */
  origin?: "package";
}

export interface ReleaseReference {
  inventory: InventoryFact[];
  notes: { id: string; title: string; detail: string; category: ChangeCategory; audience: ReleaseNoteAudience; sourcePrs: number[]; studentVisible: boolean }[];
  destinations: { id: string; href: string; audience: "app" | "public"; describes: string }[];
  demonstrations: { id: string; title: string; purpose: string; features: string[] }[];
  walkthroughs: string[];
  surfaces: string[];
  layouts: string[];
  arts: string[];
  motions: string[];
  exhibitArts: string[];
  exhibitSizes: string[];
  categories: { id: ReleaseCategory; label: string }[];
  limits: Record<string, number>;
  seeds: CatalogSeed[];
  /** The Next Chapter's audited range: later pull requests belong to a later release. */
  boundary: { firstPr: number; lastPr: number; targetCommit: string };
}

/** Release Studio's figures. A null count is fewer than five, never shown. */
export interface ReleaseInsights {
  available: boolean;
  reason?: string;
  revision?: number;
  minimum?: number;
  reached?: number | null;
  completed?: number | null;
  inProgress?: number | null;
  dismissed?: number | null;
  chapters?: Record<string, number | null>;
  asOf?: string;
  cached?: boolean;
  popup?: { id: string; name: string; status: string; state: string; reached: number | null; primary: number | null; dismissed: number | null; snoozedAccounts: number | null } | null;
}

/* ── Discover ONE: the announcement, from Release Studio ─────── */

/** The Popup Studio campaign linked to a release, as Release Studio shows it. */
export interface LinkedCampaign {
  id: string;
  name: string;
  status: "draft" | "published" | "paused" | "ended" | "archived";
  /** Popup Studio's own reading of it now: draft, scheduled, live, paused, ended, expired, archived. */
  state: string;
  revision: number;
  startsAt: string | null;
  endsAt: string | null;
  publishedAt: string | null;
}

/**
 * What an announcement step left behind, read back from Popup Studio:
 * `active` only when the campaign is live there. `failed` names the step
 * that didn't complete; the campaign (if any) is as it is now.
 */
export interface AnnouncementOutcome {
  state: "active" | "scheduled" | "draft" | "paused" | "ended" | "none" | "failed";
  campaign: LinkedCampaign | null;
  failed: "create" | "update" | "activate" | null;
  message: string | null;
}

export interface AnnouncementView {
  campaign: LinkedCampaign | null;
  /** The words: the campaign's own once there is one, else what the release proposes. */
  invitation: AnnouncementInvitation;
  /** The campaign's content, for the preview (null before there is a campaign, or without popups.manage). */
  definition: PopupDefinition | null;
  /** The reader may see Popup Studio's campaign (popups.manage). */
  readable: boolean;
}

/** What publishing answers: the release, then the announcement if one was asked for. */
export interface PublishAnswer {
  id: string;
  status: string;
  currentRevision: number | null;
  announcement: AnnouncementOutcome | null;
}

/** The AI preparation kit (Prepare with AI), generated from this version's allowlists. */
export interface PreparationKit {
  generatedAt: string;
  formatVersion: number;
  /** The package specification, in Markdown, from the validator's own limits and vocabularies. */
  specification: string;
  /** Destinations, samples, walkthroughs, presets and product features this version supports, in Markdown. */
  registries: string;
  /** The instructions for an outside assistant, with {{placeholders}} for the owner's range and wishes. */
  instructions: string;
  /** A valid example package. */
  example: { fileName: string; package: unknown };
  /** Releases Release Studio has, so a new range doesn't overlap them. */
  releases: { key: string; title: string; status: string; firstPr: number; lastPr: number }[];
  repository: string;
}
