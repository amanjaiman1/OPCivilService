import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { isListed, recordedDate, sitemapEntries, type SitemapReview } from "@/lib/seo/sitemap";
import { ALL_PAGES, PAGES } from "@/lib/seo/pages";
import { absoluteUrl } from "@/lib/seo/config";
import { POSTS, postPath } from "@/content/blog";
import { BODIES } from "@/content/blog/bodies";

/* The sitemap lists every indexable public page exactly once, and nothing
   private, unpublished or dated in the future. The route inventory test
   compares the files under app/(marketing) with the page registry, so a new
   page can't ship without reaching the sitemap, the footer and its metadata. */

const NOW = new Date("2026-12-01T12:00:00Z");
const PRIVATE = ["/dashboard", "/journal", "/diary", "/settings", "/admin", "/login", "/signup", "/welcome", "/api", "/auth"];
const review = (r: Partial<SitemapReview> & { slug: string }): SitemapReview => ({
  story: true,
  publishedAt: "2026-11-20T10:00:00Z",
  responseAt: null,
  ...r,
});

test("every registered page and guide is listed once, at its absolute canonical address", () => {
  // With a public release published, so /whats-new is listed too (it isn't otherwise: below).
  const entries = sitemapEntries({ changelog: [], changelogKnownEmpty: false, reviews: [], whatsNew: [{ slug: "the-next-chapter", publishedAt: "2026-11-30T05:00:00Z", revisedAt: null }], now: NOW });
  const urls = entries.map((e) => e.url);
  assert.equal(new Set(urls).size, urls.length, "no duplicates");
  for (const p of ALL_PAGES) assert.ok(urls.includes(absoluteUrl(p.path)), p.path);
  for (const post of POSTS) assert.ok(urls.includes(absoluteUrl(postPath(post.slug))), post.slug);
  assert.equal(urls.length, ALL_PAGES.length + POSTS.length);
  for (const url of urls) {
    const path = new URL(url).pathname;
    assert.ok(!PRIVATE.some((p) => path === p || path.startsWith(`${p}/`)), `private route listed: ${path}`);
  }
});

test("the changelog index is left out only when the database said it is empty", () => {
  const listed = (knownEmpty: boolean) =>
    sitemapEntries({ changelog: [], changelogKnownEmpty: knownEmpty, reviews: [], now: NOW }).some(
      (e) => e.url === absoluteUrl(PAGES.changelog.path),
    );
  assert.equal(listed(true), false);
  assert.equal(listed(false), true);
  assert.equal(isListed(PAGES.changelog, { changelogKnownEmpty: true }), false);
  assert.equal(isListed(PAGES.home, { changelogKnownEmpty: true }), true);
});

test("What's new is listed only while a release is published for the public, dated by its latest revision; earlier ones at their own address", () => {
  const urls = (whatsNew: { slug: string; publishedAt: string | null; revisedAt: string | null }[] | undefined) =>
    sitemapEntries({ changelog: [], changelogKnownEmpty: false, reviews: [], whatsNew, now: NOW }).filter((e) => e.url.startsWith(absoluteUrl(PAGES.whatsNew.path)));
  assert.deepEqual(urls(undefined), [], "nothing published (or Discover off, or the owner's preview): not listed");
  assert.deepEqual(urls([]), []);
  assert.deepEqual(urls([{ slug: "a-draft", publishedAt: null, revisedAt: null }]), [], "never a draft");
  assert.deepEqual(urls([{ slug: "later", publishedAt: "2027-01-01T00:00:00Z", revisedAt: null }]), [], "never a date that hasn't come");
  assert.deepEqual(urls([{ slug: "the-next-chapter", publishedAt: "2026-11-20T05:00:00Z", revisedAt: "2026-11-28T09:00:00Z" }]), [{ url: absoluteUrl(PAGES.whatsNew.path), lastModified: "2026-11-28T09:00:00Z" }]);
  assert.deepEqual(
    urls([
      { slug: "a-second-release", publishedAt: "2026-11-29T05:00:00Z", revisedAt: null },
      { slug: "the-next-chapter", publishedAt: "2026-11-20T05:00:00Z", revisedAt: null },
      { slug: "../escape", publishedAt: "2026-11-20T05:00:00Z", revisedAt: null },
    ]),
    [
      { url: absoluteUrl(PAGES.whatsNew.path), lastModified: "2026-11-29T05:00:00Z" },
      { url: absoluteUrl(`${PAGES.whatsNew.path}/the-next-chapter`), lastModified: "2026-11-20T05:00:00Z" },
    ],
  );
  assert.equal(isListed(PAGES.whatsNew, { changelogKnownEmpty: false }), false);
});

