import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveDiscoverMode } from "../scripts/discover-mode.mjs";
import { RELEASE_CATALOG, validateCatalog } from "@/lib/discover/catalog";
import { demonstration } from "@/lib/discover/demonstrations";
import { EVIDENCE_PAIRS, PHONE_EVIDENCE } from "@/lib/discover/evidence";
import { discoverPaths, parseDiscoverPath } from "@/lib/discover/integration";
import { discoverMode } from "@/lib/discover/mode";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import type { DiscoverRelease } from "@/lib/discover/schema";
import { catalogSnapshots, chapterDemos, chapterEvidence, discoverView as viewOf, previewLatest } from "@/lib/discover/view";
import type { DiscoverRoute } from "@/lib/discover/integration";

/** The owner's preview: pages built from the catalog's drafts, as the route builds them where Discover is "preview". */
const discoverView = (route: DiscoverRoute) => viewOf(route, { releases: catalogSnapshots() });

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the workspace (Phase 02, built from snapshots since Phase 03)
   Where it exists (never in production), which addresses it answers
   (each one a page, everything else a 404), what each page is built
   from, and that every sample a chapter offers is one the workspace
   can run. The browser side is held by source in
   tests/discover-demonstrations.test.ts and by running it in
   tests/e2e/discover.e2e.mjs.
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();

