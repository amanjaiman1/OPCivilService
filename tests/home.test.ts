import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as HOME from "@/content/home";
import {
  CLOSING,
  DEMO,
  ECHO_FEATURE,
  ECOSYSTEM,
  EVOLUTION,
  EXPLORER,
  EXPLORER_PANELS,
  FAQ_GROUPS,
  FEATURE_LIST,
  FOCUS_FEATURE,
  HERO,
  HIGHLIGHTS,
  HOME_SECTIONS,
  MODULE_GROUPS,
  PHILOSOPHY,
  RESOURCES,
  SIGNATURE,
  SIGNATURE_FEATURE_LIST,
  STAGES,
  TRUST,
} from "@/content/home";
import { CREATOR, CREATOR_INTRODUCTION } from "@/content/creator";
import { POSTS } from "@/content/blog";
import { FEATURES } from "@/lib/features";
import { FILM, filmDuration, filmLength, filmSpokenLength } from "@/lib/film";
import { EMBED_ORIGIN, embedUrl } from "@/lib/popups/youtube";
import { PAGES } from "@/lib/seo/pages";
import { absoluteUrl } from "@/lib/seo/config";
import { filmVideo, softwareApplication } from "@/lib/seo/schema";
import { SHOTS } from "@/components/marketing/shots";
import { PHONE_DOCK_TOP, TAKEN_AT, VISUALS } from "@/components/marketing/home/visuals";
import { homeFeatureList, offered, offeredNames, signatureOffer } from "@/components/marketing/home/signature";
import { echoRollout } from "@/components/echo/availability";
import { focusRollout } from "@/lib/focus/availability";

/* The home page (/): its order, its words, its links, its pictures and
   its film, held to the registries they come from. The browser checks
   (sizes, the film's requests, keyboard, redirects, themes) are in
   tests/e2e/home.e2e.mjs. */

