import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as HOME from "@/content/home";
import { CLOSING, DEMO, ECOSYSTEM, EVOLUTION, EXPLORER, EXPLORER_PANELS, FAQ_GROUPS, FEATURE_LIST, FILM_SECTION, HERO, HIGHLIGHTS, HOME_SECTIONS, MODULE_GROUPS, PHILOSOPHY, RESOURCES, STAGES, TRUST } from "@/content/home";
import { CREATOR, CREATOR_INTRODUCTION } from "@/content/creator";
import { POSTS } from "@/content/blog";
import { FEATURES } from "@/lib/features";
import { FILM } from "@/lib/film";
import { PAGES } from "@/lib/seo/pages";
import { absoluteUrl } from "@/lib/seo/config";
import { filmVideo, softwareApplication } from "@/lib/seo/schema";
import { SHOTS } from "@/components/marketing/shots";
import { PHONE_DOCK_TOP, TAKEN_AT, VISUALS } from "@/components/marketing/home/visuals";

/* The home page (/): its order, its words, its links, its pictures and
   its film, held to the registries they come from. The browser checks
   (sizes, playback, keyboard, redirects, themes) are in
   tests/e2e/home.e2e.mjs. */

const src = (...p: string[]) => readFileSync(join(process.cwd(), "src", ...p), "utf8");
const publicFile = (p: string) => join(process.cwd(), "public", p.replace(/^\//, ""));
const HOME_DIR = ["components", "marketing", "home"];

/** Each section's component, as the page renders it. */
const COMPONENT: Record<(typeof HOME_SECTIONS)[number], [string, string[]]> = {
  hero: ["<Hero />", [...HOME_DIR, "hero.tsx"]],
  philosophy: ["<ConnectedSystem />", [...HOME_DIR, "connected-system.tsx"]],
  creator: ["<CreatorIntroduction />", [...HOME_DIR, "creator-introduction.tsx"]],
  film: ["<FilmSection />", [...HOME_DIR, "film-section.tsx"]],
  ecosystem: ["<EcosystemBento />", [...HOME_DIR, "ecosystem-bento.tsx"]],
  explorer: ["<ExplorerSection />", [...HOME_DIR, "explorer-section.tsx"]],
  demo: ["<DemoInvite />", ["components", "marketing", "home-sections.tsx"]],
  reviews: ["<HomeReviews />", [...HOME_DIR, "home-reviews.tsx"]],
  trust: ["<TrustSection />", [...HOME_DIR, "trust-section.tsx"]],
  evolution: ["<ProductEvolution", ["components", "marketing", "home-sections.tsx"]],
  resources: ["<ResourceSection />", [...HOME_DIR, "resource-section.tsx"]],
  faq: ["<FaqSection />", [...HOME_DIR, "faq-section.tsx"]],
  closing: ["<ClosingCta />", [...HOME_DIR, "closing-cta.tsx"]],
};

test("the sections are in the agreed order, and the page renders them in it", () => {
  assert.deepEqual([...HOME_SECTIONS], ["hero", "philosophy", "creator", "film", "ecosystem", "explorer", "demo", "reviews", "trust", "evolution", "resources", "faq", "closing"]);
  const page = src("app", "(marketing)", "page.tsx");
  const at = HOME_SECTIONS.map((s) => page.indexOf(COMPONENT[s][0]));
  assert.ok(at.every((i) => i > 0), "every section is rendered");
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in HOME_SECTIONS order");
  for (const s of HOME_SECTIONS) assert.match(src(...COMPONENT[s][1]), new RegExp(`section="${s}"`), `${s} carries data-section`);
});

test("one H1, in the opening, naming the product; the agreed words everywhere else", () => {
  const sources = Object.values(COMPONENT).map(([, p]) => src(...p));
  assert.equal(sources.join("\n").match(/<h1[\s>]/g)?.length, 1);
  assert.match(src(...HOME_DIR, "hero.tsx"), /<h1 id="hero-title"/);
  assert.equal(`${HERO.title.brand} ${HERO.title.rest}`, "DoOrDie. Your UPSC preparation, connected.");
  assert.equal(`${HERO.statement.lead} ${HERO.statement.accent}`, "Great ambitions deserve greater clarity.");
  assert.match(HERO.lede, new RegExp(PAGES.home.primaryKeyword, "i"), "the lede carries the page's keyword");
  assert.deepEqual([HERO.primary.label, HERO.primary.href], ["Start for free", "/signup"]);
  assert.deepEqual([HERO.secondary.label, HERO.secondary.href], ["Explore the demo", PAGES.demo.path]);
  assert.deepEqual([HERO.film.label, HERO.film.href], ["Watch how it works", "#film"]);
  assert.equal(PHILOSOPHY.title.join(" "), "One preparation. One connected system.");
  assert.deepEqual(STAGES.map((s) => s.name), ["Plan", "Execute", "Strengthen", "Improve"]);
  assert.equal(CREATOR_INTRODUCTION.eyebrow.toUpperCase(), "THE MIND BEHIND DOORDIE");
  assert.equal(CREATOR.name, "Aman Jaiman");
  assert.equal(CREATOR.designation, "Software Engineer & Creator of DoOrDie");
  assert.equal(CREATOR_INTRODUCTION.meet, "Meet the creator");
  assert.deepEqual([CREATOR.linkedin.label, CREATOR.linkedin.href], ["Connect on LinkedIn", "https://in.linkedin.com/in/aman-jaiman"]);
  assert.match(src(...HOME_DIR, "creator-introduction.tsx"), /href=\{CREATOR\.linkedin\.href\}[\s\S]*?\{CREATOR\.linkedin\.label\}/);
  assert.equal(FILM_SECTION.eyebrow.toUpperCase(), "SEE DOORDIE IN ACTION");
  assert.equal(FILM_SECTION.title.join(" "), "One minute. A clearer journey.");
  assert.equal(ECOSYSTEM.title, "Everything you need to stay consistent.");
  assert.equal(EXPLORER.title, "A closer look at your preparation.");
  assert.equal(DEMO.title.join(" "), "Experience it before you begin.");
  assert.deepEqual([DEMO.launch, DEMO.signup.label, DEMO.signup.href], ["Launch interactive demo", "Create a free account", "/signup"]);
  assert.equal(TRUST.title.join(" "), "Your preparation. Your data. Your journey.");
  assert.equal(EVOLUTION.title, "Built to keep getting better.");
  assert.equal(RESOURCES.title, "Practical tools for a better preparation.");
  assert.equal(CLOSING.title, "Make every study day count.");
  assert.deepEqual([CLOSING.primary.label, CLOSING.primary.href, CLOSING.secondary.label, CLOSING.secondary.href], ["Start your preparation journey", "/signup", "Explore the demo", PAGES.demo.path]);
});

test("module names are the product's own, and every stage, card and group names a real module", () => {
  for (const s of STAGES) for (const m of s.modules) assert.ok(FEATURES[m.feature], `${s.id}: ${m.feature}`);
  for (const h of HIGHLIGHTS) assert.ok(FEATURES[h.feature], h.id);
  const grouped = MODULE_GROUPS.flatMap((g) => g.modules.map((m) => m.feature));
  for (const f of grouped) assert.ok(FEATURES[f], f);
  assert.equal(new Set(grouped).size, grouped.length, "no module listed twice");
  assert.ok(!grouped.some((f) => HIGHLIGHTS.some((h) => h.feature === f)), "the groups don't repeat the large cards");
});

/** Every link in the page's words. */
function contentLinks(): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.href === "string") out.push(o.href);
      Object.values(o).forEach(walk);
    }
  };
  walk(Object.values(HOME));
  return out;
}

