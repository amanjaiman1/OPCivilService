import { fingerprint } from "./fingerprint";
import { FEATURE_INVENTORY } from "./inventory";
import { RELEASE_NOTES } from "./release-notes";
import { THE_NEXT_CHAPTER } from "./releases/the-next-chapter";
import type { AvailabilityRequirement, DiscoverRelease, FeatureEntry, ReleaseNote } from "./schema";
import { AUDIT_ONLY_CATEGORIES, validateRelease, type Issue, type PublishedFingerprints, type ValidationContext } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the release catalog
   Every release, in code: reviewed in a pull request, versioned with
   the app, and validated in tests and by `npm run discover:validate`.
   The catalog decides what each release says; whether a release is on
   for students is a separate, small publication record that Release
   Studio will own (studio.ts, Phase 03). Until then nothing is
   published, so `latestRelease()` returns null and Discover has
   nothing to show anyone.

   PUBLISHED_FINGERPRINTS records, for each published revision, the
   fingerprint of the release as students read it. Publishing a
   revision adds its line here in the same pull request; a published
   revision's words can then never change without a new revision.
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
}

export interface ResolvedChapter extends Omit<DiscoverRelease["chapters"][number], "features"> {
  features: (ResolvedFeature & { role: "lead" | "supporting" })[];
}

export interface ResolvedRelease extends Omit<DiscoverRelease, "chapters" | "releaseNotes"> {
  chapters: ResolvedChapter[];
  /** All changes: every chapter feature, the notes-only features, then the student-visible release notes. */
  allChanges: { features: ResolvedFeature[]; notes: Pick<ReleaseNote, "id" | "title" | "detail" | "category">[] };
}

const studentFields = (f: FeatureEntry): ResolvedFeature => ({
  id: f.id,
  name: f.name,
  summary: f.summary,
  detail: f.detail,
  problem: f.problem,
  benefit: f.benefit,
  limitations: [...f.limitations],
  availability: f.availability,
  ...(f.destination ? { destination: f.destination } : {}),
  ...(f.demonstration ? { demonstration: f.demonstration } : {}),
  ...(f.walkthrough ? { walkthrough: f.walkthrough } : {}),
  visual: f.visual,
  publicSafe: f.publicSafe,
});

/** Whether a notes-only entry belongs in a release's All changes: student-facing, offered to someone, from the release's pull requests. */
export function listedInAllChanges(f: FeatureEntry, release: Pick<DiscoverRelease, "source">): boolean {
  return (
    f.notesOnly &&
    !AUDIT_ONLY_CATEGORIES.includes(f.category) &&
    f.availability.kind !== "unreleased" &&
    f.availability.kind !== "archived" &&
    f.availability.kind !== "permission" &&
    f.sourcePrs.some((n) => release.source.includedPrs.includes(n))
  );
}

/** The release as students read it. Throws on an unknown reference: validate first. */
export function resolveRelease(release: DiscoverRelease, ctx: Pick<ValidationContext, "inventory" | "notes"> = DEFAULT_CONTEXT): ResolvedRelease {
  const byId = new Map(ctx.inventory.map((f) => [f.id, f]));
  const notes = new Map(ctx.notes.map((n) => [n.id, n]));
  const get = (id: string) => {
    const f = byId.get(id);
    if (!f) throw new Error(`Unknown feature "${id}".`);
    return f;
  };
  const chapters = release.chapters.map((c) => ({ ...c, features: c.features.map((ref) => ({ ...studentFields(get(ref.feature)), role: ref.role })) }));
  const placed = chapters.flatMap((c) => c.features.map(({ role: _role, ...f }) => f));
  const extra = ctx.inventory.filter((f) => listedInAllChanges(f, release)).map(studentFields);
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
