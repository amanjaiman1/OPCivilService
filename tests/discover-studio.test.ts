import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CONTEXT, RELEASE_CATALOG, resolveRelease } from "@/lib/discover/catalog";
import { campaignDecision } from "@/lib/discover/announcement";
import { publicViewOf, readPublicView } from "@/lib/discover/public-view";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import { ID_PATTERN, type DiscoverRelease } from "@/lib/discover/schema";
import { MAX_SNAPSHOT_BYTES, contentFingerprint, currentRequirement, readSnapshot, snapshotBytes, snapshotRelease, type ReleaseSnapshot } from "@/lib/discover/snapshot";
import {
  STUDIO_AUDIT_ACTIONS,
  STUDIO_AUDIT_LABEL,
  editCopy,
  editIdentity,
  moveChapter,
  placeFeature,
  setExcluded,
  setSuperseded,
  stageOfIssue,
} from "@/lib/discover/studio";
import { allowedKinds, checkRelease, normaliseWorking, parseImport, planPublication, planRollback, previewViews, sequenceIssues, type StudioRow } from "@/lib/discover/studio-check";
import { briefOf, entryAction, entryHref, latestFor, readSummary, releasesFor, type DiscoverSummary } from "@/lib/discover/summary";
import { validateRelease } from "@/lib/discover/validate";
import { discoverView, runningInventory } from "@/lib/discover/view";
import { AUDIT_ACTION_LABEL } from "@/lib/platform/content";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Release Studio (Phase 03)
   The rules the Studio, the Admin API and the database share: what an
   import must be, how the release's own words and exclusions change
   what students read, which stage each problem belongs to, how a
   working copy is checked, how a publication and a rollback are
   planned (and refused), what a frozen snapshot reads back as, and
   what the entry points and the announcement decide from a summary.
   The database's half is in supabase/tests/discover_release.sql.
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();
const seed = () => structuredClone(THE_NEXT_CHAPTER) as DiscoverRelease;
const issuesOf = (r: unknown) => {
  const v = validateRelease(r, DEFAULT_CONTEXT, { published: {} });
  return v.ok ? [] : v.issues.map((i) => `${i.path}: ${i.code}`);
};

/* ── importing ───────────────────────────────────────────────── */

test("an import is a complete, valid draft at revision 1, or nothing at all", () => {
  const ok = parseImport(seed());
  assert.ok(ok.ok);
  for (const [over, path] of [
    [{ status: "published" }, "release.status"],
    [{ publishedAt: "2026-12-10T05:00:00Z" }, "release.publishedAt"],
    [{ revision: 3 }, "release.revision"],
    [{ announcement: { enabled: true, announceRevision: 1, popupCampaignId: "3f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f" } }, "release.announcement.popupCampaignId"],
  ] as const) {
    const r = parseImport({ ...seed(), ...over });
    assert.ok(!r.ok && r.issues.some((i) => i.path === path), JSON.stringify(over));
  }
  for (const junk of [null, [], "release", 7]) assert.equal(parseImport(junk).ok, false);
  const html = seed();
  html.title = "<script>x</script>";
  assert.equal(parseImport(html).ok, false);
  const extra = { ...seed(), script: "alert(1)" };
  assert.ok(!parseImport(extra).ok);
  const future = { ...seed(), schemaVersion: 2 };
  const fr = parseImport(future);
  assert.ok(!fr.ok && fr.issues[0].code === "schema-version");
});

/* ── the release's own words, and what stays out ─────────────── */

test("the release's own words replace the inventory's for that release only, within the same limits", () => {
  const r = editCopy(seed(), "diary-library", "summary", "Every entry, in one calm library.");
  assert.deepEqual(issuesOf(r), []);
  const resolved = resolveRelease(r);
  const f = resolved.chapters.flatMap((c) => c.features).find((x) => x.id === "diary-library")!;
  assert.equal(f.summary, "Every entry, in one calm library.");
  const inventory = DEFAULT_CONTEXT.inventory.find((x) => x.id === "diary-library")!;
  assert.equal(f.name, inventory.name, "untouched fields keep the inventory's words");
  // Back to the inventory's own words: the override goes.
  assert.equal(editCopy(r, "diary-library", "summary", inventory.summary, inventory.summary).copy, undefined);
  // Refused: a feature the release doesn't show, markup, a promise the code can't keep, a field that isn't words, nothing to change.
  const bad = (copy: unknown) => issuesOf({ ...seed(), copy });
  assert.ok(bad({ "data-guardian-center": { name: "Backups" } }).some((i) => i.startsWith("release.copy.data-guardian-center")), "not shown in this release");
  assert.ok(bad({ "no-such-feature": { name: "x" } }).includes("release.copy.no-such-feature: reference"));
  assert.ok(bad({ "diary-library": { summary: "See <b>this</b>." } }).some((i) => i.startsWith("release.copy.diary-library.summary")));
  assert.ok(bad({ "diary-library": { benefit: "Your diary is 100% secure." } }).includes("release.copy.diary-library.benefit: claim"));
  assert.ok(bad({ "diary-library": { availability: "everyone" } }).includes("release.copy.diary-library.availability: unknown-key"));
  assert.ok(bad({ "diary-library": {} }).includes("release.copy.diary-library: shape"));
  assert.ok(bad({ "diary-library": { name: "x".repeat(81) } }).includes("release.copy.diary-library.name: text"));
});

