import {
  categoryKind,
  type ChapterFeature,
  type DiscoverAction,
  type DiscoverChapter,
  type DiscoverRelease,
  type FeatureCopyField,
  type GalleryExhibit,
  type ReleaseAvailability,
  type ReleaseCategory,
  type ReleaseCompletion,
} from "./schema";
import type { IssueCode } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Release Studio's rules (what anyone may see)
   Release Studio lives in the Admin Center (/admin/releases). A release
   is prepared in six stages, follows one lifecycle, and is published
   only by an explicit, confirmed request:

     Prepare → Design → Review → Publish → Understand

     draft ─submit→ review ─publish→ published ─archive→ archived
       ↑______return_____|              │
                                        └─ edit → its next revision:
                                           draft → review → publish

   Phase 01 planned a single publication record over content kept in
   code. Phase 03 needs editing in the Studio, versioned drafts,
   conflicts and rollback, so drafts and published revisions are kept in
   two small tables (supabase/migrations/20261228120000_*). The code
   catalog still seeds releases and the inventory still holds the facts;
   docs/discover/RELEASE_STUDIO_IMPLEMENTATION.md explains the change.

   This file is light and pure, so the Studio's pages can use it in the
   browser: permissions, stages, words, and the editing operations. The
   checks that need the catalog and the validator run on the server
   (studio-check.ts).
   ════════════════════════════════════════════════════════════════ */

export const RELEASE_PERMISSIONS = Object.freeze({
  /** See Release Studio, create and edit drafts, preview, submit for review, link the announcement campaign. */
  manage: "releases.manage",
  /** Publish a revision, roll back, archive. */
  publish: "releases.publish",
  /** The aggregate figures of how releases are explored. */
  analytics: "releases.analytics.read",
} as const);

/** Who holds what (the same matrix as lib/platform/roles.ts and SQL's platform_role_permissions). */
export const ROLE_GRANTS = Object.freeze({
  super_admin: ["releases.manage", "releases.publish", "releases.analytics.read"],
  admin: ["releases.manage", "releases.analytics.read"],
  moderator: [],
} as const);

type HasPermissions = { permissions: readonly string[] } | null | undefined;

export const canManageReleases = (actor: HasPermissions): boolean => Boolean(actor?.permissions.includes(RELEASE_PERMISSIONS.manage));
export const canPublishReleases = (actor: HasPermissions): boolean => Boolean(actor?.permissions.includes(RELEASE_PERMISSIONS.publish));
export const canReadReleaseInsights = (actor: HasPermissions): boolean => Boolean(actor?.permissions.includes(RELEASE_PERMISSIONS.analytics));

/** Names for the audit log (platform_admin_audit_log.action is `^[a-z_]+\.[a-z_]+$`). */
export const STUDIO_AUDIT_ACTIONS = [
  "discover.created",
  "discover.saved",
  "discover.submitted",
  "discover.returned",
  "discover.published",
  "discover.rolled_back",
  "discover.archived",
  "discover.popup_linked",
  "discover.deleted",
] as const;
export type StudioAuditAction = (typeof STUDIO_AUDIT_ACTIONS)[number];

export const STUDIO_AUDIT_LABEL: Readonly<Record<StudioAuditAction, string>> = Object.freeze({
  "discover.created": "Release created",
  "discover.saved": "Release draft saved",
  "discover.submitted": "Release submitted for review",
  "discover.returned": "Release returned to draft",
  "discover.published": "Release published",
  "discover.rolled_back": "Release rolled back",
  "discover.archived": "Release archived",
  "discover.popup_linked": "Release announcement created",
  "discover.deleted": "Release draft deleted",
});

/* ── the journey and the six stages ──────────────────────────── */

export const JOURNEY = ["Prepare", "Design", "Review", "Publish", "Understand"] as const;

export type StageId = "identity" | "inventory" | "experience" | "availability" | "preview" | "publication";

export interface StageMeta {
  id: StageId;
  number: string;
  title: string;
  /** One line under the title. */
  purpose: string;
  journey: (typeof JOURNEY)[number];
}

