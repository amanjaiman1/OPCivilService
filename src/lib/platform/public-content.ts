/* ════════════════════════════════════════════════════════════════
   WHAT THE PUBLIC SITE SHOWS FROM THE PLATFORM
   Published reviews, published changelog entries, and the two settings
   the public pages need (the support address, where reviews appear).
   Read on the server with the public anon key, through the database's
   `platform_public_*` functions, which return published content only.

   Cached by Next for five minutes and tagged, so an administrator's
   change (or a student withdrawing consent) clears it at once through
   revalidateTag, and a busy page costs the database one call per five
   minutes at most. When Supabase isn't configured, or the platform
   migration hasn't been run, every function here answers "nothing" and
   the pages carry on without it.

   A failure that will pass (no connection, a timeout, a 5xx) is not
   "nothing". While the site is running, it throws
   PublicContentUnavailable, and Next keeps serving the last page it
   built successfully instead of caching an empty one for five minutes;
   a page nobody has built yet answers 500, which tells a crawler to come
   back, where a 404 would tell it the page is gone. During `next build`
   the page is built without that content instead, so a database blip
   can't fail a deploy. The sitemap catches the error and still lists
   every page that doesn't depend on the database.
   ════════════════════════════════════════════════════════════════ */

import type { ChangelogEntry, PublicReview, YouAskedItem } from "./types";

/** Cache tags, cleared by the routes that change what they cover. */
export const PUBLIC_TAGS = {
  testimonials: "platform-testimonials",
  site: "platform-site",
  changelog: "platform-changelog",
  /** Published Discover releases (lib/release-studio/published.ts): cleared when Release Studio publishes. */
  discover: "platform-discover",
} as const;

const REVALIDATE_SECONDS = 300;

export interface PublicReviews {
  total: number;
  /** How many published reviews there must be before an average or a breakdown is shown. */
  minForAggregate: number;
  /** Null until `minForAggregate` reviews are published: one or two ratings say nothing. */
  averageRating: number | null;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number> | null;
  featureCounts: Record<string, number> | null;
  items: PublicReview[];
}

export interface PublicSite {
  supportEmail: string | null;
  /** The eligibility rule in force, null when it couldn't be read. */
  reviewRules: { minDays: number; minUsageDays: number } | null;
  /** What the badges need, null when it couldn't be read. */
  verification: { activeDays: number; establishedDays: number } | null;
  testimonials: { onHome: boolean; homeCount: number; onFeaturePages: boolean };
}

export interface PublicChangelog {
  total: number;
  items: Omit<ChangelogEntry, "body">[];
  /**
   * True when the database answered. False when Supabase isn't set up here, or
   * the answer couldn't be had while building: "no entries" is then unknown,
   * not known, and nothing (noindex, the sitemap) may act on it.
   */
  known?: boolean;
}

/** The database couldn't be reached and will probably be back; see the note at the top. */
export class PublicContentUnavailable extends Error {
  constructor(fn: string, reason: string) {
    super(`Public content is unavailable (${fn}: ${reason}).`);
    this.name = "PublicContentUnavailable";
  }
}

/**
 * ok:      the database answered.
 * off:     Supabase isn't configured in this deployment.
 * absent:  a 4xx answer: the function doesn't exist (the migration wasn't run)
 *          or the key is wrong. It won't fix itself by waiting.
 * failed:  no answer, a timeout, 408, 429 or a 5xx. It probably will.
 */
export type RpcOutcome<T> =
  | { state: "ok"; data: T }
  | { state: "off" }
  | { state: "absent"; reason: string }
  | { state: "failed"; reason: string };

const TIMEOUT_MS = 10_000;

/** Whether this code is running inside `next build`, where a failure must not fail the deploy. */
const building = () => process.env.NEXT_PHASE === "phase-production-build";

/**
 * One read-only call to a `platform_public_*` function, with what happened. Never throws.
 * `revalidateSeconds`: how long Next keeps the answer when nothing clears its tag first
 * (five minutes unless a caller's tag is cleared on every change, as Discover's is).
 */
