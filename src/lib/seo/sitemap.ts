import type { MetadataRoute } from "next";
import { absoluteUrl } from "./config";
import { ALL_PAGES, PAGES, type PublicPage } from "./pages";
import { POSTS, postPath, type PostMeta } from "@/content/blog";

/* ════════════════════════════════════════════════════════════════
   WHAT THE SITEMAP LISTS
   Pure, so it can be tested without a database: app/sitemap.ts reads
   the published changelog and reviews and hands them in.

   Listed: every indexable page at its canonical address, every guide,
   every published changelog entry and every published review long
   enough to have a page (a story). Never: the app, the sign-in screens,
   the Admin Center, the API, drafts, unpublished or withdrawn reviews,
   or a page while it is noindex (the changelog index while it has no
   entries).

   lastModified is the date the content last changed, as recorded: a
   page's `updated`, a guide's `updated`, an entry's publication date, a
   review's publication or reply date. A date that is in the future, or
   unreadable, is left out rather than replaced with today; nothing here
   invents freshness.
   ════════════════════════════════════════════════════════════════ */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface SitemapChangelogEntry {
  slug: string;
  publishedAt: string | null;
}

export interface SitemapReview {
  slug: string;
  story: boolean;
  publishedAt: string;
  responseAt: string | null;
}

export interface SitemapSources {
  changelog: SitemapChangelogEntry[];
  /** Only true when the database answered that there are no entries: the index is then noindex. */
  changelogKnownEmpty: boolean;
  reviews: SitemapReview[];
  /**
   * Project DISCOVER's public releases, newest first: /whats-new is listed
   * only while one is published for the public (never a draft or a preview),
   * dated by its last revision, and each earlier one at its own address.
   */
  whatsNew?: SitemapRelease[];
  pages?: PublicPage[];
  posts?: PostMeta[];
  now?: Date;
}

export interface SitemapRelease {
  slug: string;
  publishedAt: string | null;
  revisedAt: string | null;
}

/** A recorded date, or undefined when it can't be read or hasn't happened yet. */
export function recordedDate(value: string | null | undefined, now: Date): string | undefined {
  if (!value) return undefined;
  const ms = Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (!Number.isFinite(ms) || ms > now.getTime()) return undefined;
  return value;
}

const later = (a: string, b: string | null) => (b && Date.parse(b) > Date.parse(a) ? b : a);

/** Whether a page belongs in the sitemap at all. */
export function isListed(page: PublicPage, sources: Pick<SitemapSources, "changelogKnownEmpty" | "whatsNew">): boolean {
  if (page.path === PAGES.changelog.path && sources.changelogKnownEmpty) return false;
  if (page.path === PAGES.whatsNew.path && !sources.whatsNew?.length) return false;
  return true;
}

export function sitemapEntries(sources: SitemapSources): MetadataRoute.Sitemap {
  const now = sources.now ?? new Date();
  const out: MetadataRoute.Sitemap = [];
  const seen = new Set<string>();
  const add = (path: string, date: string | null | undefined) => {
    const url = absoluteUrl(path);
    if (seen.has(url)) return;
    seen.add(url);
    const lastModified = recordedDate(date, now);
    out.push(lastModified ? { url, lastModified } : { url });
  };

  const releases = (sources.whatsNew ?? []).filter((r) => SLUG.test(r.slug) && recordedDate(r.publishedAt, now));
  for (const page of sources.pages ?? ALL_PAGES) {
    if (!isListed(page, { ...sources, whatsNew: releases })) continue;
    // The newest release's page is /whats-new itself, dated by its latest revision.
    const latest = page.path === PAGES.whatsNew.path ? releases[0] : undefined;
    add(page.path, latest ? (recordedDate(latest.revisedAt, now) ?? latest.publishedAt) : page.updated);
  }
  for (const r of releases.slice(1)) add(`${PAGES.whatsNew.path}/${r.slug}`, recordedDate(r.revisedAt, now) ?? r.publishedAt);
  for (const post of sources.posts ?? POSTS) add(postPath(post.slug), post.updated);
  for (const entry of sources.changelog) {
    // Published, with a readable slug, and not dated in the future (the database never returns those anyway).
    if (!entry.publishedAt || !SLUG.test(entry.slug) || !recordedDate(entry.publishedAt, now)) continue;
    add(`${PAGES.changelog.path}/${entry.slug}`, entry.publishedAt);
  }
  for (const review of sources.reviews) {
    if (!review.story || !SLUG.test(review.slug) || !recordedDate(review.publishedAt, now)) continue;
    const replied = recordedDate(review.responseAt, now) ?? null;
    add(`${PAGES.reviews.path}/${review.slug}`, later(review.publishedAt, replied));
  }
  return out;
}