test("excluded and superseded entries leave All changes, and only entries that could be there may be marked", () => {
  const listed = (r: DiscoverRelease) => snapshotRelease(r).more;
  assert.deepEqual(listed(seed()), ["echo-voice-english", "search-and-shortcuts", "focus-credit-verification"]);
  assert.deepEqual(listed(setExcluded(seed(), "search-and-shortcuts", true)), ["echo-voice-english", "focus-credit-verification"]);
  const replaced = setSuperseded(seed(), "focus-credit-verification", "focus-journal-credit");
  assert.deepEqual(issuesOf(replaced), []);
  assert.deepEqual(listed(replaced), ["echo-voice-english", "search-and-shortcuts"]);
  assert.ok(issuesOf(setExcluded(seed(), "diary-library", true)).includes("release.excluded[0]: placement"), "a chapter's feature is taken out of the chapter instead");
  assert.ok(issuesOf({ ...seed(), excluded: ["nope"] }).includes("release.excluded[0]: reference"));
  assert.ok(issuesOf({ ...seed(), excluded: ["search-and-shortcuts", "search-and-shortcuts"] }).includes("release.excluded[1]: duplicate"));
  assert.ok(issuesOf({ ...seed(), superseded: { "search-and-shortcuts": "search-and-shortcuts" } }).includes("release.superseded.search-and-shortcuts: reference"));
  assert.ok(issuesOf({ ...seed(), superseded: { "diary-library": "diary-writing" } }).includes("release.superseded.diary-library: placement"));
  assert.ok(issuesOf({ ...seed(), superseded: { "search-and-shortcuts": "data-guardian-center" } }).includes("release.superseded.search-and-shortcuts: reference"), "the replacement must be shown");
  assert.ok(
    issuesOf({ ...seed(), superseded: { "search-and-shortcuts": "focus-credit-verification", "focus-credit-verification": "focus-journal-credit" } }).includes("release.superseded.search-and-shortcuts: reference"),
    "no chains",
  );
});

test("the category implies the kind, the closing words are checked like the rest, and a chapter may hide its evidence", () => {
  assert.ok(issuesOf({ ...seed(), category: "feature-update" }).includes("release.category: announcement"), "a major kind needs the major category");
  assert.ok(issuesOf({ ...seed(), category: "anniversary" }).includes("release.category: shape"));
  const minor = editIdentity(seed(), { category: "reliability-update" });
  assert.equal(minor.kind, "minor");
  assert.equal(minor.announcement.enabled, false, "a minor release is never announced by itself");
  assert.deepEqual(issuesOf(minor), []);
  assert.ok(issuesOf({ ...seed(), completion: { headline: "Done.", message: "<i>Thanks</i>" } }).some((i) => i.startsWith("release.completion.message")));
  assert.ok(issuesOf({ ...seed(), completion: { headline: "Done." } }).includes("release.completion.message: shape"));
  const hidden = seed();
  hidden.chapters[2].evidence = false;
  assert.deepEqual(issuesOf(hidden), []);
  const view = discoverView({ kind: "chapter", release: hidden.id, chapter: hidden.chapters[2].id }, { releases: [snapshotRelease(hidden)] });
  assert.ok(view?.kind === "chapter" && view.chapter.evidence.length === 0);
  (hidden.chapters[2] as unknown as Record<string, unknown>).evidence = "yes";
  assert.ok(issuesOf(hidden).includes("release.chapters[2].evidence: shape"));
});

/* ── stages and editing ──────────────────────────────────────── */