export async function callPublicRpc<T>(fn: string, args: Record<string, string | number>, tag: string, revalidateSeconds = REVALIDATE_SECONDS): Promise<RpcOutcome<T>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { state: "off" };
  const query = new URLSearchParams(Object.entries(args).map(([k, v]) => [k, String(v)])).toString();
  try {
    // GET, so PostgREST runs the (stable) function read-only, and Next can cache the answer.
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/${fn}${query ? `?${query}` : ""}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: "application/json" },
      next: { revalidate: revalidateSeconds, tags: [tag] },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return { state: "ok", data: (await res.json()) as T };
    const reason = `HTTP ${res.status}`;
    if (res.status >= 500 || res.status === 408 || res.status === 429) return { state: "failed", reason };
    return { state: "absent", reason };
  } catch (e) {
    return { state: "failed", reason: e instanceof Error ? `${e.name}: ${e.message}` : "unknown error" };
  }
}

/**
 * The answer for a page: the data, or null when there is none to show. A
 * passing failure throws while the site runs (Next keeps the last good page)
 * and is logged and treated as "nothing" during a build.
 */
export async function publicRpc<T>(fn: string, args: Record<string, string | number>, tag: string, revalidateSeconds = REVALIDATE_SECONDS): Promise<T | null> {
  const outcome = await callPublicRpc<T>(fn, args, tag, revalidateSeconds);
  if (outcome.state === "ok") return outcome.data;
  if (outcome.state === "failed") {
    console.error(`[public-content] ${fn} failed: ${outcome.reason}`);
    if (!building()) throw new PublicContentUnavailable(fn, outcome.reason);
  } else if (outcome.state === "absent") {
    console.error(`[public-content] ${fn} is unavailable (${outcome.reason}); showing nothing.`);
  }
  return null;
}

/** Published reviews, newest first, with the count of all of them and, once there are enough, their average. */
export async function getPublicReviews(limit = 24): Promise<PublicReviews> {
  const data = await publicRpc<PublicReviews>("platform_public_reviews", { p_limit: limit, p_offset: 0 }, PUBLIC_TAGS.testimonials);
  return {
    total: Number(data?.total ?? 0),
    minForAggregate: Number(data?.minForAggregate ?? 5),
    averageRating: data?.averageRating == null ? null : Number(data.averageRating),
    distribution: data?.distribution ?? null,
    featureCounts: data?.featureCounts ?? null,
    items: Array.isArray(data?.items) ? data.items.filter((r) => r && typeof r.slug === "string") : [],
  };
}

/** One published review by its address, or null (not published, withdrawn, or no such review). */
export async function getPublicReview(slug: string): Promise<PublicReview | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const data = await publicRpc<PublicReview | null>("platform_public_review", { p_slug: slug }, PUBLIC_TAGS.testimonials);
  return data && typeof data === "object" && "slug" in data ? data : null;
}

/** "You asked. We improved.": shipped changes with real feedback linked to them. */
export async function getYouAsked(limit = 12): Promise<YouAskedItem[]> {
  const data = await publicRpc<YouAskedItem[]>("platform_public_you_asked", { p_limit: limit }, PUBLIC_TAGS.changelog);
  return Array.isArray(data) ? data : [];
}

const SITE_DEFAULTS: PublicSite = {
  supportEmail: null,
  reviewRules: null,
  verification: null,
  testimonials: { onHome: true, homeCount: 3, onFeaturePages: true },
};

export async function getPublicSite(): Promise<PublicSite> {
  const data = await publicRpc<Partial<PublicSite>>("platform_public_site", {}, PUBLIC_TAGS.site);
  const t = data?.testimonials;
  const rules = data?.reviewRules;
  return {
    supportEmail: typeof data?.supportEmail === "string" && data.supportEmail ? data.supportEmail : null,
    reviewRules:
      rules && typeof rules.minDays === "number" && typeof rules.minUsageDays === "number"
        ? { minDays: rules.minDays, minUsageDays: rules.minUsageDays }
        : SITE_DEFAULTS.reviewRules,
    verification:
      data?.verification && typeof data.verification.activeDays === "number" && typeof data.verification.establishedDays === "number"
        ? { activeDays: data.verification.activeDays, establishedDays: data.verification.establishedDays }
        : SITE_DEFAULTS.verification,
    testimonials: {
      onHome: typeof t?.onHome === "boolean" ? t.onHome : SITE_DEFAULTS.testimonials.onHome,
      homeCount: typeof t?.homeCount === "number" ? t.homeCount : SITE_DEFAULTS.testimonials.homeCount,
      onFeaturePages: typeof t?.onFeaturePages === "boolean" ? t.onFeaturePages : SITE_DEFAULTS.testimonials.onFeaturePages,
    },
  };
}

