import { contextWith } from "./definitions";
import { fingerprint } from "./fingerprint";
import { FEATURE_INVENTORY } from "./inventory";
import { RELEASE_NOTES } from "./release-notes";
import { THE_NEXT_CHAPTER } from "./releases/the-next-chapter";
import type { AvailabilityRequirement, DiscoverRelease, FeatureCopy, FeatureEntry, ReleaseNote } from "./schema";
import { listedInAllChanges, validateRelease, type Issue, type PublishedFingerprints, type ValidationContext } from "./validate";

export { listedInAllChanges };

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the release catalog
   Every release prepared in code: reviewed in a pull request, versioned
   with the app, and validated in tests and by `npm run discover:validate`.
   These are seeds. Release Studio (Phase 03) imports one into the
   database as a draft, where the owner edits, previews and publishes it;
   each published revision is then a frozen snapshot (snapshot.ts), and
   only those reach students where Discover is live (mode.ts). The
   catalog's own entries are never published from code: every one is a
   draft, so `latestRelease()` returns null, and the owner's preview
   (mode "preview") shows the newest of them, marked as a preview.

   PUBLISHED_FINGERPRINTS stays for a release published from code, which
   Phase 03 doesn't do: Release Studio keeps each revision's fingerprint
   in platform_discover_revisions instead.
   ════════════════════════════════════════════════════════════════ */

export const RELEASE_CATALOG: readonly DiscoverRelease[] = [THE_NEXT_CHAPTER];

/** No release is published yet. */
export const PUBLISHED_FINGERPRINTS: PublishedFingerprints = {};

export const DEFAULT_CONTEXT: ValidationContext = { inventory: FEATURE_INVENTORY, notes: RELEASE_NOTES, published: PUBLISHED_FINGERPRINTS };

/** What a student reads about one feature: the inventory's words, nothing internal. */
export interface ResolvedFeature {
  id: string;
  name: string;
  summary: string;
  detail: string;
  problem: string;
  benefit: string;
  limitations: string[];
  availability: AvailabilityRequirement;
  destination?: string;
  demonstration?: string;
  walkthrough?: string;
  visual: FeatureEntry["visual"];
  publicSafe: boolean;
  /** How it works, when the release has no sample to try (FeatureEntry.steps). */
  steps?: string[];
  /** Described by the release itself (a package, Discover ONE), not by this version's code inventory. */
  origin?: "package";
}

export interface ResolvedChapter extends Omit<DiscoverRelease["chapters"][number], "features"> {
  features: (ResolvedFeature & { role: "lead" | "supporting" })[];
}

export interface ResolvedRelease extends Omit<DiscoverRelease, "chapters" | "releaseNotes"> {
  chapters: ResolvedChapter[];
  /** All changes: every chapter feature, the notes-only features, then the student-visible release notes. */
  allChanges: { features: ResolvedFeature[]; notes: Pick<ReleaseNote, "id" | "title" | "detail" | "category">[] };
}

/** What a student reads about one inventory entry: its words (the release's own where it set them), nothing internal. */
export const studentFields = (f: FeatureEntry, copy?: FeatureCopy): ResolvedFeature => ({
  id: f.id,
  name: copy?.name ?? f.name,
  summary: copy?.summary ?? f.summary,
  detail: copy?.detail ?? f.detail,
  problem: f.problem,
  benefit: copy?.benefit ?? f.benefit,
  limitations: [...f.limitations],
  availability: f.availability,
  ...(f.destination ? { destination: f.destination } : {}),
  ...(f.demonstration ? { demonstration: f.demonstration } : {}),
  ...(f.walkthrough ? { walkthrough: f.walkthrough } : {}),
  visual: f.visual,
  publicSafe: f.publicSafe,
  ...(f.steps?.length ? { steps: [...f.steps] } : {}),
});