export const STUDIO_STAGES: readonly StageMeta[] = [
  { id: "identity", number: "01", title: "Identity", purpose: "What the release is called, what it covers and what came before it.", journey: "Prepare" },
  { id: "inventory", number: "02", title: "Inventory", purpose: "Which improvements it tells, in whose words, and what stays out.", journey: "Prepare" },
  { id: "experience", number: "03", title: "Experience", purpose: "How each chapter reads and looks, from approved presets only.", journey: "Design" },
  { id: "availability", number: "04", title: "Availability", purpose: "Who it is for, and what each feature really needs.", journey: "Design" },
  { id: "preview", number: "05", title: "Preview", purpose: "The real Discover pages, on any screen and theme.", journey: "Review" },
  { id: "publication", number: "06", title: "Publication", purpose: "A last look, then publishing on purpose.", journey: "Publish" },
];

/** The stage an issue belongs to, by where it is in the release. */
export function stageOfIssue(path: string, code?: IssueCode): StageId {
  if (code === "fingerprint" || /^(published|catalog)\b/.test(path)) return "publication";
  if (/^release\.(availability|announcement)\b/.test(path) || code === "availability") return "availability";
  if (/^release\.(copy|excluded|superseded|releaseNotes)\b/.test(path) || /^releaseNotes\./.test(path) || /^release\.chapters\[\d+\]\.features\b/.test(path)) return "inventory";
  if (/^release\.(chapters|gallery|completion)\b/.test(path)) return "experience";
  return "identity";
}

/* ── lifecycle and publication ───────────────────────────────── */

/** Where a release is, as students and the Studio see it. */
export type ReleaseLifecycle = "draft" | "review" | "published" | "archived";
/** Where the working copy is: being written, or waiting for review. */
export type WorkingState = "draft" | "review";

export const LIFECYCLE_LABEL: Readonly<Record<ReleaseLifecycle, string>> = Object.freeze({
  draft: "Draft",
  review: "In review",
  published: "Published",
  archived: "Archived",
});

/**
 * How a revision is published:
 *   release     the first publication. Announced, if the release is.
 *   correction  the same chapters and features in better words. Never
 *               announced again: a student who finished it stays finished.
 *   experience  a changed experience (chapters, features, layout). May be
 *               announced again: students who finished see "Updated".
 *   rollback    an earlier revision's content, published again. Never
 *               announced again.
 * A new release is a separate release in the Studio, never a revision.
 */
export type PublicationKind = "release" | "correction" | "experience" | "rollback";

export const PUBLICATION_KIND_LABEL: Readonly<Record<PublicationKind, string>> = Object.freeze({
  release: "New release",
  correction: "Content correction",
  experience: "New experience revision",
  rollback: "Rollback",
});

export const PUBLICATION_KIND_HELP: Readonly<Record<PublicationKind, string>> = Object.freeze({
  release: "The first publication. Students who haven't seen it get it as new.",
  correction: "Better words for the same chapters and features. Nobody is told again, and nobody's progress changes.",
  experience: "A changed experience. Students who finished it see it as updated, and an announcement may be sent again.",
  rollback: "An earlier revision's content, published again as the newest revision. Nobody is told again.",
});

/** Whether a kind raises the announcement revision (a fresh "new" for students who finished or dismissed it). */
export const announces = (kind: PublicationKind): boolean => kind === "release" || kind === "experience";

/* ── aggregate figures ───────────────────────────────────────── */

/** Counts below this are shown as "fewer than 5", so no figure can single anyone out. */
export const AGGREGATE_MIN_COUNT = 5;

export interface AggregateProgress {
  releaseId: string;
  revision: number;
  started: number;
  completed: number;
  dismissed: number;
  asOf: string;
}

/** A count as the Studio shows it. */
export function presentCount(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isSafeInteger(n) || n < 0) return "unknown";
  return n < AGGREGATE_MIN_COUNT ? `fewer than ${AGGREGATE_MIN_COUNT}` : n.toLocaleString("en-IN");
}

export function presentAggregate(a: AggregateProgress): Record<"started" | "completed" | "dismissed", string> {
  return { started: presentCount(a.started), completed: presentCount(a.completed), dismissed: presentCount(a.dismissed) };
}