/** Published changelog entries, newest first, without their full text. */
export async function getPublicChangelog(limit = 30): Promise<PublicChangelog> {
  const data = await publicRpc<PublicChangelog>("platform_public_changelog", { p_limit: limit, p_offset: 0 }, PUBLIC_TAGS.changelog);
  return { total: Number(data?.total ?? 0), items: Array.isArray(data?.items) ? data.items : [], known: data !== null };
}

/* ── Everything, for the sitemap ──────────────────────────────────
   The public functions return at most a page at a time (100 changelog
   entries, 200 reviews: the database's own caps), so the sitemap reads
   every page rather than the first one. Each page is a cached call. */

/** The database's own page caps (supabase/migrations: least(p_limit, …)). */
export const PAGE_CAP = { changelog: 100, reviews: 200 } as const;
/** Far beyond what the site will publish; only stops a runaway loop. */
const MAX_PAGES = 50;

export interface CompleteList<T> {
  items: T[];
  /** "ok": every page was read. "partial": some pages were, then a call failed. "unavailable": none were. */
  state: "ok" | "partial" | "unavailable";
  reason?: string;
}

async function readAllPages<T>(
  fn: string,
  tag: string,
  pageSize: number,
  pick: (data: unknown) => { total: number; items: T[] } | null,
): Promise<CompleteList<T>> {
  const items: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const outcome = await callPublicRpc<unknown>(fn, { p_limit: pageSize, p_offset: page * pageSize }, tag);
    if (outcome.state === "off") return { items, state: page ? "partial" : "unavailable", reason: "Supabase is not configured" };
    if (outcome.state !== "ok") return { items, state: page ? "partial" : "unavailable", reason: outcome.reason };
    const answer = pick(outcome.data);
    if (!answer) return { items, state: page ? "partial" : "unavailable", reason: "unexpected answer" };
    items.push(...answer.items);
    if (answer.items.length < pageSize || items.length >= answer.total) return { items, state: "ok" };
  }
  return { items, state: "partial", reason: `stopped after ${MAX_PAGES} pages` };
}

/** Every published changelog entry, for the sitemap. */
export function getAllPublicChangelog(): Promise<CompleteList<Omit<ChangelogEntry, "body">>> {
  return readAllPages("platform_public_changelog", PUBLIC_TAGS.changelog, PAGE_CAP.changelog, (data) => {
    const d = data as Partial<PublicChangelog> | null;
    return d && Array.isArray(d.items) ? { total: Number(d.total ?? 0), items: d.items } : null;
  });
}

/** Every published review, for the sitemap (only stories have a page of their own). */
export function getAllPublicReviews(): Promise<CompleteList<PublicReview>> {
  return readAllPages("platform_public_reviews", PUBLIC_TAGS.testimonials, PAGE_CAP.reviews, (data) => {
    const d = data as Partial<PublicReviews> | null;
    return d && Array.isArray(d.items)
      ? { total: Number(d.total ?? 0), items: d.items.filter((r) => r && typeof r.slug === "string") }
      : null;
  });
}

/** One published entry by its address, or null (a draft, a future date, or no such entry). */
export async function getChangelogEntry(slug: string): Promise<ChangelogEntry | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const data = await publicRpc<ChangelogEntry | null>("platform_public_changelog_entry", { p_slug: slug }, PUBLIC_TAGS.changelog);
  return data && typeof data === "object" && "slug" in data ? data : null;
}
