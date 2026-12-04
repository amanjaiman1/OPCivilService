import { DEFAULT_CONTEXT, RELEASE_CATALOG, releaseHistory, validateCatalog, type ResolvedChapter, type ResolvedFeature } from "./catalog";
import { demonstration } from "./demonstrations";
import { EVIDENCE_PAIRS, type EvidencePair } from "./evidence";
import type { DiscoverRoute } from "./integration";
import { DEFAULT_COMPLETION, type AvailabilityRequirement, type DiscoverRelease, type FeatureEntry, type GalleryExhibit, type ReleaseCategory, type ReleaseCompletion, type ReleaseStatus } from "./schema";
import { currentRequirement, snapshotRelease, type ReleaseSnapshot, type SnapshotFeature } from "./snapshot";
import type { ReleaseBrief } from "./summary";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what one page of the workspace needs
   The route page (app/(product)/(app)/discover) runs this on the server
   and hands the result to the workspace, so the catalog, the inventory
   and the validator never reach a browser: a page gets the words it
   shows and nothing else. Every address resolves here or is a 404;
   nothing is guessed.

   Pages are built from snapshots (snapshot.ts): the frozen revisions
   Release Studio published, where Discover is live, or snapshots of
   the code catalog's drafts, made on the spot, for the owner's preview.
   Either way a page says exactly what the snapshot says, and what each
   feature needs to be used comes from the running inventory, so a
   feature retired since publication reads as retired.

   In a preview, the newest release is "the latest" whatever its status,
   and History lists drafts too, marked as not published.
   ════════════════════════════════════════════════════════════════ */

/** A release, as the workspace's top bar, welcome and progress need it. */
export interface ReleaseSummary {
  id: string;
  slug: string;
  revision: number;
  kind: DiscoverRelease["kind"];
  category: ReleaseCategory | null;
  title: string;
  subtitle: string;
  summary: string;
  status: ReleaseStatus;
  announceRevision: number;
  publishedAt: string | null;
  firstPr: number;
  lastPr: number;
  includedPrs: number[];
  chapterIds: string[];
}

export interface ChapterSummary {
  id: string;
  eyebrow: string | null;
  title: string;
  headline: string;
}

/** A gallery exhibit with what its feature needs to be used. */
export interface ExhibitView extends GalleryExhibit {
  featureName: string;
  availability: AvailabilityRequirement;
}

/** A chapter, whole: its features, its before-and-after evidence and the demonstrations its "Experience it" offers. */
export interface ChapterView extends Omit<ResolvedChapter, "evidence"> {
  index: number;
  evidence: EvidencePair[];
  /** Registered demonstration ids, in the order the chapter tells its features. */
  demos: string[];
}

export interface ChangeItem extends ResolvedFeature {
  /** The pull requests that introduced or changed it, for "Technical details". */
  prs: number[];
}

export interface AllChangesView {
  groups: { chapter: ChapterSummary; items: ChangeItem[] }[];
  /** Notes-only features: listed here, with no chapter of their own. */
  more: ChangeItem[];
  /** The smaller fixes students should know about. */
  notes: { id: string; title: string; detail: string; prs: number[] }[];
}

export interface HistoryItem {
  id: string;
  title: string;
  subtitle: string;
  status: ReleaseStatus;
  firstPr: number;
  lastPr: number;
  chapters: number;
  features: number;
  publishedAt: string | null;
}

interface Base {
  release: ReleaseSummary;
  chapters: ChapterSummary[];
}

export type DiscoverView =
  | ({ kind: "overview"; gallery: ExhibitView[] } & Base)
  | ({ kind: "chapter"; chapter: ChapterView } & Base)
  | ({ kind: "all-changes"; changes: AllChangesView } & Base)
  | ({ kind: "complete"; completion: ReleaseCompletion } & Base)
  | { kind: "history"; releases: HistoryItem[] };

/** Where a page's releases come from. */
export interface ViewSource {
  releases: readonly ReleaseSnapshot[];
  /**
   * The running version's inventory, for what each feature needs now.
   * Null: use what the snapshot froze (a preview made from this very
   * inventory, or a test).
   */
  inventory?: ReadonlyMap<string, Pick<FeatureEntry, "status" | "availability">> | null;
}

/* ── the code catalog, for the owner's preview ───────────────── */

let catalogChecked = false;
let catalogSnapshotsMemo: ReleaseSnapshot[] | null = null;