/* ── editing (pure: each returns a new release) ──────────────── */

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Removes empty optional containers, so an untouched release stays byte-for-byte what it was. */
function settle(r: DiscoverRelease): DiscoverRelease {
  if (r.copy) {
    for (const [id, words] of Object.entries(r.copy)) if (!Object.keys(words).length) delete r.copy[id];
    if (!Object.keys(r.copy).length) delete r.copy;
  }
  if (r.excluded && !r.excluded.length) delete r.excluded;
  if (r.superseded && !Object.keys(r.superseded).length) delete r.superseded;
  if (r.gallery && !r.gallery.length) delete r.gallery;
  return r;
}

export type IdentityPatch = Partial<Pick<DiscoverRelease, "name" | "title" | "subtitle" | "summary" | "category">> & { previousReleaseId?: string | null };

export function editIdentity(r: DiscoverRelease, patch: IdentityPatch): DiscoverRelease {
  const next = clone(r);
  for (const k of ["title", "subtitle", "summary"] as const) if (patch[k] !== undefined) next[k] = patch[k] as string;
  if (patch.name !== undefined) {
    if (tidy(patch.name)) next.name = patch.name;
    else delete next.name;
  }
  if (patch.category !== undefined) {
    next.category = patch.category as ReleaseCategory;
    next.kind = categoryKind(next.category);
    // A minor release is never announced by itself.
    if (next.kind === "minor") next.announcement = { ...next.announcement, enabled: false };
  }
  if (patch.previousReleaseId !== undefined) {
    if (patch.previousReleaseId) next.previousReleaseId = patch.previousReleaseId;
    else delete next.previousReleaseId;
  }
  return settle(next);
}

/** Sets (or, with null or the inventory's own words, clears) the release's words for one field of one feature. */
export function editCopy(r: DiscoverRelease, feature: string, field: FeatureCopyField, value: string | null, inventoryWords?: string): DiscoverRelease {
  const next = clone(r);
  const copy = { ...(next.copy ?? {}) };
  const words = { ...(copy[feature] ?? {}) };
  if (value === null || value === inventoryWords) delete words[field];
  else words[field] = value;
  copy[feature] = words;
  next.copy = copy;
  return settle(next);
}

export function setExcluded(r: DiscoverRelease, feature: string, excluded: boolean): DiscoverRelease {
  const next = clone(r);
  const list = new Set(next.excluded ?? []);
  if (excluded) list.add(feature);
  else list.delete(feature);
  next.excluded = [...list].sort();
  if (excluded && next.copy) delete next.copy[feature];
  return settle(next);
}

export function setSuperseded(r: DiscoverRelease, feature: string, by: string | null): DiscoverRelease {
  const next = clone(r);
  const map = { ...(next.superseded ?? {}) };
  if (by) map[feature] = by;
  else delete map[feature];
  next.superseded = map;
  if (by && next.copy) delete next.copy[feature];
  return settle(next);
}

/** Moves a feature into a chapter (at the end, as `role`), or out of every chapter with `to` null. */
export function placeFeature(r: DiscoverRelease, feature: string, to: string | null, role: ChapterFeature["role"] = "supporting"): DiscoverRelease {
  const next = clone(r);
  for (const c of next.chapters) c.features = c.features.filter((f) => f.feature !== feature);
  if (to) {
    const chapter = next.chapters.find((c) => c.id === to);
    if (chapter) chapter.features.push({ feature, role });
  }
  // An exhibit follows its feature, or goes with it.
  if (next.gallery) next.gallery = next.gallery.flatMap((x) => (x.feature !== feature ? [x] : to ? [{ ...x, chapter: to }] : []));
  if (to && next.excluded) next.excluded = next.excluded.filter((x) => x !== feature);
  if (to && next.superseded) delete next.superseded[feature];
  return settle(next);
}

export function setRole(r: DiscoverRelease, feature: string, role: ChapterFeature["role"]): DiscoverRelease {
  const next = clone(r);
  for (const c of next.chapters) for (const f of c.features) if (f.feature === feature) f.role = role;
  return next;
}

/** Moves an item of a list by `delta` places, clamped. */
function move<T>(list: T[], index: number, delta: number): T[] {
  const to = Math.max(0, Math.min(list.length - 1, index + delta));
  if (index < 0 || to === index) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(to, 0, item);
  return copy;
}