test("every problem belongs to one of the six stages", () => {
  assert.equal(stageOfIssue("release.title"), "identity");
  assert.equal(stageOfIssue("release.source"), "identity");
  assert.equal(stageOfIssue("release.previousReleaseId"), "identity");
  assert.equal(stageOfIssue("release.copy.diary-library.name"), "inventory");
  assert.equal(stageOfIssue("release.excluded[0]"), "inventory");
  assert.equal(stageOfIssue("release.releaseNotes[3]"), "inventory");
  assert.equal(stageOfIssue("release.chapters[2].features[0].feature"), "inventory");
  assert.equal(stageOfIssue("release.chapters[2].headline"), "experience");
  assert.equal(stageOfIssue("release.gallery[1].size"), "experience");
  assert.equal(stageOfIssue("release.completion.headline"), "experience");
  assert.equal(stageOfIssue("release.availability.public"), "availability");
  assert.equal(stageOfIssue("release.chapters[2].features[0].feature", "availability"), "availability");
  assert.equal(stageOfIssue("release.revision", "fingerprint"), "publication");
});

test("editing changes exactly what it says, and an untouched release stays byte for byte what it was", () => {
  const before = JSON.stringify(seed());
  assert.equal(JSON.stringify(setExcluded(setExcluded(seed(), "search-and-shortcuts", true), "search-and-shortcuts", false)), before, "empty containers don't linger");
  assert.equal(JSON.stringify(editCopy(editCopy(seed(), "diary-library", "name", "X"), "diary-library", "name", null)), before);
  const moved = moveChapter(seed(), "a-more-personal-space", -1);
  assert.equal(moved.chapters[0].id, "a-more-personal-space");
  assert.deepEqual(issuesOf(moved), []);
  // An exhibit goes where its feature goes.
  const placed = placeFeature(seed(), "diary-library", "a-growing-doordie", "supporting");
  assert.equal(placed.gallery!.find((x) => x.feature === "diary-library")!.chapter, "a-growing-doordie");
  const out = placeFeature(seed(), "diary-library", null);
  assert.ok(!out.gallery!.some((x) => x.feature === "diary-library"));
  assert.ok(!out.chapters.some((c) => c.features.some((f) => f.feature === "diary-library")));
});

/* ── checking ────────────────────────────────────────────────── */

test("The Next Chapter passes every check as Release Studio imports it, small enough to publish", () => {
  const { check, snapshot } = checkRelease(seed(), { others: [] });
  assert.ok(check.ok, JSON.stringify(check.issues));
  assert.match(check.fingerprint ?? "", /^[0-9a-f]{16}$/);
  assert.ok(snapshot && snapshotBytes(snapshot) < MAX_SNAPSHOT_BYTES / 4, `${snapshot && snapshotBytes(snapshot)} bytes`);
  assert.ok(check.stages.every((s) => s.issues === 0 && s.complete), JSON.stringify(check.stages));
  assert.equal(check.availability.length, 51, "every feature it shows, with what it needs");
  // The one honest warning: backups and safer restores need a signed-in account, so the demo can't use that chapter.
  assert.deepEqual(check.conflicts.map((c) => c.severity), ["warning"]);
  const bad = seed();
  bad.chapters[0].headline = "";
  const failing = checkRelease(bad, { others: [] });
  assert.equal(failing.check.ok, false);
  assert.equal(failing.snapshot, null);
  assert.equal(failing.check.stages.find((s) => s.id === "experience")!.issues, 1);
  assert.equal(failing.check.fingerprint, null);
});

test("a release can't take a published release's pull requests, and follows the release before it", () => {
  const published = { key: "an-earlier-release", status: "published" as const, firstPr: 100, lastPr: 120 };
  assert.ok(sequenceIssues(seed(), [published]).some((i) => i.path === "release.source"));
  assert.deepEqual(sequenceIssues(seed(), [{ ...published, status: "draft" }]), [], "drafts don't own their range yet");
  assert.deepEqual(sequenceIssues(seed(), [{ ...published, firstPr: 112, lastPr: 120 }]), [], "#112 onwards is a later release");
  const after = { ...seed(), id: "a-later-release", slug: "a-later-release", previousReleaseId: "the-next-chapter", source: { ...seed().source, firstPr: 112, lastPr: 114, includedPrs: [112, 114], excludedPrs: [113] } };
  assert.ok(sequenceIssues(after, []).some((i) => i.path === "release.previousReleaseId"), "the previous release must be published");
  assert.deepEqual(sequenceIssues(after, [{ key: "the-next-chapter", status: "published", firstPr: 86, lastPr: 111 }]), []);
});