const root = process.cwd();
const src = (...p: string[]) => readFileSync(join(root, "src", ...p), "utf8");
const publicFile = (p: string) => join(root, "public", p.replace(/^\//, ""));
const HOME_DIR = ["components", "marketing", "home"];

/** Each section's component, as the page renders it. */
const COMPONENT: Record<(typeof HOME_SECTIONS)[number], [string, string[]]> = {
  hero: ["<Hero />", [...HOME_DIR, "hero.tsx"]],
  signature: ["<SignatureFeatures />", [...HOME_DIR, "signature-features.tsx"]],
  philosophy: ["<ConnectedSystem />", [...HOME_DIR, "connected-system.tsx"]],
  creator: ["<CreatorIntroduction />", [...HOME_DIR, "creator-introduction.tsx"]],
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
  assert.deepEqual([...HOME_SECTIONS], ["hero", "signature", "philosophy", "creator", "ecosystem", "explorer", "demo", "reviews", "trust", "evolution", "resources", "faq", "closing"]);
  const page = src("app", "(marketing)", "page.tsx");
  const at = HOME_SECTIONS.map((s) => page.indexOf(COMPONENT[s][0]));
  assert.ok(at.every((i) => i > 0), "every section is rendered");
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in HOME_SECTIONS order");
  for (const s of HOME_SECTIONS) assert.match(src(...COMPONENT[s][1]), new RegExp(`section="${s}"`), `${s} carries data-section`);
  // The old film section and its three steps are gone.
  for (const gone of ["film-section.tsx", "film-player.tsx"]) assert.ok(!existsSync(join(root, "src", ...HOME_DIR, gone)), gone);
  assert.ok(!("FILM_SECTION" in HOME) && !("HOW_IT_WORKS" in HOME));
});

test("the opening: DoOrDie 2.0 in one H1, then the two ways in, the link down to the film, and the film", () => {
  const sources = Object.values(COMPONENT).map(([, p]) => src(...p));
  assert.equal(sources.join("\n").match(/<h1[\s>]/g)?.length, 1);
  const hero = src(...HOME_DIR, "hero.tsx");
  assert.match(hero, /<h1 id="hero-title"/);
  assert.equal(`${HERO.version.brand} ${HERO.version.number}`, "DoOrDie 2.0");
  assert.equal(`${HERO.title.lead} ${HERO.title.accent}`, "Your preparation. Reimagined.");
  assert.equal(HERO.statement, "Less complexity. More clarity.");
  assert.match(HERO.lede, new RegExp(PAGES.home.primaryKeyword, "i"), "the lede carries the page's keyword");
  assert.deepEqual([HERO.primary.label, HERO.primary.href], ["Start for free", "/signup"]);
  assert.deepEqual([HERO.secondary.label, HERO.secondary.href], ["Explore the demo", PAGES.demo.path]);
  assert.deepEqual([HERO.film.label, HERO.film.href], ["Watch how it works", "#film"]);
  // In the order asked for: the words, Start for free and Explore the demo, Watch how it works, the film, the rest.
  const order = ["<h1", "HERO.primary.href", "HERO.secondary.href", "HERO.film.href", 'id="film"', "<FilmFacade", "AT_A_GLANCE.map"].map((s) => hero.indexOf(s));
  assert.ok(order.every((i) => i > 0), `${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, "the opening's order");
  // No screenshots in the opening any more: the film is its picture.
  assert.ok(!/SHOTS|dashboard\.webp/.test(hero));
});

test("the agreed words everywhere else", () => {
  assert.equal(SIGNATURE.eyebrow, "New in DoOrDie 2.0");
  assert.equal(ECHO_FEATURE.title, "Your voice. Your progress.");
  assert.equal(FOCUS_FEATURE.title, "Choose. Focus. Accomplish.");
  assert.deepEqual(ECHO_FEATURE.steps.map((s) => s.name), ["Tell", "Review", "Done"]);
  assert.deepEqual(FOCUS_FEATURE.modes.map((m) => m.detail), ["Pomodoro", "Deep Work", "Countdown", "Stopwatch"]);
  assert.equal(PHILOSOPHY.title.join(" "), "One preparation. One connected system.");
  assert.deepEqual(STAGES.map((s) => s.name), ["Plan", "Execute", "Strengthen", "Improve"]);
  assert.equal(CREATOR_INTRODUCTION.eyebrow.toUpperCase(), "THE MIND BEHIND DOORDIE");
  assert.equal(CREATOR.name, "Aman Jaiman");
  assert.equal(CREATOR.designation, "Software Engineer & Creator of DoOrDie");
  assert.equal(CREATOR_INTRODUCTION.meet, "Meet the creator");
  assert.deepEqual([CREATOR.linkedin.label, CREATOR.linkedin.href], ["Connect on LinkedIn", "https://in.linkedin.com/in/aman-jaiman"]);
  assert.match(src(...HOME_DIR, "creator-introduction.tsx"), /href=\{CREATOR\.linkedin\.href\}[\s\S]*?\{CREATOR\.linkedin\.label\}/);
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
  assert.deepEqual(HIGHLIGHTS.map((h) => h.id), ["goals", "habits", "diary", "health"]);
  const grouped = MODULE_GROUPS.flatMap((g) => g.modules.map((m) => m.feature));
  for (const f of grouped) assert.ok(FEATURES[f], f);
  assert.equal(new Set(grouped).size, grouped.length, "no module listed twice");
  assert.ok(!grouped.some((f) => HIGHLIGHTS.some((h) => h.feature === f)), "the groups don't repeat the large cards");
  assert.equal(FEATURES[ECHO_FEATURE.feature].label, "Echo");
  assert.equal(FEATURES[FOCUS_FEATURE.feature].label, "Focus Mode");
  // The names that aren't modules aren't claimed: there is no VITALIS or CHRONICLE module.
  assert.ok(!/VITALIS|CHRONICLE/.test(JSON.stringify(Object.values(HOME))));
});

test("Echo and Focus Mode appear only where the build offers them, with the honest state of things", () => {
  assert.deepEqual(signatureOffer("on", "on"), { echo: true, focus: true });
  assert.deepEqual(signatureOffer("demo", "demo"), { echo: true, focus: true });
  assert.deepEqual(signatureOffer("off", "on"), { echo: false, focus: true });
  assert.deepEqual(signatureOffer("off", "off"), { echo: false, focus: false });
  // The build switches read exactly as the app reads them, a typo failing closed.
  for (const raw of ["on", "demo", "off", "", undefined, "ON", "true", "disabled"]) {
    assert.equal(signatureOffer(raw, "off").echo, echoRollout(raw) !== "off", `Echo, ${raw}`);
    assert.equal(signatureOffer("off", raw).focus, focusRollout(raw) !== "off", `Focus, ${raw}`);
  }
  const none = { echo: false, focus: false };
  assert.ok(!offered("echo", none) && !offered("focus", none) && offered("journal", none));
  assert.deepEqual(offeredNames({ echo: true, focus: true }), ["Echo", "Focus Mode"]);
  assert.deepEqual(offeredNames(none), []);
  assert.deepEqual(homeFeatureList(none), FEATURE_LIST);
  assert.deepEqual(homeFeatureList({ echo: true, focus: true }), [SIGNATURE_FEATURE_LIST.echo, SIGNATURE_FEATURE_LIST.focus, ...FEATURE_LIST]);
  assert.deepEqual(homeFeatureList({ echo: false, focus: true }), [SIGNATURE_FEATURE_LIST.focus, ...FEATURE_LIST]);
  // Every place that names them asks first.
  const section = src(...HOME_DIR, "signature-features.tsx");
  assert.match(section, /if \(!names\.length\) return null;/);
  assert.match(section, /\{offer\.echo && <EchoFeature \/>\}/);
  assert.match(section, /\{offer\.focus && <FocusFeature \/>\}/);
  assert.match(src(...HOME_DIR, "connected-system.tsx"), /s\.modules\.filter\(\(m\) => offered\(m\.feature, offer\)\)/);
  assert.match(src("app", "(marketing)", "page.tsx"), /softwareApplication\(homeFeatureList\(\)\)/);
  // Switched on in stages, and in the demo: said under them, for one tool or both.
  assert.match(SIGNATURE.availability(["Echo", "Focus Mode"]), /^The team is switching Echo and Focus Mode on for accounts in stages, so they may not be on for yours yet\. Both are ready to try in the interactive demo\.$/);
  assert.match(SIGNATURE.availability(["Focus Mode"]), /so it may not be on for yours yet\. It is ready to try/);
  // Nothing of Echo or Focus Mode runs on the page: no provider, engine, microphone or speech model.
  for (const f of ["signature-features.tsx", "signature.ts"]) {
    assert.doesNotMatch(src(...HOME_DIR, f), /getUserMedia|echo-provider|focus-provider|lib\/focus\/engine|echo-runtime|"use client"/, f);
  }
  // The sentence beside Echo's screenshot is the one the screenshot was taken with.
  const script = readFileSync(join(root, "scripts", "seo-screenshots.ts"), "utf8");
  assert.equal(/const ECHO_WORDS = "([^"]+)";/.exec(script)?.[1], ECHO_FEATURE.example);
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
  const ids = new Set(["film", "new-in-2", "echo", "focus-mode", "features", "explore", "demo", "faq", "start", "top", "connected", "meet-the-creator", "trust", "updates", "resources", "reviews"]);
  const links = contentLinks();
  assert.ok(links.length >= 30, `${links.length} links found`);
  for (const href of links) {
    if (/^https:\/\//.test(href)) continue;
    const [path, hash] = href.split("#");
    if (!path) assert.ok(ids.has(hash), `${href}: no such section on the home page`);
    else assert.ok(paths.has(path), `${href}: no such page`);
  }
  assert.ok(links.includes(PHILOSOPHY.guide.href), "the guide to tracking a preparation is still linked");
  // Sections that links point at really carry those ids.
  const all = Object.values(COMPONENT).map(([, p]) => src(...p)).join("\n");
  for (const id of ["film", "new-in-2", "echo", "focus-mode", "features", "explore", "demo", "faq", "start", "top", "meet-the-creator"]) assert.match(all, new RegExp(`id="${id}"`), `#${id}`);
});

test("every screenshot exists; every crop is inside its picture, has its own alt, and on a phone stops above the dock", () => {
  const used = new Set<keyof typeof SHOTS>(["echoMobile", "focusMobile", ...EXPLORER_PANELS.flatMap((p) => [p.shot, p.phoneShot])]);
  for (const v of Object.values(VISUALS)) [v.wide, v.narrow].forEach((r) => used.add(r.shot));
  for (const key of used) assert.ok(existsSync(publicFile(SHOTS[key].src)), `${key}: ${SHOTS[key].src}`);
  for (const key of Object.keys(SHOTS) as (keyof typeof SHOTS)[]) {
    assert.ok(existsSync(publicFile(SHOTS[key].src)), `${key}: ${SHOTS[key].src}`);
    assert.ok(SHOTS[key].alt.length >= 60 && SHOTS[key].alt.length <= 260, `${key}: alt is ${SHOTS[key].alt.length} characters`);
    assert.equal(key.endsWith("Mobile"), SHOTS[key].width === 585, `${key}: a phone shot is 585 wide, and only a phone shot`);
  }
  assert.equal(new Set(Object.values(SHOTS).map((s) => s.alt)).size, Object.keys(SHOTS).length, "every screenshot has its own alt");
  // The computer's Echo and Focus dialogs are gone: the page shows both on a phone.
  for (const gone of ["/product/echo.webp", "/product/focus.webp"]) assert.ok(!existsSync(publicFile(gone)), gone);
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

test("the film is YouTube's, and nothing is asked of YouTube until play is pressed", () => {
  // YouTube's own facts, and the copy of its thumbnail this site serves.
  assert.match(FILM.id, /^[A-Za-z0-9_-]{11}$/);
  assert.equal(FILM.watchUrl, `https://www.youtube.com/watch?v=${FILM.id}`);
  assert.equal(FILM.embedUrl, `${EMBED_ORIGIN}/embed/${FILM.id}`);
  assert.equal(EMBED_ORIGIN, "https://www.youtube-nocookie.com", "the privacy-enhanced player");
  assert.ok(existsSync(publicFile(FILM.thumbnail.src)), FILM.thumbnail.src);
  assert.deepEqual([filmLength(), filmDuration(), filmDuration(58), filmDuration(120)], ["2:01", "PT2M1S", "PT58S", "PT2M"]);
  assert.deepEqual([filmSpokenLength(), filmSpokenLength(60), filmSpokenLength(58)], ["2 minutes 1 second", "1 minute", "58 seconds"]);
  // The play button's name starts with its visible words, then says which film, how long, and where it plays from.
  assert.match(src(...HOME_DIR, "film-facade.tsx"), /aria-label=\{`\$\{text\.playLabel\}: \$\{text\.name\}, \$\{filmSpokenLength\(\)\}\. It plays from YouTube\.`\}/);
  const player = embedUrl({ id: FILM.id, start: 0, short: false }, "https://itsdoordie.site", { autoplay: true });
  assert.ok(player.startsWith(`${FILM.embedUrl}?`), player);

  const facade = src(...HOME_DIR, "film-facade.tsx");
  const jsx = facade.slice(facade.indexOf("  return ("));
  // Before the press: a button. The player's frame, and its request to start, only after it.
  assert.ok(jsx.indexOf('{stage === "poster" && (') < jsx.indexOf("<button"));
  assert.equal(facade.match(/<iframe/g)?.length, 1);
  assert.ok(jsx.indexOf("{showFrame && (") < jsx.indexOf("<iframe"), "the frame exists only once play is pressed");
  assert.equal(facade.match(/autoplay: true/g)?.length, 1);
  assert.ok(jsx.indexOf("autoplay: true") > jsx.indexOf("{showFrame && ("));
  // The code, without its comments (which say what isn't done).
  const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(code(facade), /autoPlay|preconnect|dns-prefetch|i\.ytimg\.com/);
  // The IFrame API is fetched by the effect that waits for the press.
  assert.match(facade, /useEffect\(\(\) => \{\n    if \(attempt === 0\) return;[\s\S]*?loadPlayerApi\(\)/);
  assert.equal(facade.match(/loadPlayerApi\(\)/g)?.length, 1);
  assert.match(facade, /sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"/);
  assert.match(facade, /referrerPolicy="strict-origin-when-cross-origin"/);
  // No listener outside the film can start it.
  assert.doesNotMatch(facade, /window\.addEventListener/);
  for (const m of facade.matchAll(/document\.addEventListener\("([a-z]+)"/g)) assert.equal(m[1], "visibilitychange");
  // The opening asks nothing of YouTube either: no hint, no script, no picture from it.
  const hero = src(...HOME_DIR, "hero.tsx");
  assert.doesNotMatch(code(hero), /preconnect|dns-prefetch|youtube\.com|ytimg/);
  assert.match(hero, /<noscript>\s*<a href=\{FILM\.watchUrl\}/, "without JavaScript, a link to the film");
  // One video on the page, and none of the old one left.
  const pageSources = Object.values(COMPONENT).map(([, p]) => src(...p)).join("\n");
  assert.equal(pageSources.match(/<FilmFacade/g)?.length, 1);
  assert.doesNotMatch(pageSources, /<video[\s>]/);
  for (const gone of ["doordie-film.mp4", "doordie-film-720.mp4", "doordie-film-poster.jpg", "doordie-film.vtt"]) {
    assert.ok(!existsSync(publicFile(`/media/${gone}`)), gone);
  }
  // The site's policy already lets the player and its API in, and nothing wider.
  const config = readFileSync(join(root, "next.config.mjs"), "utf8");
  assert.match(config, /const youtubePlayer = "https:\/\/www\.youtube-nocookie\.com";/);
  assert.match(config, /"frame-src": .*\byoutubePlayer\b/);
  assert.match(config, /"script-src": .*\byoutubeApi\b/);
  // And the privacy policy says what pressing play connects to.
  assert.match(src("app", "(marketing)", "privacy-policy", "page.tsx"), /<h3 id="videos">Videos from YouTube<\/h3>[\s\S]*?Nothing loads from YouTube until you press play/);
});

test("the film's frame: 960, 880, 800 and 680px at most, the full width on a phone, never sized by the screen's height", () => {
  const css = src(...HOME_DIR, "home.module.css");
  const frame = [...css.matchAll(/\.filmFrame\s*\{([^}]*)\}/g)].map((m) => m[1]).join("\n");
  const widths = [...frame.matchAll(/max-width:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
  assert.deepEqual(widths, [680, 800, 880, 960]);
  assert.match(frame, /aspect-ratio:\s*16 \/ 9/);
  assert.ok(!/vh|svh|dvh/.test(frame), "no height units");
  // The thumbnail's sizes follow the frame's widths.
  assert.match(src(...HOME_DIR, "hero.tsx"), /\(min-width: 1800px\) 960px, \(min-width: 1280px\) 880px, \(min-width: 1024px\) 800px, \(min-width: 768px\) 680px/);
});

test("structured data: the product's feature list and the film, as YouTube has it", () => {
  assert.deepEqual(softwareApplication(FEATURE_LIST).featureList, FEATURE_LIST);
  assert.equal(softwareApplication(FEATURE_LIST).softwareVersion, "2.0");
  const film = filmVideo() as Record<string, unknown>;
  assert.equal(film["@type"], "VideoObject");
  assert.equal(film.name, FILM.title);
  assert.equal(film.duration, "PT2M1S");
  assert.equal(film.uploadDate, FILM.uploadDate);
  assert.equal(film.embedUrl, FILM.embedUrl);
  assert.deepEqual(film.thumbnailUrl, [absoluteUrl(FILM.thumbnail.src)]);
  assert.ok(!("contentUrl" in film) && !("caption" in film), "no file and no captions of our own: the film is YouTube's");
});

test("questions and trust: no question twice, and no absolute promises or invented numbers", () => {
  const qs = FAQ_GROUPS.flatMap((g) => g.items.map((i) => i.q));
  assert.equal(qs.length, 14);
  assert.equal(new Set(qs).size, qs.length);
  const words = JSON.stringify(Object.values(HOME)) + SIGNATURE.availability(["Echo", "Focus Mode"]);
  for (const [pattern, what] of [
    [/100% (secure|safe|private)|\bguarantee|never lose|unhackable|bank-grade|military-grade|completely secure|zero downtime/i, "an absolute promise"],
    [/\b\d[\d,]*\+?\s*(students|aspirants|users|reviews)\b/i, "a count of people"],
    [/available (to|for) (everyone|all)|for every account|on for everyone/i, "Echo or Focus Mode as on for everyone"],
  ] as const) {
    assert.ok(!pattern.test(words), `the home page's words contain ${what}`);
  }
});