test("published entries are listed with their publication date; drafts, future dates and odd slugs are not", () => {
  const entries = sitemapEntries({
    changelog: [
      { slug: "faster-journal", publishedAt: "2026-11-25T09:00:00Z" },
      { slug: "a-draft", publishedAt: null },
      { slug: "scheduled", publishedAt: "2027-01-01T00:00:00Z" },
      { slug: "../escape", publishedAt: "2026-11-25T09:00:00Z" },
      { slug: "faster-journal", publishedAt: "2026-11-25T09:00:00Z" },
    ],
    changelogKnownEmpty: false,
    reviews: [],
    now: NOW,
  });
  const changelog = entries.filter((e) => e.url.startsWith(absoluteUrl("/changelog/")));
  assert.deepEqual(changelog, [{ url: absoluteUrl("/changelog/faster-journal"), lastModified: "2026-11-25T09:00:00Z" }]);
});

test("only review stories get an entry, dated by the later of publication and a reply that has happened", () => {
  const entries = sitemapEntries({
    changelog: [],
    changelogKnownEmpty: false,
    reviews: [
      review({ slug: "a-story" }),
      review({ slug: "replied", responseAt: "2026-11-28T08:00:00Z" }),
      review({ slug: "reply-later", responseAt: "2027-02-01T00:00:00Z" }),
      review({ slug: "short", story: false }),
      review({ slug: "Not A Slug" }),
    ],
    now: NOW,
  });
  const reviews = entries.filter((e) => e.url.startsWith(absoluteUrl("/reviews/")));
  assert.deepEqual(reviews, [
    { url: absoluteUrl("/reviews/a-story"), lastModified: "2026-11-20T10:00:00Z" },
    { url: absoluteUrl("/reviews/replied"), lastModified: "2026-11-28T08:00:00Z" },
    { url: absoluteUrl("/reviews/reply-later"), lastModified: "2026-11-20T10:00:00Z" },
  ]);
});

test("a date is reported only when it has happened and can be read; nothing is replaced with today", () => {
  assert.equal(recordedDate("2026-11-19", NOW), "2026-11-19");
  assert.equal(recordedDate("2026-12-02", NOW), undefined);
  assert.equal(recordedDate("yesterday", NOW), undefined);
  assert.equal(recordedDate(null, NOW), undefined);
  const entries = sitemapEntries({
    changelog: [],
    changelogKnownEmpty: false,
    reviews: [],
    pages: [{ ...PAGES.about, updated: "2030-01-01" }],
    posts: [],
    now: NOW,
  });
  assert.deepEqual(entries, [{ url: absoluteUrl(PAGES.about.path) }]);
});

test("no page or guide claims an update date in the future, or before it was published", () => {
  const today = new Date();
  for (const p of ALL_PAGES) assert.ok(recordedDate(p.updated, today), `${p.path} updated ${p.updated}`);
  for (const post of POSTS) {
    assert.ok(recordedDate(post.updated, today), `${post.slug} updated ${post.updated}`);
    assert.ok(post.updated >= post.published, `${post.slug} updated before it was published`);
  }
});

test("titles, descriptions and paths are unique across pages and guides", () => {
  const all = [
    ...ALL_PAGES.map((p) => ({ id: p.path, title: p.title, description: p.description })),
    ...POSTS.map((p) => ({ id: postPath(p.slug), title: p.title, description: p.description })),
  ];
  for (const key of ["id", "title", "description"] as const) {
    const seen = new Map<string, string>();
    for (const item of all) {
      assert.ok(!seen.has(item[key]), `duplicate ${key}: ${item.id} and ${seen.get(item[key])}`);
      seen.set(item[key], item.id);
    }
  }
});

test("each primary keyword has exactly one page", () => {
  const owners = new Map<string, string>();
  for (const item of [
    ...ALL_PAGES.map((p) => ({ id: p.path, kw: p.primaryKeyword })),
    ...POSTS.map((p) => ({ id: postPath(p.slug), kw: p.primaryKeyword })),
  ]) {
    if (!item.kw) continue;
    const kw = item.kw.toLowerCase();
    assert.ok(!owners.has(kw), `"${kw}" belongs to both ${owners.get(kw)} and ${item.id}`);
    owners.set(kw, item.id);
  }
});

/** Every static page.tsx under app/(marketing), as the path it serves. */
function marketingRoutes(): string[] {
  const root = join(process.cwd(), "src", "app", "(marketing)");
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name === "page.tsx") {
        const rel = relative(root, dir).split(sep).filter(Boolean);
        if (rel.some((s) => s.startsWith("["))) continue; // dynamic: guides, changelog entries, review stories
        out.push(`/${rel.filter((s) => !s.startsWith("(")).join("/")}`);
      }
    }
  };
  walk(root);
  return out.sort();
}

test("every public page file is in the page registry, and every registry entry has a page", () => {
  const routes = marketingRoutes();
  const registry = ALL_PAGES.map((p) => p.path).sort();
  assert.deepEqual(routes.filter((r) => !registry.includes(r)), [], "pages that would be missing from the sitemap");
  assert.deepEqual(registry.filter((r) => !routes.includes(r)), [], "registry entries with no page");
});

test("every guide has a body and every body a guide", () => {
  assert.deepEqual(POSTS.map((p) => p.slug).sort(), Object.keys(BODIES).sort());
});