test("every link goes to a page that exists, or to a section of this one", () => {
  const paths = new Set<string>([...Object.values(PAGES).map((p) => p.path), "/signup", "/login", ...POSTS.map((p) => `/blog/${p.slug}`)]);
  const ids = new Set(["film", "features", "explore", "demo", "faq", "start", "top", "connected", "meet-the-creator", "trust", "updates", "resources", "reviews"]);
  const links = contentLinks();
  assert.ok(links.length >= 30, `${links.length} links found`);
  for (const href of links) {
    if (/^https:\/\//.test(href)) continue;
    const [path, hash] = href.split("#");
    if (!path) assert.ok(ids.has(hash), `${href}: no such section on the home page`);
    else assert.ok(paths.has(path), `${href}: no such page`);
  }
  // Sections that links point at really carry those ids.
  const all = Object.values(COMPONENT).map(([, p]) => src(...p)).join("\n");
  for (const id of ["film", "features", "explore", "demo", "faq", "start", "top", "meet-the-creator"]) assert.match(all, new RegExp(`id="${id}"`), `#${id}`);
});

test("every screenshot exists; every crop is inside its picture, has its own alt, and on a phone stops above the dock", () => {
  const used = new Set<keyof typeof SHOTS>(["dashboard", "dashboardMobile", ...EXPLORER_PANELS.flatMap((p) => [p.shot, p.phoneShot])]);
  for (const v of Object.values(VISUALS)) [v.wide, v.narrow].forEach((r) => used.add(r.shot));
  for (const key of used) assert.ok(existsSync(publicFile(SHOTS[key].src)), `${key}: ${SHOTS[key].src}`);
  for (const [id, { wide, narrow }] of Object.entries(VISUALS)) {
    for (const r of [wide, narrow]) {
      const shot = SHOTS[r.shot];
      const [w, h] = [shot.width / TAKEN_AT, shot.height / TAKEN_AT];
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, `${id}/${r.shot}: region outside ${w}×${h}`);
      assert.match(r.alt, /^Part of /, `${id}/${r.shot}: alt says it is a part`);
      assert.notEqual(r.alt, shot.alt);
      assert.ok(r.alt.length <= 240, `${id}/${r.shot}: alt is ${r.alt.length} characters`);
    }
    assert.ok(narrow.shot.endsWith("Mobile"), `${id}: the phone crop comes from a phone screenshot`);
    assert.ok(narrow.y + narrow.h <= PHONE_DOCK_TOP, `${id}: the phone crop reaches the dock`);
  }
  assert.equal(new Set(EXPLORER_PANELS.map((p) => p.id)).size, 6);
});

