import { DEFAULT_CONTEXT, RELEASE_CATALOG, releaseHistory, resolveRelease, validateCatalog, type ResolvedChapter, type ResolvedFeature } from "./catalog";
import { demonstration } from "./demonstrations";
import { EVIDENCE_PAIRS, type EvidencePair } from "./evidence";
import type { DiscoverRoute } from "./integration";
import type { AvailabilityRequirement, DiscoverRelease, GalleryExhibit, ReleaseStatus } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what one page of the workspace needs
   The route page (app/(product)/(app)/discover) runs this on the server
   at build time and hands the result to the workspace, so the catalog,
   the inventory and the validator never reach a browser: a page gets
   the words it shows and nothing else. Every address resolves here or
   is a 404; nothing is guessed.

   The workspace is a preview until Phase 03 publishes a release, so the
   newest release in the catalog is "the latest" whatever its status,
   and History lists drafts too, marked as not published.
   ════════════════════════════════════════════════════════════════ */

/** A release, as the workspace's top bar, welcome and progress need it. */
export interface ReleaseSummary {
  id: string;
  slug: string;
  revision: number;
  kind: DiscoverRelease["kind"];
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
export interface ChapterView extends ResolvedChapter {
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
  | ({ kind: "complete" } & Base)
  | { kind: "history"; releases: HistoryItem[] };

let checked = false;

/** The catalog must be valid before any page is built from it: a broken manifest fails the build, never a student's page. */
function assertValid(catalog: readonly DiscoverRelease[]) {
  if (checked && catalog === RELEASE_CATALOG) return;
  const check = validateCatalog(catalog);
  if (!check.ok) throw new Error(`The Discover catalog is invalid:\n${check.issues.map((i) => `${i.path}: ${i.message}`).join("\n")}`);
  if (catalog === RELEASE_CATALOG) checked = true;
}

/** The newest release: the newest published one, else (a preview) the newest in the catalog. */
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

function summary(r: DiscoverRelease): ReleaseSummary {
  return {
    id: r.id,
    slug: r.slug,
    revision: r.revision,
    kind: r.kind,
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

const prsOf = (id: string) => DEFAULT_CONTEXT.inventory.find((f) => f.id === id)?.sourcePrs.slice() ?? [];

/** The page an address shows, or null for a 404. */
export function discoverView(route: DiscoverRoute, catalog: readonly DiscoverRelease[] = RELEASE_CATALOG): DiscoverView | null {
  assertValid(catalog);
  if (route.kind === "history") {
    const listed = releaseHistory(catalog);
    // A preview lists the drafts as well, after anything published, each marked by its status.
    const drafts = catalog.filter((r) => !listed.includes(r)).sort((a, b) => b.source.lastPr - a.source.lastPr);
    return {
      kind: "history",
      releases: [...drafts, ...listed].map((r) => ({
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
  const raw = route.kind === "latest" ? previewLatest(catalog) : catalog.find((r) => r.id === route.release);
  if (!raw) return null;
  const resolved = resolveRelease(raw);
  const base: Base = { release: summary(raw), chapters: raw.chapters.map(chapterSummary) };
  switch (route.kind) {
    case "latest":
    case "release": {
      const inventory = new Map(DEFAULT_CONTEXT.inventory.map((f) => [f.id, f]));
      const gallery = (raw.gallery ?? []).map((x) => {
        const f = inventory.get(x.feature)!;
        return { ...x, featureName: f.name, availability: f.availability };
      });
      return { kind: "overview", gallery, ...base };
    }
    case "chapter": {
      const index = resolved.chapters.findIndex((c) => c.id === route.chapter);
      if (index < 0) return null;
      const c = resolved.chapters[index];
      return { kind: "chapter", chapter: { ...c, index, evidence: chapterEvidence(c), demos: chapterDemos(c, raw) }, ...base };
    }
    case "all-changes": {
      const placed = new Set(resolved.chapters.flatMap((c) => c.features.map((f) => f.id)));
      const notes = new Map(DEFAULT_CONTEXT.notes.map((n) => [n.id, n]));
      return {
        kind: "all-changes",
        changes: {
          groups: resolved.chapters.map((c) => ({ chapter: chapterSummary(raw.chapters.find((x) => x.id === c.id)!), items: c.features.map(({ role: _role, ...f }) => ({ ...f, prs: prsOf(f.id) })) })),
          more: resolved.allChanges.features.filter((f) => !placed.has(f.id)).map((f) => ({ ...f, prs: prsOf(f.id) })),
          notes: resolved.allChanges.notes.map((n) => ({ id: n.id, title: n.title, detail: n.detail, prs: notes.get(n.id)?.sourcePrs.slice() ?? [] })),
        },
        ...base,
      };
    }
    case "complete":
      return { kind: "complete", ...base };
  }
}
