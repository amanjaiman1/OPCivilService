import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { SOCIAL_CARDS, socialImageFor } from "@/lib/seo/social-cards";
import { FEATURE_PAGES, PAGES, RESOURCE_PAGES } from "@/lib/seo/pages";
import { pageMetadata } from "@/lib/seo/metadata";
import { POSTS, postPath } from "@/content/blog";

/* Every page that has its own social card has the file to go with it
   (run `npm run seo:og` after changing the list), and the metadata uses it. */

const publicFile = (p: string) => join(process.cwd(), "public", p.replace(/^\//, ""));

test("every card's image exists, is a reasonable size and belongs to one page", () => {
  const files = new Set<string>();
  const paths = new Set<string>();
  for (const card of SOCIAL_CARDS) {
    assert.ok(existsSync(publicFile(card.file)), `missing ${card.file}: run npm run seo:og`);
    const bytes = statSync(publicFile(card.file)).size;
    assert.ok(bytes > 10_000 && bytes < 300_000, `${card.file} is ${bytes} bytes`);
    assert.ok(!files.has(card.file) && !paths.has(card.path), `duplicate card ${card.file}`);
    files.add(card.file);
    paths.add(card.path);
    assert.ok(card.alt.length > 30, `${card.file} needs a descriptive alt`);
    if ("shot" in card.visual) assert.ok(existsSync(publicFile(card.visual.shot)), `missing screenshot ${card.visual.shot}`);
    if ("portrait" in card.visual && card.visual.portrait) {
      assert.ok(existsSync(publicFile(card.visual.portrait)), `missing portrait ${card.visual.portrait}`);
    }
  }
});

test("each feature page, free tool and guide has its own card; the home page keeps the brand card", () => {
  for (const p of [...FEATURE_PAGES, ...RESOURCE_PAGES]) assert.ok(socialImageFor(p.path), p.path);
  for (const post of POSTS) assert.ok(socialImageFor(postPath(post.slug)), post.slug);
  assert.equal(socialImageFor(PAGES.home.path), undefined);
});

test("page metadata carries the page's own card, with its size and alt text", () => {
  const meta = pageMetadata(PAGES.mocks);
  const images = (meta.openGraph?.images ?? []) as { url: string; width: number; height: number; alt: string }[];
  assert.equal(images[0].url, "/og/upsc-mock-test-tracker.jpg");
  assert.equal(images[0].width, 1200);
  assert.equal(images[0].height, 630);
  assert.match(images[0].alt, /mock test/i);
  const home = (pageMetadata(PAGES.home).openGraph?.images ?? []) as { url: string }[];
  assert.equal(home[0].url, "/og/doordie.png");
});

test("titles name DoOrDie exactly once", () => {
  for (const page of [PAGES.about, PAGES.creator, PAGES.contact, PAGES.reviews, PAGES.trust, PAGES.changelog, PAGES.home, PAGES.mocks]) {
    const title = (pageMetadata(page).title as { absolute: string }).absolute;
    assert.equal(title.split("DoOrDie").length - 1, 1, title);
  }
});