/** The catalog must be valid before any page is built from it: a broken manifest fails the build, never a student's page. */
function assertValid(catalog: readonly DiscoverRelease[]) {
  if (catalogChecked && catalog === RELEASE_CATALOG) return;
  const check = validateCatalog(catalog);
  if (!check.ok) throw new Error(`The Discover catalog is invalid:\n${check.issues.map((i) => `${i.path}: ${i.message}`).join("\n")}`);
  if (catalog === RELEASE_CATALOG) catalogChecked = true;
}

/** Snapshots of the catalog's releases as they are in code: what the preview shows. */
export function catalogSnapshots(catalog: readonly DiscoverRelease[] = RELEASE_CATALOG): ReleaseSnapshot[] {
  assertValid(catalog);
  if (catalog === RELEASE_CATALOG && catalogSnapshotsMemo) return catalogSnapshotsMemo;
  const out = catalog.map((r) => snapshotRelease(r, DEFAULT_CONTEXT));
  if (catalog === RELEASE_CATALOG) catalogSnapshotsMemo = out;
  return out;
}

/** The running inventory, by id, for ViewSource.inventory. */
export function runningInventory(): ReadonlyMap<string, Pick<FeatureEntry, "status" | "availability">> {
  return new Map(DEFAULT_CONTEXT.inventory.map((f) => [f.id, f]));
}

/* ── choosing ────────────────────────────────────────────────── */

const newestFirst = (a: ReleaseSnapshot, b: ReleaseSnapshot) => b.release.source.lastPr - a.release.source.lastPr;

/** The newest release: the newest published one, else (a preview) the newest that isn't archived. */
export function latestOf(releases: readonly ReleaseSnapshot[]): ReleaseSnapshot | null {
  const live = releases.filter((r) => r.release.status !== "archived");
  const published = live.filter((r) => r.release.status === "published");
  const pool = published.length ? published : live;
  return [...pool].sort(newestFirst)[0] ?? null;
}

/** The newest catalog release, for the preview: the newest published one, else the newest that isn't archived. */
export function previewLatest(catalog: readonly DiscoverRelease[] = RELEASE_CATALOG): DiscoverRelease | null {
  const live = catalog.filter((r) => r.status !== "archived");
  const published = live.filter((r) => r.status === "published");
  const pool = published.length ? published : live;
  return [...pool].sort((a, b) => b.source.lastPr - a.source.lastPr)[0] ?? null;
}

/**
 * What a chapter's "Experience it" offers: the demonstration of each of
 * its features, leads first, then the chapter's own if no feature names
 * it; each once, and never one that is another chapter's own (it's shown
 * there). Only registered ids.
 */
export function chapterDemos(chapter: Pick<ResolvedChapter, "id" | "features" | "demonstration">, release: Pick<DiscoverRelease, "chapters">): string[] {
  const elsewhere = new Set(release.chapters.filter((c) => c.id !== chapter.id && c.demonstration).map((c) => c.demonstration!.id));
  const ordered = [...chapter.features.filter((f) => f.role === "lead"), ...chapter.features.filter((f) => f.role === "supporting")];
  const ids: string[] = [];
  const add = (id: string | undefined) => {
    if (!id || ids.includes(id) || !demonstration(id)) return;
    if (elsewhere.has(id) && id !== chapter.demonstration?.id) return;
    ids.push(id);
  };
  for (const f of ordered) add(f.demonstration);
  add(chapter.demonstration?.id);
  return ids;
}

/** The repository's own before-and-after pairs for a chapter's features, leads first. */
export function chapterEvidence(chapter: Pick<ResolvedChapter, "features">): EvidencePair[] {
  const ordered = [...chapter.features.filter((f) => f.role === "lead"), ...chapter.features.filter((f) => f.role === "supporting")];
  return ordered.flatMap((f) => EVIDENCE_PAIRS.filter((p) => p.feature === f.id));
}

export function releaseSummary(r: DiscoverRelease): ReleaseSummary {
  return {
    id: r.id,
    slug: r.slug,
    revision: r.revision,
    kind: r.kind,
    category: r.category ?? null,
    title: r.title,
    subtitle: r.subtitle,
    summary: r.summary,
    status: r.status,
    announceRevision: r.announcement.announceRevision,
    publishedAt: r.publishedAt ?? null,
    firstPr: r.source.firstPr,
    lastPr: r.source.lastPr,
    includedPrs: [...r.source.includedPrs],
    chapterIds: r.chapters.map((c) => c.id),
  };
}

