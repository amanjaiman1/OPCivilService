import { DESTINATIONS, isDestinationId, isSameSitePath } from "./destinations";
import { RELEASE_CATEGORIES, isDiscoverId, type ReleaseCategory, type ReleaseKind } from "./schema";
import type { ReleaseSnapshot } from "./snapshot";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the release on the public site (/whats-new)
   A marketing page, for anyone: only features marked public-safe, only
   links to public pages, no samples (the public site has no demo
   session), no availability beyond "with a free account", and nothing
   about a viewer, their progress or the team. Chapters with no
   public-safe feature are left out.

   Release Studio stores this with each published revision (its
   public_view), so the public page reads only what was meant for it,
   and a release not marked public has none at all.
   ════════════════════════════════════════════════════════════════ */

export interface PublicFeature {
  id: string;
  name: string;
  summary: string;
  benefit: string;
}

export interface PublicChapter {
  id: string;
  eyebrow: string | null;
  title: string;
  headline: string;
  introduced: string;
  matters: string;
  features: PublicFeature[];
  links: { label: string; href: string }[];
}

export interface PublicReleaseView {
  format: 1;
  id: string;
  slug: string;
  kind: ReleaseKind;
  category: ReleaseCategory | null;
  title: string;
  subtitle: string;
  summary: string;
  revision: number;
  publishedAt: string | null;
  firstPr: number;
  lastPr: number;
  chapters: PublicChapter[];
  /** Smaller public-safe improvements with no chapter of their own. */
  more: PublicFeature[];
  notes: { id: string; title: string; detail: string }[];
}

/** The public page's view of a snapshot, or null when the release isn't for the public site. */
export function publicViewOf(snapshot: ReleaseSnapshot): PublicReleaseView | null {
  const r = snapshot.release;
  if (!r.availability.public) return null;
  const feature = (id: string): PublicFeature | null => {
    const f = snapshot.features[id];
    return f && f.publicSafe ? { id: f.id, name: f.name, summary: f.summary, benefit: f.benefit } : null;
  };
  const chapters = r.chapters
    .map((c): PublicChapter => ({
      id: c.id,
      eyebrow: c.eyebrow ?? null,
      title: c.title,
      headline: c.headline,
      introduced: c.introduced,
      matters: c.matters,
      features: c.features.map((ref) => feature(ref.feature)).filter((f): f is PublicFeature => f !== null),
      links: c.actions.flatMap((a) => {
        if (a.kind !== "open" || !isDestinationId(a.destination)) return [];
        const d = DESTINATIONS[a.destination];
        return d.audience === "public" && isSameSitePath(d.href) ? [{ label: a.label, href: d.href }] : [];
      }),
    }))
    .filter((c) => c.features.length > 0);
  if (!chapters.length) return null;
  return {
    format: 1,
    id: r.id,
    slug: r.slug,
    kind: r.kind,
    category: r.category ?? null,
    title: r.title,
    subtitle: r.subtitle,
    summary: r.summary,
    revision: r.revision,
    publishedAt: r.publishedAt ?? null,
    firstPr: r.source.firstPr,
    lastPr: r.source.lastPr,
    chapters,
    more: snapshot.more.map(feature).filter((f): f is PublicFeature => f !== null),
    notes: snapshot.notes.map((n) => ({ id: n.id, title: n.title, detail: n.detail })),
  };
}

/* ── reading it back ─────────────────────────────────────────── */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const UNSAFE = /[<>`]|\bjavascript:|\bdata:|https?:\/\/|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/i;
const words = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max && !UNSAFE.test(v);
const isInt = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min;

function readFeature(raw: unknown): PublicFeature | null {
  if (!isObj(raw) || !isDiscoverId(raw.id) || !words(raw.name, 80) || !words(raw.summary, 200) || !words(raw.benefit, 200)) return null;
  return { id: raw.id, name: raw.name, summary: raw.summary, benefit: raw.benefit };
}

/** A stored public view, read strictly. Null for anything else: the page then shows nothing of it. */
export function readPublicView(raw: unknown): PublicReleaseView | null {
  if (!isObj(raw) || raw.format !== 1 || !isDiscoverId(raw.id) || !isDiscoverId(raw.slug) || !isInt(raw.revision, 1)) return null;
  if ((raw.kind !== "major" && raw.kind !== "minor") || !words(raw.title, 60) || !words(raw.subtitle, 120) || !words(raw.summary, 320)) return null;
  if (!isInt(raw.firstPr, 1) || !isInt(raw.lastPr, 1) || !Array.isArray(raw.chapters) || !Array.isArray(raw.more) || !Array.isArray(raw.notes)) return null;
  const chapters: PublicChapter[] = [];
  for (const c of raw.chapters.slice(0, 12)) {
    if (!isObj(c) || !isDiscoverId(c.id) || !words(c.title, 48) || !words(c.headline, 90) || !words(c.introduced, 360) || !words(c.matters, 360) || !Array.isArray(c.features) || !Array.isArray(c.links)) return null;
    const features = c.features.map(readFeature);
    if (features.some((f) => f === null) || !features.length) return null;
    const links = c.links.flatMap((l) => (isObj(l) && words(l.label, 40) && typeof l.href === "string" && isSameSitePath(l.href) && Object.values(DESTINATIONS).some((d) => d.audience === "public" && d.href === l.href) ? [{ label: l.label, href: l.href }] : []));
    chapters.push({
      id: c.id,
      eyebrow: words(c.eyebrow, 24) ? c.eyebrow : null,
      title: c.title,
      headline: c.headline,
      introduced: c.introduced,
      matters: c.matters,
      features: features as PublicFeature[],
      links,
    });
  }
  const more = raw.more.map(readFeature);
  if (more.some((f) => f === null)) return null;
  const notes = raw.notes.flatMap((n) => (isObj(n) && isDiscoverId(n.id) && words(n.title, 80) && words(n.detail, 600) ? [{ id: n.id, title: n.title, detail: n.detail }] : []));
  return {
    format: 1,
    id: raw.id,
    slug: raw.slug,
    kind: raw.kind,
    category: RELEASE_CATEGORIES.includes(raw.category as never) ? (raw.category as ReleaseCategory) : null,
    title: raw.title,
    subtitle: raw.subtitle,
    summary: raw.summary,
    revision: raw.revision,
    publishedAt: typeof raw.publishedAt === "string" && Number.isFinite(Date.parse(raw.publishedAt)) ? raw.publishedAt : null,
    firstPr: raw.firstPr,
    lastPr: raw.lastPr,
    chapters,
    more: more as PublicFeature[],
    notes,
  };
}