/** The release as students read it. Throws on an unknown reference: validate first. */
export function resolveRelease(release: DiscoverRelease, base: Pick<ValidationContext, "inventory" | "notes"> = DEFAULT_CONTEXT): ResolvedRelease {
  // What the release describes itself (Discover ONE) is read with the code's inventory, for this release only.
  const ctx = contextWith(release, base);
  const own = new Set(ctx === base ? [] : ctx.inventory.slice(base.inventory.length).map((f) => f.id));
  const byId = new Map(ctx.inventory.map((f) => [f.id, f]));
  const notes = new Map(ctx.notes.map((n) => [n.id, n]));
  const copy = release.copy ?? {};
  const words = (f: FeatureEntry): ResolvedFeature => {
    const w = studentFields(f, Object.prototype.hasOwnProperty.call(copy, f.id) ? copy[f.id] : undefined);
    return own.has(f.id) ? { ...w, origin: "package" } : w;
  };
  const get = (id: string) => {
    const f = byId.get(id);
    if (!f) throw new Error(`Unknown feature "${id}".`);
    return f;
  };
  const chapters = release.chapters.map((c) => ({ ...c, features: c.features.map((ref) => ({ ...words(get(ref.feature)), role: ref.role })) }));
  const placed = chapters.flatMap((c) => c.features.map(({ role: _role, ...f }) => f));
  const extra = ctx.inventory.filter((f) => listedInAllChanges(f, release)).map(words);
  const { chapters: _c, releaseNotes, ...rest } = release;
  return {
    ...rest,
    chapters,
    allChanges: {
      features: [...placed, ...extra],
      notes: releaseNotes.map((id) => {
        const n = notes.get(id);
        if (!n) throw new Error(`Unknown release note "${id}".`);
        return { id: n.id, title: n.title, detail: n.detail, category: n.category };
      }),
    },
  };
}

/** The fingerprint a revision would be published with. */
export function releaseFingerprint(release: DiscoverRelease, ctx: Pick<ValidationContext, "inventory" | "notes"> = DEFAULT_CONTEXT): string {
  return fingerprint(resolveRelease(release, ctx));
}

export interface CatalogCheck {
  ok: boolean;
  issues: Issue[];
}

/** Every release valid, ids and slugs unique, history in order with no overlapping ranges. */
export function validateCatalog(catalog: readonly unknown[] = RELEASE_CATALOG, ctx: ValidationContext = DEFAULT_CONTEXT): CatalogCheck {
  const issues: Issue[] = [];
  const valid: DiscoverRelease[] = [];
  catalog.forEach((raw, i) => {
    const v = validateRelease(raw, ctx, { resolve: (r) => resolveRelease(r, ctx) });
    if (v.ok) valid.push(v.value);
    else issues.push(...v.issues.map((x) => ({ ...x, path: `catalog[${i}].${x.path}` })));
  });
  const ids = new Set<string>();
  const slugs = new Set<string>();
  for (const r of valid) {
    if (ids.has(r.id)) issues.push({ path: `catalog.${r.id}`, code: "duplicate", message: `Release "${r.id}" twice.` });
    if (slugs.has(r.slug)) issues.push({ path: `catalog.${r.id}.slug`, code: "duplicate", message: `Slug "${r.slug}" twice.` });
    ids.add(r.id);
    slugs.add(r.slug);
  }
  const byId = new Map(valid.map((r) => [r.id, r]));
  for (const r of valid) {
    if (!r.previousReleaseId) continue;
    const prev = byId.get(r.previousReleaseId);
    if (!prev) issues.push({ path: `catalog.${r.id}.previousReleaseId`, code: "reference", message: `No release "${r.previousReleaseId}".` });
    else if (prev.source.lastPr >= r.source.firstPr) issues.push({ path: `catalog.${r.id}.previousReleaseId`, code: "source", message: "The previous release's range must end before this one starts." });
  }
  const ordered = [...valid].sort((a, b) => a.source.firstPr - b.source.firstPr);
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i].source.firstPr <= ordered[i - 1].source.lastPr) issues.push({ path: `catalog.${ordered[i].id}.source`, code: "source", message: `Its range overlaps "${ordered[i - 1].id}".` });
    const a = ordered[i - 1].publishedAt;
    const b = ordered[i].publishedAt;
    if (a && b && b < a) issues.push({ path: `catalog.${ordered[i].id}.publishedAt`, code: "status", message: "Published before an earlier release." });
  }
  const firsts = valid.filter((r) => !r.previousReleaseId);
  if (valid.length > 1 && firsts.length !== 1) issues.push({ path: "catalog", code: "reference", message: "History must have exactly one first release." });
  return { ok: issues.length === 0, issues };
}

/** Published or archived releases, newest first: the history a student can browse. */
export function releaseHistory(catalog: readonly DiscoverRelease[] = RELEASE_CATALOG): DiscoverRelease[] {
  return catalog.filter((r) => r.status === "published" || r.status === "archived").sort((a, b) => b.source.lastPr - a.source.lastPr);
}

/** The newest published release, or null. Archived releases are history only. */
export function latestRelease(catalog: readonly DiscoverRelease[] = RELEASE_CATALOG): DiscoverRelease | null {
  return catalog.filter((r) => r.status === "published").sort((a, b) => b.source.lastPr - a.source.lastPr)[0] ?? null;
}

export function findRelease(idOrSlug: string, catalog: readonly DiscoverRelease[] = RELEASE_CATALOG): DiscoverRelease | undefined {
  return catalog.find((r) => r.id === idOrSlug || r.slug === idOrSlug);
}