/* ── publishing ──────────────────────────────────────────────── */

const reviewRow = (over: Partial<StudioRow> = {}): StudioRow => ({ status: "review", workingState: "review", version: 7, currentRevision: null, announceRevision: null, publishedAt: null, ...over });
const NOW = "2026-12-10T05:00:00.000Z";

function plan(over: { row?: Partial<StudioRow>; working?: DiscoverRelease; current?: DiscoverRelease | null; request?: Partial<Parameters<typeof planPublication>[0]["request"]> } = {}) {
  const working = over.working ?? normaliseWorking(seed(), { currentRevision: over.row?.currentRevision ?? null, announceRevision: over.row?.announceRevision ?? null });
  const fp = checkRelease(working, { others: [] }).check.fingerprint!;
  return planPublication({
    row: reviewRow(over.row),
    working,
    current: over.current ?? null,
    request: { kind: "release", fingerprint: fp, expectedVersion: 7, confirm: "The Next Chapter", ...over.request },
    others: [],
    self: "the-next-chapter",
    now: NOW,
  });
}

test("publishing is planned in full first: only a reviewed, valid release, exactly as previewed, confirmed by its title", () => {
  const ok = plan();
  assert.ok(ok.ok);
  if (!ok.ok) return;
  const p = ok.value;
  assert.equal(p.kind, "release");
  assert.equal(p.revision, 1);
  assert.equal(p.announceRevision, 1);
  assert.equal(p.manifest.status, "published");
  assert.equal(p.manifest.publishedAt, NOW);
  assert.equal(p.snapshot.release.revision, 1);
  assert.equal(p.brief.revision, 1);
  assert.equal(p.brief.status, "published");
  assert.ok(p.publicView && p.publicView.chapters.length > 0);
  // What was previewed (a draft) and what is published have one fingerprint.
  assert.equal(p.fingerprint, contentFingerprint(snapshotRelease(normaliseWorking(seed(), { currentRevision: null, announceRevision: null }))));

  const reason = (r: ReturnType<typeof plan>) => (r.ok ? "" : `${r.status} ${r.reason}`);
  assert.match(reason(plan({ row: { status: "archived" } })), /^409 .*archived/);
  assert.match(reason(plan({ row: { workingState: "draft", status: "draft" } })), /^409 Submit it for review/);
  assert.match(reason(plan({ request: { expectedVersion: 6 } })), /^409 .*version 7/);
  assert.match(reason(plan({ request: { fingerprint: "0".repeat(16) } })), /^409 .*previewed/);
  assert.match(reason(plan({ request: { confirm: "Next Chapter" } })), /^400 Type the release's title/);
  assert.equal(plan({ request: { confirm: "  the next   CHAPTER " } }).ok, true, "the title, however it's typed");
  assert.match(reason(plan({ request: { kind: "correction" } })), /^400 The first publication is a new release/);
  const broken = seed();
  broken.title = "";
  assert.match(reason(plan({ working: broken })), /^400 It doesn't pass its checks/);
});

test("a later revision is a correction only when the structure is the same; corrections never announce again", () => {
  const current: DiscoverRelease = { ...seed(), status: "published", publishedAt: "2026-12-01T00:00:00Z" };
  const words = editCopy(seed(), "diary-library", "summary", "Every entry, in one calm library.");
  assert.deepEqual(allowedKinds(null, words), ["release"]);
  assert.deepEqual(allowedKinds(current, words), ["correction", "experience"]);
  const moved = moveChapter(seed(), "a-more-personal-space", -1);
  assert.deepEqual(allowedKinds(current, moved), ["experience"], "reordered chapters are a new experience");
  assert.deepEqual(allowedKinds(current, placeFeature(seed(), "diary-library", "a-growing-doordie")), ["experience"]);

  const row = { status: "published" as const, workingState: "review" as const, currentRevision: 2, announceRevision: 1, publishedAt: "2026-12-01T00:00:00Z" };
  const working = normaliseWorking(words, row);
  assert.equal(working.revision, 3);
  const correction = plan({ row, working, current, request: { kind: "correction" } });
  assert.ok(correction.ok && correction.value.revision === 3 && correction.value.announceRevision === 1, "nobody is told again");
  assert.ok(correction.ok && correction.value.manifest.publishedAt === "2026-12-01T00:00:00Z", "the release keeps its first publication date");
  const experience = plan({ row, working, current, request: { kind: "experience" } });
  assert.ok(experience.ok && experience.value.announceRevision === 3, "an experience revision may be announced again");
  assert.ok(experience.ok && experience.value.brief.revisedAt === NOW);
  const notCorrection = plan({ row, working: normaliseWorking(moved, row), current, request: { kind: "correction" } });
  assert.ok(!notCorrection.ok && /new experience revision/.test(notCorrection.reason));
});

test("a rollback brings back an earlier revision's own content, only while it still checks out, and never announces", () => {
  const first = plan();
  assert.ok(first.ok);
  if (!first.ok) return;
  const target = { revision: 1, manifest: first.value.manifest, snapshot: first.value.snapshot, fingerprint: first.value.fingerprint };
  const row: StudioRow = { status: "published", workingState: "draft", version: 12, currentRevision: 3, announceRevision: 3, publishedAt: NOW };
  const request = { toRevision: 1, expectedVersion: 12, reason: "Revision 3 lost a chapter" };
  const ok = planRollback({ row, target, request, now: "2026-12-12T00:00:00.000Z" });
  assert.ok(ok.ok, ok.ok ? "" : ok.reason);
  if (!ok.ok) return;
  assert.equal(ok.value.kind, "rollback");
  assert.equal(ok.value.revision, 4);
  assert.equal(ok.value.announceRevision, 3, "the announcement revision doesn't move");
  assert.equal(ok.value.fingerprint, target.fingerprint, "exactly the earlier content");
  assert.deepEqual(ok.value.snapshot.features, target.snapshot.features);
  assert.equal(ok.value.snapshot.release.revision, 4);

  const refused = (over: Partial<Parameters<typeof planRollback>[0]>) => {
    const r = planRollback({ row, target, request, now: NOW, ...over });
    return r.ok ? "" : `${r.status} ${r.reason}`;
  };
  assert.match(refused({ row: { ...row, status: "archived" } }), /^409 Only a published release/);
  assert.match(refused({ request: { ...request, expectedVersion: 11 } }), /^409 .*version 12/);
  assert.match(refused({ request: { ...request, reason: "oops" } }), /^400 Say why/);
  assert.match(refused({ target: null }), /^404/);
  assert.match(refused({ row: { ...row, currentRevision: 1 } }), /^400 Choose an earlier revision/);
  assert.match(refused({ target: { ...target, snapshot: { ...target.snapshot, format: 2 } } }), /^409 .*can't be read back/);
  assert.match(refused({ target: { ...target, fingerprint: "f".repeat(16) } }), /^409 .*fingerprint/);
  // A revision that shows a feature this version no longer has can't come back.
  const gone = { ...DEFAULT_CONTEXT, inventory: DEFAULT_CONTEXT.inventory.filter((f) => f.id !== "diary-library") };
  const r = planRollback({ row, target, request, now: NOW }, gone);
  assert.ok(!r.ok && /no longer checks out/.test(r.reason));
});

/* ── snapshots read back ─────────────────────────────────────── */

test("a stored snapshot reads back as it was, and anything malformed is no release at all", () => {
  const p = plan();
  assert.ok(p.ok);
  if (!p.ok) return;
  const stored: ReleaseSnapshot = JSON.parse(JSON.stringify(p.value.snapshot));
  const read = readSnapshot(stored, { status: "published" });
  assert.ok(read);
  assert.deepEqual(read!.features, stored.features);
  assert.deepEqual(read!.release.chapters, stored.release.chapters);
  const mutate = (f: (s: Record<string, any>) => void) => {
    const copy = JSON.parse(JSON.stringify(stored));
    f(copy);
    return readSnapshot(copy, { status: "published" });
  };
  assert.equal(mutate((s) => (s.format = 2)), null);
  assert.equal(mutate((s) => (s.release.status = "draft")), null, "a draft is never read as published");
  assert.equal(mutate((s) => (s.features["diary-library"].summary = "<img src=x onerror=alert(1)>")), null, "markup in a word");
  assert.equal(mutate((s) => (s.features["diary-library"].name = "Visit https://example.com")), null, "a link in a word");
  assert.equal(mutate((s) => delete s.features["diary-library"]), null, "a chapter naming a feature it doesn't carry");
  assert.equal(mutate((s) => (s.release.chapters = [])), null);
  assert.equal(mutate((s) => (s.more = ["not-there"])), null);
  // Parts this version no longer has are left out, not shown broken.
  const dropped = mutate((s) => s.release.chapters[0].actions.push({ kind: "open", label: "Elsewhere", destination: "https-evil" }));
  assert.ok(dropped && !dropped.release.chapters[0].actions.some((a) => a.label === "Elsewhere"));
  const odd = mutate((s) => (s.features["diary-library"].availability = { kind: "teleport" }));
  assert.deepEqual(odd?.features["diary-library"].availability, { kind: "archived" }, "an availability it can't read is a retired feature");
});

test("a published page offers each feature only as the running version does: retired since means retired", () => {
  const snap = snapshotRelease({ ...seed(), status: "published", publishedAt: NOW });
  const inventory = new Map(runningInventory());
  inventory.delete("diary-library");
  inventory.set("diary-writing", { status: "shipped", availability: { kind: "unreleased", reason: "Paused for now." } });
  assert.deepEqual(currentRequirement("diary-library", { kind: "feature", feature: "diary" }, inventory), { kind: "archived" });
  const view = discoverView({ kind: "chapter", release: "the-next-chapter", chapter: "a-more-personal-space" }, { releases: [snap], inventory });
  assert.ok(view?.kind === "chapter");
  if (view?.kind !== "chapter") return;
  assert.deepEqual(view.chapter.features.find((f) => f.id === "diary-library")!.availability, { kind: "archived" });
  assert.deepEqual(view.chapter.features.find((f) => f.id === "diary-writing")!.availability, { kind: "unreleased", reason: "Paused for now." });
  // Its words are the snapshot's own, whatever the inventory says now.
  assert.equal(view.chapter.features.find((f) => f.id === "diary-library")!.summary, snap.features["diary-library"].summary);
  const closing = discoverView({ kind: "complete", release: "the-next-chapter" }, { releases: [snap] });
  assert.deepEqual(closing?.kind === "complete" && closing.completion, THE_NEXT_CHAPTER.completion);
});

test("the preview is every page of the release, built by the same code as the student pages", () => {
  const views = previewViews(snapshotRelease(seed()));
  const id = THE_NEXT_CHAPTER.id;
  assert.deepEqual(
    Object.keys(views).sort(),
    ["/discover", "/discover/history", `/discover/${id}`, `/discover/${id}/all-changes`, `/discover/${id}/complete`, ...THE_NEXT_CHAPTER.chapters.map((c) => `/discover/${id}/${c.id}`)].sort(),
  );
  assert.deepEqual(views[`/discover/${id}/a-more-personal-space`], discoverView({ kind: "chapter", release: id, chapter: "a-more-personal-space" }, { releases: [snapshotRelease(seed())], inventory: runningInventory() }));
  assert.ok(JSON.stringify(views).length < 200_000);
});

/* ── the public page ─────────────────────────────────────────── */

test("the public page shows public-safe features and public links only, and reads back strictly", () => {
  const snap = snapshotRelease({ ...seed(), status: "published", publishedAt: NOW });
  const view = publicViewOf(snap)!;
  assert.ok(view);
  const shown = view.chapters.flatMap((c) => c.features.map((f) => f.id));
  for (const id of shown) assert.equal(snap.features[id].publicSafe, true, id);
  for (const hidden of ["echo-typed-entry", "focus-mode", "data-guardian-center"]) assert.ok(!shown.includes(hidden), hidden);
  for (const l of view.chapters.flatMap((c) => c.links)) assert.match(l.href, /^\/(?!\/)/);
  assert.ok(!JSON.stringify(view).includes("sourceFiles") && !JSON.stringify(view).includes("availability"), "no internals");
  assert.equal(publicViewOf({ ...snap, release: { ...snap.release, availability: { ...snap.release.availability, public: false } } }), null);
  assert.deepEqual(readPublicView(JSON.parse(JSON.stringify(view))), view);
  assert.equal(readPublicView({ ...view, title: "<b>x</b>" }), null);
  assert.equal(readPublicView({ ...view, format: 2 }), null);
  const linked = JSON.parse(JSON.stringify(view));
  linked.chapters[0].links.push({ label: "Win a prize", href: "/admin" });
  assert.ok(!readPublicView(linked)!.chapters[0].links.some((l) => l.href === "/admin"), "only public destinations");
});

/* ── what the entry points decide ────────────────────────────── */

const published = (over: Partial<DiscoverRelease> = {}) => snapshotRelease({ ...seed(), status: "published", publishedAt: "2026-12-10T05:00:00Z", ...over });
const summaryOf = (briefs: ReturnType<typeof briefOf>[], retired: string[] = []): DiscoverSummary => ({ source: "published", releases: briefs, retiredCampaigns: retired });
const CAMPAIGN = "3f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";

test("the summary is read strictly, newest first, and published only where Discover is live", () => {
  const brief = briefOf(published(), { popupCampaignId: CAMPAIGN });
  assert.equal(brief.announce, true);
  assert.deepEqual(brief.chapterIds, THE_NEXT_CHAPTER.chapters.map((c) => c.id));
  const raw = { source: "published", releases: [brief, { ...brief, id: "<x>" }, { ...brief, id: "a-draft", slug: "a-draft", status: "draft" }], retiredCampaigns: ["nope", CAMPAIGN.toUpperCase()] };
  const read = readSummary(JSON.parse(JSON.stringify(raw)))!;
  assert.deepEqual(read.releases.map((b) => b.id), ["the-next-chapter"], "malformed and draft briefs are left out");
  assert.deepEqual(read.retiredCampaigns, [CAMPAIGN]);
  assert.equal(readSummary({ source: "elsewhere", releases: [] }), null);
  const preview = readSummary({ source: "preview", releases: [{ ...brief, status: "draft" }] })!;
  assert.equal(preview.releases.length, 1, "the owner's preview shows the draft, marked as one");
  // Who sees what.
  const demoOff = summaryOf([briefOf(published({ availability: { students: true, demo: false, public: true } }))]);
  assert.equal(latestFor(demoOff, "demo"), null);
  assert.equal(latestFor(demoOff, "student")?.id, "the-next-chapter");
  assert.deepEqual(releasesFor(null, "student"), []);
});

test("Home's card and Settings: Explore what's new, Continue exploring, then a quieter Revisit the update, at stable addresses", () => {
  const b = briefOf(published());
  assert.deepEqual(entryAction("new"), { label: "Explore what's new", quiet: false, fresh: true });
  assert.deepEqual(entryAction("started"), { label: "Continue exploring", quiet: false, fresh: false });
  assert.deepEqual(entryAction("updated"), { label: "Continue exploring", quiet: false, fresh: true });
  assert.deepEqual(entryAction("completed"), { label: "Revisit the update", quiet: true, fresh: false });
  assert.equal(entryHref(b, undefined), "/discover/the-next-chapter");
  const started = { v: 1, status: "started" as const, at: NOW, chapters: ["intelligent-preparation"], resume: "a-more-personal-space" };
  assert.equal(entryHref(b, started), "/discover/the-next-chapter/a-more-personal-space");
  assert.equal(entryHref(b, { ...started, status: "completed", chapters: b.chapterIds }), "/discover/the-next-chapter");
});

test("the announcement: only the latest release's, only for a student who hasn't explored or dismissed it, never a backlog", () => {
  const latest = briefOf(published(), { popupCampaignId: CAMPAIGN });
  const older = { ...briefOf(published({ id: "an-older-release", slug: "an-older-release", source: { ...seed().source, firstPr: 50, lastPr: 60 } })), popupCampaignId: "4f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f" };
  const s = summaryOf([latest, older]);
  const student = { records: undefined, onboardedAt: "2026-11-01" };
  assert.equal(campaignDecision(CAMPAIGN, s, student), "announce");
  assert.equal(campaignDecision("5f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f", s, student), "other", "not a release's campaign: Popup Studio decides");
  assert.equal(campaignDecision(older.popupCampaignId!, s, student), "skip", "an older release is never announced");
  assert.equal(campaignDecision(CAMPAIGN, s, { records: { "the-next-chapter": { v: 1, status: "completed", at: NOW, chapters: [], seen: 1 } }, onboardedAt: "2026-11-01" }), "skip");
  assert.equal(campaignDecision(CAMPAIGN, s, { records: { "the-next-chapter": { v: 1, status: "started", at: NOW, chapters: [], seen: 1 } }, onboardedAt: "2026-11-01" }), "skip", "dismissed stays dismissed");
  assert.equal(campaignDecision(CAMPAIGN, s, { records: undefined, onboardedAt: "2026-12-11" }), "skip", "a student who joined after it gets Home's card instead");
  assert.equal(campaignDecision(CAMPAIGN, s, { records: undefined, onboardedAt: undefined }), "skip", "not during first-run setup");
  assert.equal(campaignDecision(CAMPAIGN, summaryOf([latest], [CAMPAIGN]), student), "skip", "an archived release's campaign never shows");
  assert.equal(campaignDecision(CAMPAIGN, { ...s, source: "preview" }, student), "skip", "never from the owner's preview");
  assert.equal(campaignDecision(CAMPAIGN, null, student), "other", "Discover off: Popup Studio's rules alone");
});

/* ── words, and the two halves agreeing ──────────────────────── */

test("the audit log names every Release Studio action, the same in the Studio, the Admin Center and the migration", () => {
  for (const a of STUDIO_AUDIT_ACTIONS) assert.equal(AUDIT_ACTION_LABEL[a], STUDIO_AUDIT_LABEL[a], a);
  const sql = readFileSync(join(root, "supabase/migrations/20261228120000_discover_release_studio.sql"), "utf8");
  const used = [...new Set([...sql.matchAll(/'(discover\.[a-z_]+)'/g)].map((m) => m[1]))].sort();
  assert.deepEqual(used, [...STUDIO_AUDIT_ACTIONS].sort());
});

test("the migration and the TypeScript agree on ids, sizes and the functions the app calls", () => {
  const sql = readFileSync(join(root, "supabase/migrations/20261228120000_discover_release_studio.sql"), "utf8");
  assert.match(sql, /p ~ '\^\[a-z\]\[a-z0-9\]\*\(-\[a-z0-9\]\+\)\*\$'/);
  assert.equal(ID_PATTERN.source, "^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$");
  assert.match(sql, new RegExp(`octet_length\\(snapshot::text\\) <= ${MAX_SNAPSHOT_BYTES}`));
  for (const fn of ["platform_public_discover_index", "platform_public_discover_release", "platform_public_discover_page"]) {
    assert.match(readFileSync(join(root, "src/lib/release-studio/published.ts"), "utf8"), new RegExp(`"${fn}"`));
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\(`));
  }
  const routes = readFileSync(join(root, "src/lib/release-studio/admin-routes.ts"), "utf8");
  for (const fn of new Set([...routes.matchAll(/"(platform_admin_discover_[a-z_]+)"/g)].map((m) => m[1]))) assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\(`), fn);
  // The owner applies it between the read-only checks, as the deployment guide says, and it can be removed.
  for (const ref of ["supabase/checks/discover_preflight.sql", "discover_postflight.sql", "docs/discover/OWNER_DEPLOYMENT_GUIDE.md", "supabase/rollback/discover_release_studio_down.sql"]) {
    assert.ok(sql.includes(ref), `the header names ${ref}`);
    assert.ok(existsSync(join(root, ref.includes("/") ? ref : `supabase/checks/${ref}`)), `${ref} exists`);
  }
  assert.ok(RELEASE_CATALOG.every((r) => r.status === "draft"), "nothing is published from code");
});

test("published pages are kept a day unless Release Studio clears them, the same in every page and the reads", async () => {
  const { DISCOVER_REVALIDATE_SECONDS } = await import("@/lib/release-studio/published");
  assert.equal(DISCOVER_REVALIDATE_SECONDS, 86_400);
  for (const f of ["src/app/(product)/(app)/discover/[[...path]]/page.tsx", "src/app/(marketing)/whats-new/page.tsx", "src/app/(marketing)/whats-new/[release]/page.tsx"]) {
    const m = /export const revalidate = (\d+);/.exec(readFileSync(join(root, f), "utf8"));
    assert.equal(Number(m?.[1]), DISCOVER_REVALIDATE_SECONDS, f);
  }
  // Every read is tagged and kept for that long; every route that changes what students see clears the tag.
  const reads = readFileSync(join(root, "src/lib/release-studio/published.ts"), "utf8");
  const calls = [...reads.matchAll(/(?:callPublicRpc|publicRpc)<[^>]*>\(([^;]+)\);/g)];
  assert.equal(calls.length, 3, "the index, one release, the public page");
  for (const call of calls) assert.match(call[1], /PUBLIC_TAGS\.discover, DISCOVER_REVALIDATE_SECONDS$/, call[1]);
  const routes = readFileSync(join(root, "src/lib/release-studio/admin-routes.ts"), "utf8");
  assert.equal((routes.match(/ctx\.deps\.revalidate\(\[PUBLIC_TAGS\.discover\]\)/g) ?? []).length, 6, "publish (and its announcement), rollback, archive, the announcement and its actions");
});
