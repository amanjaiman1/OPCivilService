import { discoverStatus, resumeChapter, type DiscoverRecord, type DiscoverStatus, type ReleaseShape } from "./progress";
import { RELEASE_CATEGORIES, isDiscoverId, type DiscoverRelease, type ReleaseCategory, type ReleaseKind } from "./schema";
import type { ReleaseSnapshot } from "./snapshot";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what the entry points know
   Home's card, the row in Help & feedback, Product updates in Settings
   and the announcement popup need a few facts per release, never its
   content: which releases exist, the latest, their chapters' ids (for
   progress), their dates, who they're for, and the Popup Studio
   campaign announcing one. That is a ReleaseBrief. The app's layout
   reads them once on the server (lib/release-studio/published.ts) and
   hands every page the same small list, so no entry point makes a
   request of its own and none moves the page when it appears.

   Pure and small: entry points run this in the browser. No catalog,
   no inventory, no validator here (tests/discover-demonstrations.test.ts).
   ════════════════════════════════════════════════════════════════ */

export interface ReleaseBrief {
  id: string;
  slug: string;
  /** The revision students read now. */
  revision: number;
  /** Raised only when a revision deserves a fresh announcement (a correction never does). */
  announceRevision: number;
  kind: ReleaseKind;
  category: ReleaseCategory | null;
  title: string;
  subtitle: string;
  /** "published" where Discover is live; "draft" in the owner's preview. */
  status: "published" | "draft";
  /** When it was first published. */
  publishedAt: string | null;
  /** When the revision students read now was published, if after the first. */
  revisedAt: string | null;
  firstPr: number;
  lastPr: number;
  chapterIds: string[];
  /** How many features its chapters present. */
  features: number;
  audience: { students: boolean; demo: boolean; public: boolean };
  /** It may be announced (a major release with announcements on). */
  announce: boolean;
  /** The Popup Studio campaign Release Studio linked to it. */
  popupCampaignId: string | null;
}

export interface DiscoverSummary {
  /** Where the releases come from: the code catalog's drafts (the owner's preview) or Release Studio's publications. */
  source: "preview" | "published";
  /** Newest first. */
  releases: ReleaseBrief[];
  /** Announcement campaigns of releases since archived: never shown, whatever Popup Studio still has live. */
  retiredCampaigns: string[];
}

/** A release's brief, from its snapshot. `extra` carries what the database knows beyond it. */
export function briefOf(
  snapshot: Pick<ReleaseSnapshot, "release">,
  extra: { revisedAt?: string | null; popupCampaignId?: string | null } = {},
): ReleaseBrief {
  const r: DiscoverRelease = snapshot.release;
  return {
    id: r.id,
    slug: r.slug,
    revision: r.revision,
    announceRevision: r.announcement.announceRevision,
    kind: r.kind,
    category: r.category ?? null,
    title: r.title,
    subtitle: r.subtitle,
    status: r.status === "published" ? "published" : "draft",
    publishedAt: r.publishedAt ?? null,
    revisedAt: extra.revisedAt ?? null,
    firstPr: r.source.firstPr,
    lastPr: r.source.lastPr,
    chapterIds: r.chapters.map((c) => c.id),
    features: r.chapters.reduce((n, c) => n + c.features.length, 0),
    audience: { students: r.availability.students, demo: r.availability.demo, public: r.availability.public },
    announce: r.kind === "major" && r.announcement.enabled,
    popupCampaignId: extra.popupCampaignId ?? null,
  };
}