export function moveChapter(r: DiscoverRelease, chapter: string, delta: number): DiscoverRelease {
  const next = clone(r);
  next.chapters = move(next.chapters, next.chapters.findIndex((c) => c.id === chapter), delta);
  return next;
}

export function moveFeatureWithin(r: DiscoverRelease, chapter: string, feature: string, delta: number): DiscoverRelease {
  const next = clone(r);
  const c = next.chapters.find((x) => x.id === chapter);
  if (c) c.features = move(c.features, c.features.findIndex((f) => f.feature === feature), delta);
  return next;
}

export type ChapterPatch = Partial<Pick<DiscoverChapter, "eyebrow" | "title" | "headline" | "introduced" | "matters" | "presentation" | "evidence">>;

export function editChapter(r: DiscoverRelease, chapter: string, patch: ChapterPatch): DiscoverRelease {
  const next = clone(r);
  const c = next.chapters.find((x) => x.id === chapter);
  if (!c) return next;
  for (const k of ["title", "headline", "introduced", "matters"] as const) if (patch[k] !== undefined) c[k] = patch[k] as string;
  if (patch.eyebrow !== undefined) {
    if (patch.eyebrow && tidy(patch.eyebrow)) c.eyebrow = patch.eyebrow;
    else delete c.eyebrow;
  }
  if (patch.presentation) c.presentation = { ...c.presentation, ...patch.presentation };
  if (patch.evidence !== undefined) {
    if (patch.evidence === false) c.evidence = false;
    else delete c.evidence;
  }
  return next;
}

export function setDemonstration(r: DiscoverRelease, chapter: string, id: string | null): DiscoverRelease {
  const next = clone(r);
  const c = next.chapters.find((x) => x.id === chapter);
  if (!c) return next;
  if (id) c.demonstration = { id, fallback: "explain" };
  else delete c.demonstration;
  return next;
}

export function setActions(r: DiscoverRelease, chapter: string, actions: DiscoverAction[]): DiscoverRelease {
  const next = clone(r);
  const c = next.chapters.find((x) => x.id === chapter);
  if (c) c.actions = actions.slice(0, 4);
  return next;
}

export function setNote(r: DiscoverRelease, note: string, included: boolean, order: readonly string[] = []): DiscoverRelease {
  const next = clone(r);
  const set = new Set(next.releaseNotes);
  if (included) set.add(note);
  else set.delete(note);
  // Keep the inventory's order where one is given, so the list reads the same however it was built.
  next.releaseNotes = order.length ? order.filter((id) => set.has(id)).concat([...set].filter((id) => !order.includes(id))) : [...set];
  return next;
}

export function editExhibit(r: DiscoverRelease, exhibit: string, patch: Partial<Omit<GalleryExhibit, "id" | "feature" | "chapter">>): DiscoverRelease {
  const next = clone(r);
  const x = next.gallery?.find((e) => e.id === exhibit);
  if (x) Object.assign(x, patch);
  return next;
}

export function moveExhibit(r: DiscoverRelease, exhibit: string, delta: number): DiscoverRelease {
  const next = clone(r);
  if (next.gallery) next.gallery = move(next.gallery, next.gallery.findIndex((e) => e.id === exhibit), delta);
  return next;
}

export function removeExhibit(r: DiscoverRelease, exhibit: string): DiscoverRelease {
  const next = clone(r);
  if (next.gallery) next.gallery = next.gallery.filter((e) => e.id !== exhibit);
  return settle(next);
}

export function setCompletion(r: DiscoverRelease, completion: ReleaseCompletion | null): DiscoverRelease {
  const next = clone(r);
  if (completion) next.completion = completion;
  else delete next.completion;
  return next;
}

export function setAudience(r: DiscoverRelease, patch: Partial<ReleaseAvailability>): DiscoverRelease {
  const next = clone(r);
  next.availability = { ...next.availability, ...patch };
  return next;
}

export function setAnnounced(r: DiscoverRelease, enabled: boolean): DiscoverRelease {
  const next = clone(r);
  next.announcement = { ...next.announcement, enabled: enabled && next.kind === "major" };
  return next;
}

/** Every feature a chapter holds, in reading order. */
export const placedFeatures = (r: Pick<DiscoverRelease, "chapters">): string[] => r.chapters.flatMap((c) => c.features.map((f) => f.feature));