const chapterSummary = (c: DiscoverRelease["chapters"][number]): ChapterSummary => ({ id: c.id, eyebrow: c.eyebrow ?? null, title: c.title, headline: c.headline });

/** A frozen feature as the page shows it: its words, and what it needs to be used today. */
function shown(f: SnapshotFeature, source: ViewSource): ChangeItem {
  const { prs, ...rest } = f;
  return { ...rest, availability: currentRequirement(f.id, f.availability, source.inventory ?? null, f.origin), prs: [...prs] };
}

/** A snapshot's chapters, resolved: the words come from the snapshot alone. */
function chaptersOf(s: ReleaseSnapshot, source: ViewSource): ResolvedChapter[] {
  return s.release.chapters.map((c) => ({
    ...c,
    features: c.features.map((ref) => {
      const { prs: _prs, ...f } = shown(s.features[ref.feature], source);
      return { ...f, role: ref.role };
    }),
  }));
}

/** The page an address shows, or null for a 404. */
export function discoverView(route: DiscoverRoute, source: ViewSource): DiscoverView | null {
  const { releases } = source;
  if (route.kind === "history") {
    const listed = releases.filter((r) => r.release.status === "published" || r.release.status === "archived").sort(newestFirst);
    // A preview lists the drafts as well, after anything published, each marked by its status.
    const drafts = releases.filter((r) => !listed.includes(r)).sort(newestFirst);
    return {
      kind: "history",
      releases: [...drafts, ...listed].map(({ release: r }) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        status: r.status,
        firstPr: r.source.firstPr,
        lastPr: r.source.lastPr,
        chapters: r.chapters.length,
        features: r.chapters.reduce((n, c) => n + c.features.length, 0),
        publishedAt: r.publishedAt ?? null,
      })),
    };
  }
  const snap = route.kind === "latest" ? latestOf(releases) : releases.find((r) => r.release.id === route.release || r.release.slug === route.release);
  if (!snap) return null;
  const raw = snap.release;
  const base: Base = { release: releaseSummary(raw), chapters: raw.chapters.map(chapterSummary) };
  switch (route.kind) {
    case "latest":
    case "release": {
      const gallery = (raw.gallery ?? []).flatMap((x) => {
        const f = snap.features[x.feature];
        return f ? [{ ...x, featureName: f.name, availability: currentRequirement(f.id, f.availability, source.inventory ?? null, f.origin) }] : [];
      });
      return { kind: "overview", gallery, ...base };
    }
    case "chapter": {
      const chapters = chaptersOf(snap, source);
      const index = chapters.findIndex((c) => c.id === route.chapter);
      if (index < 0) return null;
      const c = chapters[index];
      const evidence = raw.chapters[index].evidence === false ? [] : chapterEvidence(c);
      return { kind: "chapter", chapter: { ...c, index, evidence, demos: chapterDemos(c, raw) }, ...base };
    }
    case "all-changes": {
      return {
        kind: "all-changes",
        changes: {
          groups: raw.chapters.map((c) => ({ chapter: chapterSummary(c), items: c.features.map((ref) => shown(snap.features[ref.feature], source)) })),
          more: snap.more.map((id) => shown(snap.features[id], source)),
          notes: snap.notes.map((n) => ({ id: n.id, title: n.title, detail: n.detail, prs: [...n.prs] })),
        },
        ...base,
      };
    }
    case "complete":
      return { kind: "complete", completion: { ...(raw.completion ?? DEFAULT_COMPLETION) }, ...base };
  }
}

/** History, from the releases' briefs alone (where Discover is live, the published releases' list). */
export function historyFromBriefs(briefs: readonly ReleaseBrief[]): Extract<DiscoverView, { kind: "history" }> {
  return {
    kind: "history",
    releases: [...briefs]
      .sort((a, b) => b.lastPr - a.lastPr)
      .map((b) => ({ id: b.id, title: b.title, subtitle: b.subtitle, status: b.status, firstPr: b.firstPr, lastPr: b.lastPr, chapters: b.chapterIds.length, features: b.features, publishedAt: b.publishedAt })),
  };
}

/** Published or archived releases, newest first, from the catalog (Phase 01's history; always empty in code). */
export { releaseHistory };
