import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CONTEXT, releaseFingerprint, resolveRelease, validateCatalog } from "@/lib/discover/catalog";
import { fingerprint } from "@/lib/discover/fingerprint";
import { contextWith } from "@/lib/discover/definitions";
import { checkPackage, describeIssue, jsonProblems, packageOf, readPackage } from "@/lib/discover/package";
import { MAX_PACKAGE_BYTES, PACKAGE_FORMAT } from "@/lib/discover/package-format";
import { preparationKit, registriesMarkdown, specificationMarkdown } from "@/lib/discover/package-kit";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import { DESTINATIONS } from "@/lib/discover/destinations";
import { DEMONSTRATIONS } from "@/lib/discover/demonstrations";
import type { DiscoverRelease } from "@/lib/discover/schema";
import { contentFingerprint, currentRequirement, readSnapshot, snapshotRelease } from "@/lib/discover/snapshot";
import { normaliseWorking, planPublication, previewViews, type StudioRow } from "@/lib/discover/studio-check";
import { publicViewOf } from "@/lib/discover/public-view";
import { TEXT_LIMITS, WALKTHROUGH_IDS } from "@/lib/discover/validate";
import { discoverView, runningInventory } from "@/lib/discover/view";
import example from "@/lib/discover/packages/the-next-evolution.discover.json";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER ONE — the release package
   A package describes improvements this version's code doesn't know,
   and becomes a release without a code change: checked at the trust
   boundary (structure, prototype keys, sizes, allowlists, the
   release's own pull requests, published ranges), adjusted only in
   ways it says, frozen into a snapshot that renders with no code
   inventory entry, and exported again as a complete package. The
   releases made before it keep their exact fingerprints.
   ════════════════════════════════════════════════════════════════ */

const TNC_PUBLISHED: { key: string; slug: string; status: "draft" | "review" | "published" | "archived"; firstPr: number; lastPr: number }[] = [{ key: "the-next-chapter", slug: "the-next-chapter", status: "published", firstPr: 86, lastPr: 111 }];
const clone = <T>(v: T): T => structuredClone(v);
const pkg = () => clone(example) as unknown as { format: string; formatVersion: number; release: DiscoverRelease & Record<string, unknown> };
const row = (over: Partial<StudioRow> = {}): StudioRow => ({ status: "review", workingState: "review", version: 3, currentRevision: null, announceRevision: null, publishedAt: null, ...over });
const blockingOf = (raw: unknown, others = TNC_PUBLISHED) => checkPackage(raw, { others }).report.issues;

test("the example package becomes a valid draft with no code inventory entry for its improvements", () => {
  const { report, release } = checkPackage(example, { others: TNC_PUBLISHED });
  assert.equal(report.ok, true, JSON.stringify(report.issues.slice(0, 3)));
  assert.ok(release);
  for (const f of release!.definitions!.features) assert.ok(!DEFAULT_CONTEXT.inventory.some((x) => x.id === f.id), `${f.id} is in the code inventory`);
  const s = report.summary!;
  assert.equal(s.kind, "package");
  assert.equal(s.chapters.length, 4);
  assert.deepEqual([s.improvements.total, s.improvements.described, s.notes.total], [4, 4, 2]);
  assert.equal(s.announcement.announced, true);
  assert.deepEqual(s.sources.supplied, [112, 113, 114], "pull requests beyond this version's audit are supplied, not verified");
  assert.equal(report.notices.length, 0);
  // Without The Next Chapter published, it can't follow it.
  assert.ok(blockingOf(example, []).some((i) => i.path === "release.previousReleaseId" && i.fix?.kind === "remove"));
});

test("package-defined improvements are frozen into the snapshot and shown as the running app allows", () => {
  const release = checkPackage(example, { others: TNC_PUBLISHED }).release!;
  const snap = snapshotRelease(release);
  const goals = snap.features["ascend-goal-spaces"];
  assert.equal(goals.origin, "package");
  assert.equal(goals.name, "Short Term Goals, one view at a time");
  assert.equal(goals.steps?.length, 4);
  assert.deepEqual(goals.prs, [112]);
  assert.deepEqual(snap.notes.map((n) => n.id), ["password-change-busy", "whats-new-within-reach"]);
  // Read back from the database, the snapshot is the same (origin and steps survive the strict reader).
  const back = readSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.ok(back);
  assert.equal(back!.features["ascend-goal-spaces"].origin, "package");
  assert.equal(contentFingerprint(back!), contentFingerprint({ ...snap, release: back!.release }), "the reader keeps every word");
  // The running inventory doesn't know it: its own frozen requirement stands (not "retired").
  const views = previewViews(snap);
  const chapter = Object.values(views).find((v) => v.kind === "chapter" && v.chapter.id === "goals-with-room");
  assert.ok(chapter && chapter.kind === "chapter");
  if (chapter && chapter.kind === "chapter") {
    assert.deepEqual(chapter.chapter.features[0].availability, { kind: "feature", feature: "goals" });
    assert.equal(chapter.chapter.demos.length, 0, "no sample: steps instead");
    assert.equal(chapter.chapter.features[0].steps?.length, 4);
  }
  const rhythm = discoverView({ kind: "chapter", release: release.id, chapter: "your-daily-rhythm" }, { releases: [snap], inventory: runningInventory() });
  assert.ok(rhythm && rhythm.kind === "chapter" && rhythm.chapter.demos.includes("intent-habit"), "a registered sample a package names is offered");
  // The public page shows its public-safe improvements.
  assert.equal(publicViewOf(snap)?.chapters.length, 4);
  // A requirement a package may not declare reads as retired, whatever the snapshot says.
  assert.deepEqual(currentRequirement("x", { kind: "permission", permission: "releases.manage" }, runningInventory(), "package"), { kind: "archived" });
  // Once the code describes the same id, the code's requirement wins.
  const code = new Map([["ascend-goal-spaces", { status: "shipped" as const, availability: { kind: "background" as const } }]]);
  assert.deepEqual(currentRequirement("ascend-goal-spaces", goals.availability, code, "package"), { kind: "background" });
});

test("what students read is what was previewed: the same fingerprint from the package to publication", () => {
  const release = checkPackage(example, { others: TNC_PUBLISHED }).release!;
  const working = normaliseWorking(release, { currentRevision: null, announceRevision: null });
  assert.deepEqual(working.announcement.invitation, release.announcement.invitation, "the working copy keeps the announcement's words");
  const preview = contentFingerprint(snapshotRelease(working));
  const plan = planPublication({ row: row(), working, current: null, request: { kind: "release", fingerprint: preview, expectedVersion: 3, confirm: "the next evolution" }, others: TNC_PUBLISHED, self: release.id, now: "2026-12-05T05:00:00.000Z" });
  assert.ok(plan.ok, plan.ok ? "" : plan.reason);
  if (plan.ok) {
    assert.equal(plan.value.fingerprint, preview);
    assert.equal(plan.value.manifest.announcement.invitation, undefined, "the published revision keeps the policy, not the proposal");
    // Changing only the announcement's words never needs a new preview.
    const reworded = { ...working, announcement: { ...working.announcement, invitation: { ...working.announcement.invitation!, headline: "Something new." } } };
    assert.equal(contentFingerprint(snapshotRelease(reworded)), preview);
  }
});

test("releases made before Discover ONE keep their exact fingerprints and shapes", () => {
  assert.equal(validateCatalog().ok, true);
  const snap = snapshotRelease(THE_NEXT_CHAPTER);
  assert.ok(Object.values(snap.features).every((f) => f.origin === undefined && f.steps === undefined), "code features gain no keys");
  // The fingerprints main (4b642f8) computes for it, before Discover ONE: a published revision's stays valid.
  assert.equal(contentFingerprint(snap), "6c1b9d79a3316845");
  assert.equal(fingerprint(snap), "85a0c4d7fb933ec3");
  assert.equal(releaseFingerprint(THE_NEXT_CHAPTER), "72b8f20de636a1c1");
  assert.equal(contextWith(THE_NEXT_CHAPTER, DEFAULT_CONTEXT), DEFAULT_CONTEXT, "a release that defines nothing reads the code's context as it is");
  // A bare manifest is still accepted, as an import always was.
  const asManifest = checkPackage(clone(THE_NEXT_CHAPTER), { others: [] });
  assert.equal(asManifest.report.ok, true, JSON.stringify(asManifest.report.issues.slice(0, 2)));
  assert.equal(asManifest.report.summary?.kind, "manifest");
});

test("hostile JSON is refused before anything reads it: prototype keys, depth, size, parts", () => {
  const proto = JSON.parse('{"format":"doordie.discover-package","formatVersion":1,"release":{"__proto__":{"admin":true}}}');
  assert.match(blockingOf(proto)[0].message, /__proto__/);
  const ctor = pkg();
  Object.defineProperty(ctor.release.chapters[0], "constructor", { value: { prototype: {} }, enumerable: true });
  assert.match(blockingOf(ctor)[0].message, /constructor/);
  let deep: Record<string, unknown> = {};
  const top = deep;
  for (let i = 0; i < 40; i++) deep = deep.x = {} as Record<string, unknown>;
  assert.ok(jsonProblems({ release: top }).some((p) => /nested/.test(p)));
  const big = pkg();
  big.release.summary = "x".repeat(5000);
  assert.ok(blockingOf(big).some((i) => i.code === "json"), "an oversized string");
  const huge = pkg();
  huge.release.definitions!.features.forEach((f) => (f.detail = "A".repeat(590)));
  (huge.release as Record<string, unknown>).copy = Object.fromEntries(Array.from({ length: 110 }, (_, i) => [`x${i}`, { detail: "B".repeat(1900) }]));
  assert.ok(JSON.stringify(huge.release).length > MAX_PACKAGE_BYTES);
  assert.ok(blockingOf(huge).some((i) => i.code === "size"));
  assert.equal(readPackage([1, 2, 3]).ok, false);
  const unknownFormat = { ...pkg(), format: "something-else" };
  assert.match(blockingOf(unknownFormat)[0].message, /not a Discover package/);
  const future = { ...pkg(), formatVersion: 2 };
  assert.match(blockingOf(future)[0].message, /format version 2/);
  const extra = { ...pkg(), script: "alert(1)" };
  assert.match(blockingOf(extra)[0].message, /parts a Discover package doesn't have/);
});

test("executable content, unknown capabilities and unsafe addresses never become a release", () => {
  const cases: [string, (p: ReturnType<typeof pkg>) => void, RegExp][] = [
    ["markup", (p) => (p.release.definitions!.features[0].detail = "<script>alert(1)</script> Better habits."), /markup, a link or code/],
    ["a link in words", (p) => (p.release.chapters[0].introduced = "See https://evil.example for more."), /markup, a link or code/],
    ["javascript:", (p) => (p.release.definitions!.notes[0].detail = "Click javascript:alert(1) now."), /markup, a link or code/],
    ["an html key", (p) => ((p.release.chapters[0] as unknown as Record<string, unknown>).html = "<b>hi</b>"), /Not part of the schema/],
    ["a component key", (p) => ((p.release.definitions!.features[0] as unknown as Record<string, unknown>).component = "EvilWidget"), /Not part of the schema/],
    ["a URL as a destination", (p) => ((p.release.chapters[0].actions[0] as { destination: string }).destination = "https://evil.example"), /doesn't recognise/],
    ["an unknown action kind", (p) => ((p.release.chapters[0].actions[0] as unknown as Record<string, unknown>).kind = "script"), /Unknown kind of action/],
    ["a staff-only requirement", (p) => (p.release.definitions!.features[0].availability = { kind: "permission", permission: "releases.publish" }), /staff-only, unreleased or retired/],
    ["an unreleased requirement", (p) => (p.release.definitions!.features[0].availability = { kind: "unreleased", reason: "Later." }), /staff-only, unreleased or retired/],
    ["an administration category", (p) => ((p.release.definitions!.features[0] as { category: string }).category = "administration"), /described in code/],
    ["staff reach", (p) => ((p.release.definitions!.features[0] as { reach: string }).reach = "staff"), /Expected any, cloud, demo, public/],
    ["an absolute promise", (p) => (p.release.definitions!.features[0].benefit = "It is 100% reliable and never fails."), /promise the app can't keep/],
  ];
  for (const [name, change, message] of cases) {
    const p = pkg();
    change(p);
    const issues = blockingOf(p);
    assert.ok(issues.some((i) => message.test(i.message)), `${name}: ${JSON.stringify(issues.map((i) => i.message)).slice(0, 400)}`);
  }
});

test("duplicates, overlaps, excluded and invalid sources are refused", () => {
  const dup = pkg();
  dup.release.definitions!.features[1].id = dup.release.definitions!.features[0].id;
  assert.ok(blockingOf(dup).some((i) => /twice/.test(i.technical)));
  const collides = pkg();
  collides.release.definitions!.features[0].id = "intent-goals";
  assert.ok(blockingOf(collides).some((i) => /already has for another improvement/.test(i.message)));
  const overlap = pkg();
  overlap.release.source = { ...overlap.release.source, firstPr: 108, includedPrs: [108, 109, 110, 111, 112, 113, 114], excludedPrs: [] };
  const o = blockingOf(overlap);
  assert.ok(o.some((i) => /overlap "the-next-chapter"/.test(i.technical)), "a published range");
  assert.ok(o.some((i) => /#109 wasn't merged/.test(i.technical)), "a pull request the audit knows was never merged");
  const outside = pkg();
  outside.release.definitions!.features[0].sourcePrs = [110, 112];
  assert.ok(blockingOf(outside).some((i) => /#110 isn't one of this release's pull requests/.test(i.technical)));
  const paths = pkg();
  paths.release.definitions!.features[0].sourceFiles = ["../../etc/passwd"];
  assert.ok(blockingOf(paths).some((i) => /repository paths/.test(i.technical)));
  const commits = pkg();
  commits.release.definitions!.features[0].commits = ["not-a-commit"];
  assert.ok(blockingOf(commits).some((i) => /commits/.test(i.technical)));
  const sameId = blockingOf(pkg(), [...TNC_PUBLISHED, { key: "the-next-evolution", slug: "the-next-evolution", status: "draft", firstPr: 112, lastPr: 114 }]);
  assert.ok(sameId.some((i) => /already has a release "the-next-evolution"/.test(i.technical)), "a release Release Studio already has");
});

test("what this version can't draw is adjusted, and every adjustment is shown; a file never publishes anything", () => {
  const p = pkg();
  p.release.chapters[1].presentation = { layout: "matrix" as never, art: "galaxy" as never, motion: "frantic" as never };
  p.release.gallery![0].size = "giant" as never;
  (p.release.definitions!.features[1] as { visual: string }).visual = "before-after";
  p.release.chapters[2].demonstration = { id: "roadmap-builder", fallback: "explain" };
  (p.release as Record<string, unknown>).status = "published";
  (p.release as Record<string, unknown>).publishedAt = "2026-12-01T00:00:00Z";
  (p.release as Record<string, unknown>).revision = 4;
  const { report, release } = checkPackage(p, { others: TNC_PUBLISHED });
  assert.equal(report.ok, true, JSON.stringify(report.issues.slice(0, 2)));
  const notices = report.notices.map((n) => n.path);
  for (const path of ["release.chapters[1].presentation.layout", "release.chapters[1].presentation.art", "release.chapters[1].presentation.motion", "release.gallery[0].size", "release.definitions.features[1].visual", "release.chapters[2].demonstration", "release.status", "release.revision"]) {
    assert.ok(notices.includes(path), `no notice for ${path}`);
  }
  assert.equal(release!.status, "draft");
  assert.equal(release!.revision, 1);
  assert.equal(release!.publishedAt, undefined);
  assert.equal(release!.chapters[1].presentation.layout, "editorial");
  assert.equal(release!.chapters[2].demonstration, undefined);
  // An unknown sample on a button is a decision for the owner: remove the button (the list keeps its order).
  const b = pkg();
  b.release.chapters[0].actions.unshift({ kind: "demonstration", label: "Try it", demonstration: "nope" });
  const issue = blockingOf(b).find((i) => i.code === "demonstration");
  assert.equal(issue?.fix?.kind, "remove");
  assert.equal(issue?.fix && "removePath" in issue.fix ? issue.fix.removePath : null, "release.chapters[0].actions[0]");
});

test("problems are said in the owner's words, with a fix that doesn't need the file", () => {
  const p = pkg();
  (p.release.chapters[2].actions[0] as { destination: string }).destination = "roadmap-v3";
  const issue = blockingOf(p).find((i) => i.code === "destination")!;
  assert.match(issue.message, /The \u201cOpen the Roadmap\u201d button in \u201cPlans in Four Steps\u201d leads to a place this version of DoOrDie doesn't recognise \(\u201croadmap-v3\u201d\)/);
  assert.ok(issue.fix?.kind === "choose" && issue.fix.options.some((o) => o.value === "roadmap"));
  assert.match(issue.technical, /release\.chapters\[2\]\.actions\[0\]\.destination/);
  const long = pkg();
  long.release.title = "A".repeat(TEXT_LIMITS.title + 5);
  const t = blockingOf(long).find((i) => i.path === "release.title")!;
  assert.match(t.message, /65 characters; the most is 60/);
  assert.ok(t.fix?.kind === "text" && t.fix.max === TEXT_LIMITS.title);
  const plain = describeIssue({ path: "release.definitions.features[0].summary", code: "text", message: "Empty." }, pkg().release);
  assert.match(plain.message, /The improvement \u201cMy Habits, with a rhythm you can see\u201d: the summary/);
});

test("a release exported as a package imports again as a new draft, with everything it describes and nothing published", () => {
  const release = checkPackage(example, { others: TNC_PUBLISHED }).release!;
  const working = { ...normaliseWorking(release, { currentRevision: 2, announceRevision: 1 }), announcement: { ...release.announcement, enabled: true, announceRevision: 1, popupCampaignId: "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b" } } as DiscoverRelease;
  const exported = packageOf(working, { by: "Release Studio backup", at: "2026-12-05T05:00:00.000Z", backup: { exportedAt: "2026-12-05T05:00:00.000Z", publication: { status: "published", currentRevision: 2, publishedAt: "2026-12-05T04:00:00.000Z", revisedAt: null, archivedAt: null }, announcement: { campaignId: "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b", name: "x", status: "published", state: "live" }, revision: null } });
  assert.equal((exported as { format: string }).format, PACKAGE_FORMAT);
  const back = JSON.parse(JSON.stringify(exported));
  const { report, release: again } = checkPackage(back, { others: TNC_PUBLISHED });
  assert.equal(report.ok, true, JSON.stringify(report.issues.slice(0, 2)));
  assert.ok(report.notices.some((n) => n.path === "package.backup"), "says the backup part isn't imported");
  assert.equal(again!.status, "draft");
  assert.equal(again!.revision, 1);
  assert.equal(again!.announcement.popupCampaignId, undefined, "no campaign comes with it");
  assert.deepEqual(again!.definitions, release.definitions, "every improvement and note it describes");
  assert.deepEqual(again!.announcement.invitation, release.announcement.invitation);
  assert.equal(contentFingerprint(snapshotRelease(again!)), contentFingerprint(snapshotRelease(normaliseWorking(release, { currentRevision: null, announceRevision: null }))), "the same release students would read");
});

test("the preparation kit is built from this version's own allowlists, and its example passes", () => {
  const spec = specificationMarkdown();
  assert.match(spec, new RegExp(`at most ${TEXT_LIMITS.title} characters`));
  assert.match(spec, /doordie\.discover-package/);
  const reg = registriesMarkdown();
  for (const id of Object.keys(DESTINATIONS)) assert.ok(reg.includes(`\`${id}\``), `destination ${id}`);
  for (const d of DEMONSTRATIONS) assert.ok(reg.includes(`\`${d.id}\``), `sample ${d.id}`);
  for (const w of WALKTHROUGH_IDS) assert.ok(reg.includes(`\`${w}\``), `walkthrough ${w}`);
  const kit = preparationKit({ releases: [{ key: "the-next-chapter", status: "published", firstPr: 86, lastPr: 111 }] });
  for (let n = 1; n <= 17; n++) assert.match(kit.instructions, new RegExp(`^${n}\\. `, "m"), `step ${n}`);
  assert.match(kit.instructions, /Read the merged code itself/);
  assert.match(kit.instructions, /describe only what the merged code does/);
  assert.doesNotMatch(JSON.stringify(kit), /service_role|SUPABASE|secret|password=/i, "nothing private");
  assert.equal(checkPackage(kit.example.package, { others: TNC_PUBLISHED }).report.ok, true);
  // The docs' copy of the example is the same file.
  const docs = JSON.parse(readFileSync(join(process.cwd(), "docs/discover-one/examples/the-next-evolution.discover.json"), "utf8"));
  assert.deepEqual(docs, example);
});

test("the resolved release reads package words, with the release's own words over them", () => {
  const release = checkPackage(example, { others: TNC_PUBLISHED }).release!;
  const edited: DiscoverRelease = { ...release, copy: { "mobile-settings": { name: "Settings, made for phones" } } };
  const resolved = resolveRelease(edited);
  const f = resolved.chapters[3].features[0];
  assert.equal(f.name, "Settings, made for phones");
  assert.equal(f.origin, "package");
  assert.equal(f.summary, release.definitions!.features[3].summary);
});