test("the build switch: a preview on Vercel Previews, locally and in the tests; live only where it is set; production off unless the owner sets live", () => {
  // Production: off when nothing is set (as it is today), live only when the owner sets exactly "live".
  assert.deepEqual(resolveDiscoverMode(undefined, "production"), { mode: "off", warning: null });
  assert.deepEqual(resolveDiscoverMode("", "production"), { mode: "off", warning: null });
  assert.deepEqual(resolveDiscoverMode("live", "production"), { mode: "live", warning: null });
  // The owner's preview (the code catalog's draft) never reaches production.
  assert.equal(resolveDiscoverMode("preview", "production").mode, "off");
  assert.match(resolveDiscoverMode("preview", "production").warning ?? "", /ignored in production/);
  assert.equal(resolveDiscoverMode("LIVE", "production").mode, "off");
  assert.deepEqual(resolveDiscoverMode("live", "preview"), { mode: "live", warning: null });
  assert.deepEqual(resolveDiscoverMode("live", undefined), { mode: "live", warning: null });
  assert.deepEqual(resolveDiscoverMode("off", "production"), { mode: "off", warning: null });
  assert.deepEqual(resolveDiscoverMode(undefined, "preview"), { mode: "preview", warning: null });
  assert.deepEqual(resolveDiscoverMode(undefined, undefined), { mode: "preview", warning: null });
  assert.deepEqual(resolveDiscoverMode("", "development"), { mode: "preview", warning: null });
  assert.deepEqual(resolveDiscoverMode("off", "preview"), { mode: "off", warning: null });
  // A typo fails closed, with a warning.
  const typo = resolveDiscoverMode("Preview", "preview");
  assert.equal(typo.mode, "off");
  assert.match(typo.warning ?? "", /isn't "preview", "live" or "off"/);
  // The app reads only the resolved value, and anything but "preview" or "live" is off.
  assert.equal(discoverMode("preview"), "preview");
  assert.equal(discoverMode("live"), "live");
  for (const v of [undefined, "", "off", "on", "PREVIEW", "LIVE", "true"]) assert.equal(discoverMode(v), "off");
});

test("the build resolves the switch once, in next.config.mjs, and hands the app only the result", () => {
  const config = readFileSync(join(root, "next.config.mjs"), "utf8");
  assert.match(config, /resolveDiscoverMode\(process\.env\.NEXT_PUBLIC_DISCOVER_MODE, process\.env\.VERCEL_ENV\)/);
  assert.match(config, /NEXT_PUBLIC_DISCOVER_MODE: discoverMode/);
});

test("every address the workspace builds is a page, and its words come from the catalog", () => {
  const paths = discoverPaths(RELEASE_CATALOG);
  const release = THE_NEXT_CHAPTER;
  // The latest, History, then per release its overview, All changes, the closing and each chapter.
  assert.equal(paths.length, 2 + 3 + release.chapters.length);
  for (const p of paths) {
    const parsed = parseDiscoverPath(`/discover/${p.join("/")}`);
    assert.ok(parsed, `/discover/${p.join("/")} parses`);
    const view = discoverView(parsed!.route);
    assert.ok(view, `/discover/${p.join("/")} has a page`);
    // What the server hands the browser survives serialisation unchanged.
    assert.deepEqual(JSON.parse(JSON.stringify(view)), view);
  }
  assert.equal(discoverView({ kind: "release", release: "no-such-release" }), null);
  assert.equal(discoverView({ kind: "chapter", release: release.id, chapter: "no-such-chapter" }), null);
  // Words that are addresses of their own never parse as a chapter or a release.
  assert.deepEqual(parseDiscoverPath("/discover/history")?.route, { kind: "history" });
  assert.equal(parseDiscoverPath("/discover/history/anything"), null);
  assert.deepEqual(parseDiscoverPath(`/discover/${release.id}/complete`)?.route, { kind: "complete", release: release.id });
  assert.deepEqual(parseDiscoverPath(`/discover/${release.id}/all-changes`)?.route, { kind: "all-changes", release: release.id });
});

test("a page carries only its own words: no catalog, no inventory entries it doesn't show", () => {
  const overview = discoverView({ kind: "latest" });
  assert.equal(overview?.kind, "overview");
  const text = JSON.stringify(overview);
  assert.ok(!text.includes("sourceFiles"), "no source files");
  assert.ok(!text.includes(release().source.baseCommit), "no audit commits");
  const chapter = discoverView({ kind: "chapter", release: release().id, chapter: "a-stronger-foundation" });
  assert.ok(JSON.stringify(chapter).length < 20_000);
});

const release = () => THE_NEXT_CHAPTER;

test("until a release is published, the newest in the catalog is the preview's latest, and History marks it", () => {
  assert.equal(previewLatest()?.id, THE_NEXT_CHAPTER.id);
  const published: DiscoverRelease = { ...structuredClone(THE_NEXT_CHAPTER), id: "older", slug: "older", status: "published", publishedAt: "2026-01-01T00:00:00.000Z", source: { ...THE_NEXT_CHAPTER.source, firstPr: 1, lastPr: 2 } };
  assert.equal(previewLatest([THE_NEXT_CHAPTER, published])?.id, "older", "a published release is the latest once there is one");
  const history = discoverView({ kind: "history" });
  assert.equal(history?.kind, "history");
  if (history?.kind !== "history") return;
  assert.deepEqual(
    history.releases.map((r) => [r.id, r.status]),
    [[THE_NEXT_CHAPTER.id, "draft"]],
  );
});

test("each chapter offers its features' samples, leads first, never another chapter's own, and only ones the workspace runs", () => {
  const stage = readFileSync(join(root, "src/components/discover/demo-stage.tsx"), "utf8");
  const staged = new Set([...stage.matchAll(/^\s*"([a-z0-9-]+)": \(\) => import\("\.\/demos\//gm)].map((m) => m[1]));
  for (const id of staged) assert.ok(demonstration(id), `the stage runs ${id}, which isn't registered`);
  const own = new Map(THE_NEXT_CHAPTER.chapters.filter((c) => c.demonstration).map((c) => [c.demonstration!.id, c.id]));
  const offered: Record<string, string[]> = {};
  for (const c of THE_NEXT_CHAPTER.chapters) {
    const view = discoverView({ kind: "chapter", release: THE_NEXT_CHAPTER.id, chapter: c.id });
    assert.equal(view?.kind, "chapter");
    if (view?.kind !== "chapter") continue;
    offered[c.id] = view.chapter.demos;
    for (const id of view.chapter.demos) {
      assert.ok(staged.has(id), `${c.id} offers ${id}, which the workspace can't run`);
      const owner = own.get(id);
      assert.ok(!owner || owner === c.id, `${c.id} offers ${owner}'s own sample`);
    }
    if (c.demonstration) assert.ok(view.chapter.demos.includes(c.demonstration.id), `${c.id} offers its own sample`);
    assert.deepEqual(chapterDemos(view.chapter as never, THE_NEXT_CHAPTER), view.chapter.demos);
  }
  // Intelligent Preparation: Echo, Focus and INTENT's goal and habit.
  assert.deepEqual(offered["intelligent-preparation"], ["echo-instruction-to-proposal", "focus-session-preview", "intent-goal", "intent-habit"]);
  assert.deepEqual(offered["effortless-navigation"], ["dock-interaction"]);
  assert.deepEqual(offered["beauty-in-every-detail"], ["appearance-preview", "fluid-loaders"]);
  assert.deepEqual(offered["a-stronger-foundation"], []);
});

test("before and after only from the repository's evidence, on the chapters whose features it shows", () => {
  for (const c of THE_NEXT_CHAPTER.chapters) {
    const view = discoverView({ kind: "chapter", release: THE_NEXT_CHAPTER.id, chapter: c.id });
    if (view?.kind !== "chapter") continue;
    const features = new Set(c.features.map((f) => f.feature));
    for (const p of view.chapter.evidence) {
      assert.ok(features.has(p.feature), `${c.id} shows ${p.id}, for a feature it doesn't have`);
      assert.ok(EVIDENCE_PAIRS.includes(p));
    }
    assert.deepEqual(view.chapter.evidence, c.evidence === false ? [] : chapterEvidence(view.chapter));
  }
  for (const img of [...EVIDENCE_PAIRS.flatMap((p) => [p.before, p.after]), ...PHONE_EVIDENCE]) {
    assert.ok(existsSync(join(root, "public", img.src)), `${img.src} is in public/`);
    assert.ok(existsSync(join(root, img.source)), `${img.src}'s source ${img.source} is in the repository`);
  }
});

test("addresses of their own can't be a release's or a chapter's id, and the gallery is checked like the rest", () => {
  const issuesOf = (r: DiscoverRelease) => validateCatalog([r]).issues.map((i) => `${i.path.replace(/^catalog\[0\]\./, "")}: ${i.code}`);
  const base = () => structuredClone(THE_NEXT_CHAPTER) as DiscoverRelease;
  assert.deepEqual(issuesOf(base()), []);

  const history = base();
  history.id = "history";
  assert.ok(issuesOf(history).includes("release.id: id"));
  const complete = base();
  complete.chapters[1].id = "complete";
  assert.ok(issuesOf(complete).some((i) => /^release\.chapters\[1\]\.id: id$/.test(i)));
  const allChanges = base();
  allChanges.chapters[2].id = "all-changes";
  assert.ok(issuesOf(allChanges).some((i) => /^release\.chapters\[2\]\.id: id$/.test(i)));

  const art = base();
  (art.gallery![0] as { art: string }).art = "video";
  assert.ok(issuesOf(art).includes("release.gallery[0].art: shape"));
  const elsewhere = base();
  elsewhere.gallery![0].chapter = "a-growing-doordie";
  assert.ok(issuesOf(elsewhere).includes("release.gallery[0].feature: reference"));
  const twice = base();
  twice.gallery![1].id = twice.gallery![0].id;
  assert.ok(issuesOf(twice).includes("release.gallery[1].id: duplicate"));
  const html = base();
  html.gallery![0].headline = "<b>Your words</b>";
  assert.ok(issuesOf(html).some((i) => i.startsWith("release.gallery[0].headline")));
  const extra = base();
  (extra.gallery![0] as unknown as Record<string, unknown>).image = "/x.png";
  assert.ok(issuesOf(extra).some((i) => i.startsWith("release.gallery[0]")));
});

test("the exhibits say what the brief asks, in the release's own words", () => {
  const byLabel = new Map(THE_NEXT_CHAPTER.gallery!.map((x) => [x.id, x.headline]));
  assert.deepEqual(Object.fromEntries(byLabel), {
    echo: "Your words become progress.",
    focus: "Make time for what matters.",
    intent: "Think it. Create it. Achieve it.",
    solace: "A little space for yourself.",
    flow: "Everything feels simpler.",
    dock: "Everything within reach.",
    crimson: "A new expression of preparation.",
    fluid: "Even the smallest moments matter.",
    guidance: "Never wonder where to begin.",
    trust: "Built with care, beyond what you see.",
  });
  // Trust is said with care: no absolute promise.
  const trust = THE_NEXT_CHAPTER.gallery!.find((x) => x.id === "trust")!;
  assert.doesNotMatch(`${trust.headline} ${trust.statement}`, /\b(never|always|guarantee|100%|completely|fully)\b/i);
});