/* ── reading it strictly ─────────────────────────────────────── */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max && !/[<>`]/.test(v);
const isIso = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readBrief(raw: unknown): ReleaseBrief | null {
  if (!isObj(raw) || !isDiscoverId(raw.id) || !isDiscoverId(raw.slug) || !isInt(raw.revision, 1) || !isInt(raw.announceRevision, 1)) return null;
  if (raw.kind !== "major" && raw.kind !== "minor") return null;
  if (!text(raw.title, 60) || !text(raw.subtitle, 120) || (raw.status !== "published" && raw.status !== "draft")) return null;
  if (!isInt(raw.firstPr, 1) || !isInt(raw.lastPr, 1) || !isInt(raw.features)) return null;
  if (!Array.isArray(raw.chapterIds) || raw.chapterIds.length > 24 || !raw.chapterIds.every(isDiscoverId)) return null;
  const a = raw.audience;
  if (!isObj(a) || typeof a.students !== "boolean" || typeof a.demo !== "boolean" || typeof a.public !== "boolean") return null;
  if (typeof raw.announce !== "boolean") return null;
  return {
    id: raw.id,
    slug: raw.slug,
    revision: raw.revision,
    announceRevision: raw.announceRevision,
    kind: raw.kind,
    category: RELEASE_CATEGORIES.includes(raw.category as never) ? (raw.category as ReleaseCategory) : null,
    title: raw.title,
    subtitle: raw.subtitle,
    status: raw.status,
    publishedAt: isIso(raw.publishedAt) ? raw.publishedAt : null,
    revisedAt: isIso(raw.revisedAt) ? raw.revisedAt : null,
    firstPr: raw.firstPr,
    lastPr: raw.lastPr,
    chapterIds: [...raw.chapterIds],
    features: raw.features,
    audience: { students: a.students, demo: a.demo, public: a.public },
    announce: raw.announce,
    popupCampaignId: typeof raw.popupCampaignId === "string" && UUID.test(raw.popupCampaignId) ? raw.popupCampaignId.toLowerCase() : null,
  };
}

/** A summary as handed over, read strictly: a malformed release is left out, a malformed summary is none. */
export function readSummary(raw: unknown): DiscoverSummary | null {
  if (!isObj(raw) || (raw.source !== "preview" && raw.source !== "published") || !Array.isArray(raw.releases)) return null;
  const releases = raw.releases
    .slice(0, 50)
    .map(readBrief)
    .filter((b): b is ReleaseBrief => b !== null)
    .filter((b) => raw.source === "preview" || b.status === "published");
  releases.sort((x, y) => y.lastPr - x.lastPr);
  const retired = Array.isArray(raw.retiredCampaigns) ? raw.retiredCampaigns.filter((c): c is string => typeof c === "string" && UUID.test(c)).map((c) => c.toLowerCase()).slice(0, 200) : [];
  return { source: raw.source, releases, retiredCampaigns: retired };
}

/* ── what each entry point shows ─────────────────────────────── */

export type EntryViewer = "student" | "demo";

/** The releases this viewer may open, newest first: students' for an account, the demo's in the demo. */
export function releasesFor(summary: DiscoverSummary | null, viewer: EntryViewer): ReleaseBrief[] {
  if (!summary) return [];
  return summary.releases.filter((b) => (viewer === "demo" ? b.audience.demo : b.audience.students));
}

/** The latest release this viewer may open, or null: then no entry point shows anything. */
export function latestFor(summary: DiscoverSummary | null, viewer: EntryViewer): ReleaseBrief | null {
  return releasesFor(summary, viewer)[0] ?? null;
}

export const briefShape = (b: ReleaseBrief): ReleaseShape => ({ id: b.id, revision: b.revision, chapters: b.chapterIds, announceRevision: b.announceRevision });

/** Where a student stands with a release, from their own record. */
export function briefStatus(record: DiscoverRecord | undefined, b: ReleaseBrief): DiscoverStatus {
  return discoverStatus(record, briefShape(b));
}

export interface EntryAction {
  /** The words on Home's card and in Settings. */
  label: "Explore what's new" | "Continue exploring" | "Revisit the update";
  /** After the release is explored, the entry point steps back. */
  quiet: boolean;
  /** A small "New" mark where an entry point has room for one. */
  fresh: boolean;
}

export function entryAction(status: DiscoverStatus): EntryAction {
  switch (status) {
    case "new":
      return { label: "Explore what's new", quiet: false, fresh: true };
    case "started":
      return { label: "Continue exploring", quiet: false, fresh: false };
    case "updated":
      // Finished before, and chapters were added since: there is something left to see.
      return { label: "Continue exploring", quiet: false, fresh: true };
    case "completed":
      return { label: "Revisit the update", quiet: true, fresh: false };
  }
}

/**
 * Where an entry point's button goes: always a release's own address (a
 * stable link, whatever is published later), at the chapter to pick up
 * at while it's being explored.
 */
export function entryHref(b: ReleaseBrief, record: DiscoverRecord | undefined): string {
  const status = briefStatus(record, b);
  if (status === "new" || status === "completed") return `/discover/${b.id}`;
  const resume = resumeChapter(record, briefShape(b));
  return resume ? `/discover/${b.id}/${resume}` : `/discover/${b.id}`;
}

/** "10 December 2026". */
export function releaseDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : null;
}