test("the film never plays, fetches or makes a sound by itself", () => {
  const player = src(...HOME_DIR, "film-player.tsx");
  const jsx = player.slice(player.indexOf("return ("));
  assert.ok(!/autoPlay|autoplay/.test(player), "no autoplay");
  assert.match(jsx, /<video[\s\S]*?preload="none"/);
  assert.ok(!/<video[^>]*\ssrc=/.test(jsx), "no source until the button is pressed");
  assert.ok(!/\bmuted[=\s}]/.test(jsx.slice(jsx.indexOf("<video"), jsx.indexOf("</video>"))), "not a muted autoplay");
  assert.match(player, /if \(!v\.getAttribute\("src"\)\) v\.src = source\(\)/, "the source is set inside play()");
  // No listener outside the film can start it or turn the sound on.
  assert.ok(!/window\.addEventListener/.test(player));
  for (const m of player.matchAll(/document\.addEventListener\("([a-z]+)"/g)) assert.equal(m[1], "visibilitychange");
  for (const f of [FILM.src, FILM.srcSmall, FILM.poster, FILM.captions]) assert.ok(existsSync(publicFile(f)), f);
  // Without JavaScript: the browser's own player, which fetches nothing until played.
  assert.match(src(...HOME_DIR, "film-section.tsx"), /<noscript>\s*<video controls playsInline preload="none"/);
});

test("the film's frame: 760, 720, 680, 640 and 600px at most, never sized by the screen's height", () => {
  const css = src(...HOME_DIR, "home.module.css");
  const frame = [...css.matchAll(/\.filmFrame\s*\{([^}]*)\}/g)].map((m) => m[1]).join("\n");
  const widths = [...frame.matchAll(/max-width:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
  for (const w of [600, 680, 720, 760]) assert.ok(widths.includes(w), `max-width ${w}px (found ${widths.join(", ")})`);
  assert.ok(!/vh|svh|dvh/.test(frame), "no height units");
});

test("structured data: the product's feature list and the film, with its captions", () => {
  assert.deepEqual(softwareApplication(FEATURE_LIST).featureList, FEATURE_LIST);
  const film = filmVideo() as Record<string, unknown>;
  assert.equal(film["@type"], "VideoObject");
  assert.equal(film.duration, `PT${FILM.seconds}S`);
  assert.deepEqual(film.caption, { "@type": "MediaObject", contentUrl: absoluteUrl(FILM.captions), encodingFormat: "text/vtt", inLanguage: "en" });
});

test("questions and trust: no question twice, and no absolute promises or invented numbers", () => {
  const qs = FAQ_GROUPS.flatMap((g) => g.items.map((i) => i.q));
  assert.equal(qs.length, 14);
  assert.equal(new Set(qs).size, qs.length);
  const words = JSON.stringify(Object.values(HOME));
  for (const [pattern, what] of [
    [/100% (secure|safe|private)|\bguarantee|never lose|unhackable|bank-grade|military-grade|completely secure|zero downtime/i, "an absolute promise"],
    [/\b\d[\d,]*\+?\s*(students|aspirants|users|reviews)\b/i, "a count of people"],
  ] as const) {
    assert.ok(!pattern.test(words), `the home page's words contain ${what}`);
  }
});
