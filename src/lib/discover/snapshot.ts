import { DEFAULT_CONTEXT, resolveRelease, type ResolvedFeature } from "./catalog";
import { contextWith } from "./definitions";
import { DESTINATIONS, isDestinationId } from "./destinations";
import { demonstration } from "./demonstrations";
import { canonicalJson, fingerprint } from "./fingerprint";
import {
  CHANGE_CATEGORIES,
  CHAPTER_ARTS,
  CHAPTER_LAYOUTS,
  DISCOVER_SURFACES,
  EXHIBIT_ARTS,
  EXHIBIT_SIZES,
  MOTION_PROFILES,
  PACKAGE_AVAILABILITY_KINDS,
  RELEASE_CATEGORIES,
  isDiscoverId,
  type AvailabilityRequirement,
  type ChangeCategory,
  type DiscoverAction,
  type DiscoverChapter,
  type DiscoverRelease,
  type DiscoverSurface,
  type FeatureEntry,
  type GalleryExhibit,
} from "./schema";
import { availabilityIssues, MAX_STEPS, STEP_MAX, TEXT_LIMITS, WALKTHROUGH_IDS, type ValidationContext } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — a revision, frozen
   When Release Studio publishes a revision it stores this: the
   manifest as published, and every word students read, resolved from
   the inventory (and the release's own words) at that moment. Later
   changes to the code can't change what a published revision says;
   only a new revision can. The same shape is what the owner's preview
   draws, built from a draft on the spot, so what was previewed is
   exactly what gets published (contentFingerprint).

   What a snapshot doesn't freeze is whether a feature can still be
   used: the page asks the inventory of the running version
   (view.ts), and a feature that has since been retired reads as
   retired instead of being offered.

   readSnapshot is the trust boundary on the way back from the
   database: anything malformed is no release at all (fail closed),
   so a partial restore or a bad row shows students nothing rather
   than something broken.
   ════════════════════════════════════════════════════════════════ */

export const SNAPSHOT_FORMAT = 1 as const;

export interface SnapshotFeature extends ResolvedFeature {
  /** The pull requests that introduced or changed it, for "Technical details". */
  prs: number[];
}

export interface SnapshotNote {
  id: string;
  title: string;
  detail: string;
  category: ChangeCategory;
  prs: number[];
}

export interface ReleaseSnapshot {
  format: typeof SNAPSHOT_FORMAT;
  /** The manifest as published (status "published", its revision, publishedAt), or as drafted for a preview. */
  release: DiscoverRelease;
  /** Every feature the release shows, chapters' and All changes', in the release's words. */
  features: Record<string, SnapshotFeature>;
  /** All changes beyond the chapters, in order. */
  more: string[];
  /** The smaller fixes students read about. */
  notes: SnapshotNote[];
}

/** What students read, from a valid release. Throws on an unknown reference: validate first. */
export function snapshotRelease(release: DiscoverRelease, base: Pick<ValidationContext, "inventory" | "notes"> = DEFAULT_CONTEXT): ReleaseSnapshot {
  const resolved = resolveRelease(release, base);
  const ctx = contextWith(release, base);
  const inventory = new Map(ctx.inventory.map((f) => [f.id, f]));
  const noteSources = new Map(ctx.notes.map((n) => [n.id, n]));
  const prs = (id: string) => inventory.get(id)?.sourcePrs.slice() ?? [];
  const features: Record<string, SnapshotFeature> = {};
  for (const c of resolved.chapters) for (const { role: _role, ...f } of c.features) features[f.id] = { ...f, prs: prs(f.id) };
  const more: string[] = [];
  for (const f of resolved.allChanges.features) {
    if (features[f.id]) continue;
    features[f.id] = { ...f, prs: prs(f.id) };
    more.push(f.id);
  }
  const notes = resolved.allChanges.notes.map((n) => ({ ...n, prs: noteSources.get(n.id)?.sourcePrs.slice() ?? [] }));
  return { format: SNAPSHOT_FORMAT, release, features, more, notes };
}

/** Fields set by publishing, not by writing: the same content keeps one fingerprint from preview to publication. */
const PUBLICATION_FIELDS = ["status", "revision", "publishedAt", "announcement"] as const;

/** The fingerprint of what students read: 16 hex digits, the same for the preview and the revision published from it. */
export function contentFingerprint(snapshot: ReleaseSnapshot): string {
  const release: Record<string, unknown> = { ...snapshot.release };
  for (const k of PUBLICATION_FIELDS) delete release[k];
  return fingerprint({ release, features: snapshot.features, more: snapshot.more, notes: snapshot.notes });
}

/** How big a snapshot is when stored, in bytes. */
export const snapshotBytes = (s: ReleaseSnapshot): number => new TextEncoder().encode(canonicalJson(s)).length;

/** At most this big when stored. The Next Chapter is about a quarter of it. */
export const MAX_SNAPSHOT_BYTES = 400_000;

/* ── the availability students see now ───────────────────────── */

/**
 * What a frozen feature needs today: the running inventory's requirement
 * while the feature still exists and is offered, and "retired" once it
 * was removed, archived or dropped from the inventory. A snapshot never
 * offers more than the code does now.
 */
export function currentRequirement(
  id: string,
  frozen: AvailabilityRequirement,
  inventory: ReadonlyMap<string, Pick<FeatureEntry, "status" | "availability">> | null,
  origin?: "package",
): AvailabilityRequirement {
  if (!inventory) return frozen;
  const now = inventory.get(id);
  // An improvement the release described itself (Discover ONE) isn't in the code: what it froze
  // stands, within what a package may declare at all. The resolver still asks the running app
  // (build switches, runtime controls, the account) whether it can be used.
  if (!now && origin === "package") return (PACKAGE_AVAILABILITY_KINDS as readonly string[]).includes(frozen.kind) ? frozen : { kind: "archived" };
  if (!now || now.status === "removed" || now.status === "superseded") return { kind: "archived" };
  return now.availability;
}

/* ── reading one back from the database ──────────────────────── */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
const isIso = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
/** Markup, links and control characters never belong in a student's words; the length is the schema's own. */
const UNSAFE = /[<>`]|\]\(|\bjavascript:|\bdata:|https?:\/\/|www\.|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/i;
const plain = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max && !UNSAFE.test(v);
const optionalPlain = (v: unknown, max: number) => v === undefined || plain(v, max);
const prList = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 200 && v.every((n) => isInt(n, 1));

function readAction(raw: unknown): DiscoverAction | null {
  if (!isObj(raw) || !plain(raw.label, TEXT_LIMITS.label)) return null;
  switch (raw.kind) {
    case "open":
      return isDestinationId(raw.destination) && DESTINATIONS[raw.destination] ? { kind: "open", label: raw.label, destination: raw.destination } : null;
    case "surface":
      return DISCOVER_SURFACES.includes(raw.surface as never) ? { kind: "surface", label: raw.label, surface: raw.surface as DiscoverSurface } : null;
    case "walkthrough":
      return (WALKTHROUGH_IDS as readonly string[]).includes(String(raw.walkthrough)) ? { kind: "walkthrough", label: raw.label, walkthrough: raw.walkthrough as (typeof WALKTHROUGH_IDS)[number] } : null;
    case "demonstration":
      return typeof raw.demonstration === "string" && demonstration(raw.demonstration) ? { kind: "demonstration", label: raw.label, demonstration: raw.demonstration } : null;
    case "release-notes":
      return { kind: "release-notes", label: raw.label };
    default:
      return null;
  }
}

function readFeature(id: string, raw: unknown): SnapshotFeature | null {
  if (!isDiscoverId(id) || !isObj(raw) || raw.id !== id) return null;
  if (!plain(raw.name, TEXT_LIMITS.featureName) || !plain(raw.summary, TEXT_LIMITS.featureSentence) || !plain(raw.problem, TEXT_LIMITS.featureSentence) || !plain(raw.benefit, TEXT_LIMITS.featureSentence) || !plain(raw.detail, TEXT_LIMITS.featureDetail)) return null;
  if (!Array.isArray(raw.limitations) || raw.limitations.length > 12 || !raw.limitations.every((l) => plain(l, TEXT_LIMITS.featureSentence))) return null;
  if (typeof raw.publicSafe !== "boolean" || !["spotlight", "before-after", "gallery", "card", "list"].includes(String(raw.visual)) || !prList(raw.prs)) return null;
  // An availability this version can't read is a retired feature, never an open one.
  const availability: AvailabilityRequirement = availabilityIssues(raw.availability, "a").length ? { kind: "archived" } : (raw.availability as AvailabilityRequirement);
  const out: SnapshotFeature = {
    id,
    name: raw.name,
    summary: raw.summary,
    detail: raw.detail,
    problem: raw.problem,
    benefit: raw.benefit,
    limitations: [...(raw.limitations as string[])],
    availability,
    visual: raw.visual as SnapshotFeature["visual"],
    publicSafe: raw.publicSafe,
    prs: [...raw.prs],
  };
  if (isDestinationId(raw.destination)) out.destination = raw.destination;
  if (typeof raw.demonstration === "string" && demonstration(raw.demonstration)) out.demonstration = raw.demonstration;
  if ((WALKTHROUGH_IDS as readonly string[]).includes(String(raw.walkthrough))) out.walkthrough = raw.walkthrough as string;
  if (raw.steps !== undefined) {
    if (!Array.isArray(raw.steps) || raw.steps.length === 0 || raw.steps.length > MAX_STEPS || !raw.steps.every((t) => plain(t, STEP_MAX))) return null;
    out.steps = [...(raw.steps as string[])];
  }
  if (raw.origin !== undefined) {
    if (raw.origin !== "package") return null;
    out.origin = "package";
    // What a package may declare at all; anything else reads as retired.
    if (!(PACKAGE_AVAILABILITY_KINDS as readonly string[]).includes(out.availability.kind)) out.availability = { kind: "archived" };
  }
  return out;
}

function readChapter(raw: unknown, features: Record<string, SnapshotFeature>): DiscoverChapter | null {
  if (!isObj(raw) || !isDiscoverId(raw.id)) return null;
  if (!optionalPlain(raw.eyebrow, TEXT_LIMITS.eyebrow) || !plain(raw.title, TEXT_LIMITS.chapterTitle) || !plain(raw.headline, TEXT_LIMITS.headline) || !plain(raw.introduced, TEXT_LIMITS.paragraph) || !plain(raw.matters, TEXT_LIMITS.paragraph)) return null;
  const p = raw.presentation;
  if (!isObj(p) || !CHAPTER_LAYOUTS.includes(p.layout as never) || !CHAPTER_ARTS.includes(p.art as never) || !MOTION_PROFILES.includes(p.motion as never)) return null;
  if (!Array.isArray(raw.features) || raw.features.length === 0 || raw.features.length > 24) return null;
  const refs: DiscoverChapter["features"] = [];
  for (const ref of raw.features) {
    if (!isObj(ref) || typeof ref.feature !== "string" || !features[ref.feature] || (ref.role !== "lead" && ref.role !== "supporting")) return null;
    refs.push({ feature: ref.feature, role: ref.role });
  }
  const actions = Array.isArray(raw.actions) ? raw.actions.slice(0, 4).map(readAction).filter((a): a is DiscoverAction => a !== null) : [];
  const chapter: DiscoverChapter = {
    id: raw.id,
    title: raw.title,
    headline: raw.headline,
    introduced: raw.introduced,
    matters: raw.matters,
    features: refs,
    presentation: { layout: p.layout as DiscoverChapter["presentation"]["layout"], art: p.art as DiscoverChapter["presentation"]["art"], motion: p.motion as DiscoverChapter["presentation"]["motion"] },
    actions,
  };
  if (typeof raw.eyebrow === "string") chapter.eyebrow = raw.eyebrow;
  const demo = raw.demonstration;
  if (isObj(demo) && typeof demo.id === "string" && demonstration(demo.id)) chapter.demonstration = { id: demo.id, fallback: "explain" };
  if (raw.evidence === false) chapter.evidence = false;
  return chapter;
}

function readExhibit(raw: unknown, chapters: DiscoverChapter[]): GalleryExhibit | null {
  if (!isObj(raw) || !isDiscoverId(raw.id) || typeof raw.feature !== "string" || typeof raw.chapter !== "string") return null;
  const chapter = chapters.find((c) => c.id === raw.chapter);
  if (!chapter || !chapter.features.some((f) => f.feature === raw.feature)) return null;
  if (!plain(raw.label, TEXT_LIMITS.eyebrow) || !plain(raw.headline, TEXT_LIMITS.title) || !plain(raw.statement, TEXT_LIMITS.featureSentence)) return null;
  if (!EXHIBIT_ARTS.includes(raw.art as never) || !EXHIBIT_SIZES.includes(raw.size as never)) return null;
  return { id: raw.id, feature: raw.feature, chapter: raw.chapter, label: raw.label, headline: raw.headline, statement: raw.statement, art: raw.art as GalleryExhibit["art"], size: raw.size as GalleryExhibit["size"] };
}

/**
 * A snapshot as stored, read strictly. Null for anything that isn't one:
 * an unknown format, a missing or malformed part, words with markup in
 * them, a chapter naming a feature the snapshot doesn't carry. Parts that
 * name something this version no longer has (a destination, a sample) are
 * left out rather than shown broken.
 */
export function readSnapshot(raw: unknown, expect: { status?: "published" | "draft" } = {}): ReleaseSnapshot | null {
  if (!isObj(raw) || raw.format !== SNAPSHOT_FORMAT || !isObj(raw.release) || !isObj(raw.features) || !Array.isArray(raw.more) || !Array.isArray(raw.notes)) return null;
  const r = raw.release;
  if (!isDiscoverId(r.id) || !isDiscoverId(r.slug) || !isInt(r.revision, 1) || r.schemaVersion !== 1) return null;
  if (r.kind !== "major" && r.kind !== "minor") return null;
  if (!plain(r.title, TEXT_LIMITS.title) || !plain(r.subtitle, TEXT_LIMITS.subtitle) || !plain(r.summary, TEXT_LIMITS.summary) || !optionalPlain(r.name, TEXT_LIMITS.featureName)) return null;
  if (r.status !== "published" && r.status !== "draft" && r.status !== "review") return null;
  if (expect.status === "published" && (r.status !== "published" || !isIso(r.publishedAt))) return null;
  const s = r.source;
  if (!isObj(s) || !isInt(s.firstPr, 1) || !isInt(s.lastPr, 1) || !prList(s.includedPrs) || !prList(s.excludedPrs) || typeof s.repository !== "string" || typeof s.baseCommit !== "string" || typeof s.targetCommit !== "string" || typeof s.auditedAt !== "string") return null;
  const a = r.availability;
  if (!isObj(a) || typeof a.students !== "boolean" || typeof a.demo !== "boolean" || typeof a.public !== "boolean") return null;
  const an = r.announcement;
  if (!isObj(an) || typeof an.enabled !== "boolean" || !isInt(an.announceRevision, 1)) return null;

  const features: Record<string, SnapshotFeature> = {};
  const entries = Object.entries(raw.features);
  if (entries.length > 400) return null;
  for (const [id, f] of entries) {
    const read = readFeature(id, f);
    if (!read) return null;
    features[id] = read;
  }
  if (!Array.isArray(r.chapters) || r.chapters.length === 0 || r.chapters.length > 12) return null;
  const chapters: DiscoverChapter[] = [];
  for (const c of r.chapters) {
    const read = readChapter(c, features);
    if (!read || chapters.some((x) => x.id === read.id)) return null;
    chapters.push(read);
  }
  const more = raw.more.filter((id): id is string => typeof id === "string" && Boolean(features[id]));
  if (more.length !== raw.more.length) return null;
  const notes: SnapshotNote[] = [];
  for (const n of raw.notes.slice(0, 200)) {
    if (!isObj(n) || !isDiscoverId(n.id) || !plain(n.title, TEXT_LIMITS.featureName) || !plain(n.detail, TEXT_LIMITS.featureDetail) || !CHANGE_CATEGORIES.includes(n.category as never) || !prList(n.prs)) return null;
    notes.push({ id: n.id, title: n.title, detail: n.detail, category: n.category as ChangeCategory, prs: [...n.prs] });
  }

  const release: DiscoverRelease = {
    id: r.id,
    schemaVersion: 1,
    revision: r.revision,
    slug: r.slug,
    kind: r.kind,
    title: r.title,
    subtitle: r.subtitle,
    summary: r.summary,
    status: r.status,
    source: {
      repository: s.repository,
      firstPr: s.firstPr,
      lastPr: s.lastPr,
      baseCommit: s.baseCommit,
      targetCommit: s.targetCommit,
      auditedAt: s.auditedAt,
      includedPrs: [...s.includedPrs],
      excludedPrs: [...s.excludedPrs],
    },
    chapters,
    availability: { students: a.students, demo: a.demo, public: a.public },
    announcement: { enabled: an.enabled, announceRevision: an.announceRevision },
    releaseNotes: notes.map((n) => n.id),
  };
  if (isIso(r.publishedAt)) release.publishedAt = r.publishedAt;
  if (isDiscoverId(r.previousReleaseId) && r.previousReleaseId !== r.id) release.previousReleaseId = r.previousReleaseId;
  if (typeof r.name === "string") release.name = r.name;
  if (RELEASE_CATEGORIES.includes(r.category as never)) release.category = r.category as DiscoverRelease["category"];
  const done = r.completion;
  if (isObj(done) && plain(done.headline, TEXT_LIMITS.headline) && plain(done.message, TEXT_LIMITS.paragraph)) release.completion = { headline: done.headline, message: done.message };
  if (Array.isArray(r.gallery)) {
    const gallery = r.gallery.slice(0, 16).map((x) => readExhibit(x, chapters)).filter((x): x is GalleryExhibit => x !== null);
    if (gallery.length) release.gallery = gallery;
  }
  return { format: SNAPSHOT_FORMAT, release, features, more, notes };
}
