import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CONTEXT, RELEASE_CATALOG, releaseFingerprint, resolveRelease, validateCatalog } from "@/lib/discover/catalog";
import { DESTINATIONS, isSameSitePath } from "@/lib/discover/destinations";
import { canonicalJson, fingerprint } from "@/lib/discover/fingerprint";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import type { DiscoverRelease } from "@/lib/discover/schema";
import { claimIssues, inventoryIssues, validateRelease, WALKTHROUGH_IDS, type Issue } from "@/lib/discover/validate";
import { WALKTHROUGHS } from "@/lib/walkthroughs/registry";
import { FEATURE_INVENTORY } from "@/lib/discover/inventory";
import { NEXT_FEATURES, NEXT_NOTES, nextRelease } from "./fixtures/discover/next-release";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — release manifests
   The catalog validates; every way a manifest can be wrong is refused
   with a path to the problem; history is ordered; and a published
   revision can't change without a new revision.
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();
const clone = (): DiscoverRelease => structuredClone(THE_NEXT_CHAPTER);
const check = (r: unknown) => validateRelease(r, DEFAULT_CONTEXT, { resolve: (x) => resolveRelease(x) });
const issuesOf = (r: unknown): Issue[] => {
  const v = check(r);
  return v.ok ? [] : v.issues;
};
const has = (issues: Issue[], code: Issue["code"], path?: RegExp) => issues.some((i) => i.code === code && (!path || path.test(i.path)));

test("the catalog validates: The Next Chapter is a complete, valid draft", () => {
  const c = validateCatalog();
  assert.deepEqual(c.issues, []);
  assert.equal(c.ok, true);
  assert.equal(RELEASE_CATALOG.length, 1);
  assert.equal(THE_NEXT_CHAPTER.status, "draft", "nothing is published in Phase 01");
  assert.equal(THE_NEXT_CHAPTER.chapters.length, 7);
  assert.deepEqual(
    THE_NEXT_CHAPTER.chapters.map((c) => c.headline),
    [
      "Your thoughts become progress. Your time becomes momentum.",
      "A little space for yourself.",
      "Everything you need, closer than ever.",
      "Beauty with purpose.",
      "Never wonder where to begin.",
      "Built with care, beyond what you see.",
      "Always evolving around your journey.",
    ],
  );
});

test("a release that isn't an object, has an extra key or lacks one is refused", () => {
  assert.equal(check(null).ok, false);
  assert.equal(check([]).ok, false);
  assert.ok(has(issuesOf({ ...clone(), script: "alert(1)" }), "unknown-key", /release\.script/));
  const { summary: _s, ...missing } = clone();
  assert.ok(has(issuesOf(missing), "shape", /release\.summary/));
  const extraInChapter = clone() as unknown as { chapters: Record<string, unknown>[] };
  extraInChapter.chapters[0].component = "EchoWorkspace";
  assert.ok(has(issuesOf(extraInChapter), "unknown-key", /chapters\[0\]\.component/));
});

test("an unknown schema version is refused before anything else is read", () => {
  for (const v of [2, 0, "1", null]) {
    const r = { ...clone(), schemaVersion: v };
    const issues = issuesOf(r);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, "schema-version");
  }
});

test("duplicate chapter ids and a feature placed twice are refused", () => {
  const twiceChapter = clone();
  twiceChapter.chapters[1].id = twiceChapter.chapters[0].id;
  assert.ok(has(issuesOf(twiceChapter), "duplicate", /chapters\[1\]\.id/));
  const twiceFeature = clone();
  twiceFeature.chapters[1].features.push({ feature: "echo-typed-entry", role: "supporting" });
  assert.ok(has(issuesOf(twiceFeature), "duplicate", /chapters\[1\]\.features/));
  const sameChapter = clone();
  sameChapter.chapters[0].features.push({ feature: "intent-goals", role: "supporting" });
  assert.ok(has(issuesOf(sameChapter), "duplicate"));
});

test("ids must be plain lower-case words with hyphens", () => {
  for (const id of ["The-Next", "next chapter", "../etc", "a--b", "-a", "a".repeat(49), ""]) {
    assert.ok(has(issuesOf({ ...clone(), id }), "id", /release\.id/), id);
  }
});

test("unknown features, release notes and walkthroughs are refused", () => {
  const r = clone();
  r.chapters[0].features.push({ feature: "teleportation", role: "supporting" });
  r.releaseNotes.push("made-up-note");
  r.chapters[1].actions.push({ kind: "walkthrough", label: "Watch", walkthrough: "nonexistent" as never });
  const issues = issuesOf(r);
  assert.ok(has(issues, "reference", /features/));
  assert.ok(has(issues, "reference", /releaseNotes/));
  assert.ok(has(issues, "reference", /walkthrough/));
  const internal = clone();
  internal.releaseNotes.push("echo-commit-hardening");
  assert.ok(has(issuesOf(internal), "placement", /releaseNotes/), "an administrators' note isn't listed for students");
});

test("destinations must be registered ids: no URLs, no other sites", () => {
  for (const destination of ["https://evil.example", "//evil.example", "/admin", "javascript:alert(1)", "dashboard-x"]) {
    const r = clone();
    r.chapters[0].actions = [{ kind: "open", label: "Go", destination }];
    assert.ok(has(issuesOf(r), "destination"), destination);
  }
  const surface = clone();
  surface.chapters[0].actions = [{ kind: "surface", label: "Open", surface: "terminal" as never }];
  assert.ok(has(issuesOf(surface), "reference", /surface/));
  const tooMany = clone();
  tooMany.chapters[0].actions = Array.from({ length: 5 }, () => ({ kind: "release-notes" as const, label: "All changes" }));
  assert.ok(has(issuesOf(tooMany), "shape", /actions/));
});

test("every destination is a real page, and every query or anchor is one the page reads", () => {
  const pageFor = (path: string) => {
    const p = path.split(/[?#]/)[0];
    if (p === "/") return "src/app/(marketing)/page.tsx";
    for (const group of ["(marketing)", "(product)/(app)"]) {
      const f = join("src/app", group, p, "page.tsx");
      if (existsSync(join(root, f))) return f;
    }
    // A guide: the blog's [slug] route, with the post itself in src/content/blog/posts.
    const guide = /^\/blog\/([a-z0-9-]+)$/.exec(p);
    if (guide && existsSync(join(root, "src/content/blog/posts", `${guide[1]}.tsx`))) return "src/app/(marketing)/blog/[slug]/page.tsx";
    return null;
  };
  for (const [id, d] of Object.entries(DESTINATIONS)) {
    assert.ok(isSameSitePath(d.href), `${id}: ${d.href}`);
    const page = pageFor(d.href);
    assert.ok(page, `${id}: no page for ${d.href}`);
    assert.equal(page!.includes("(marketing)"), d.audience === "public", `${id} is on the ${d.audience} side`);
    const anchor = d.href.split("#")[1];
    if (anchor) {
      const source = readFileSync(join(root, page!), "utf8");
      assert.ok(source.includes(`id="${anchor}"`), `${id}: #${anchor} isn't an id on ${page}`);
    }
  }
  // The ?new= forms are the ones walkthroughs already send people to, and the diary reads ?new=1.
  const hrefs = WALKTHROUGHS.flatMap((w) => (w.cta.kind === "href" ? [w.cta.href] : []));
  assert.ok(hrefs.includes(DESTINATIONS["goals-new"].href));
  assert.ok(hrefs.includes(DESTINATIONS["habits-new"].href));
  assert.match(readFileSync(join(root, "src/components/diary/diary-app.tsx"), "utf8"), /get\("new"\)|new=1|"new"/);
});

test("isSameSitePath accepts paths of this site only", () => {
  for (const ok of ["/", "/diary?new=1", "/settings#walkthroughs"]) assert.ok(isSameSitePath(ok), ok);
  for (const bad of ["//evil.example", "/\\evil", "https://x", "javascript:alert(1)", "/a b", "/x\u0000", "", "diary"]) assert.ok(!isSameSitePath(bad), bad);
});

test("demonstrations must be registered and must show one of the chapter's own features", () => {
  const unknown = clone();
  unknown.chapters[0].demonstration = { id: "run-anything", fallback: "explain" };
  assert.ok(has(issuesOf(unknown), "demonstration", /chapters\[0\]\.demonstration/));
  const mismatch = clone();
  mismatch.chapters[0].demonstration = { id: "appearance-preview", fallback: "explain" };
  assert.ok(has(issuesOf(mismatch), "demonstration", /chapters\[0\]\.demonstration/));
  const action = clone();
  action.chapters[0].actions = [{ kind: "demonstration", label: "Try", demonstration: "eval" }];
  assert.ok(has(issuesOf(action), "demonstration", /actions\[0\]/));
});

test("a missing or malformed availability declaration is refused", () => {
  const entry = structuredClone(FEATURE_INVENTORY[0]) as unknown as Record<string, unknown>;
  delete entry.availability;
  assert.ok(has(inventoryIssues([entry]), "availability"));
  for (const availability of [{ kind: "everyone" }, { kind: "feature", feature: "teleport" }, { kind: "echo", input: "hindi-voice" }, { kind: "permission", permission: "root" }, null]) {
    assert.ok(has(inventoryIssues([{ ...entry, availability }]), "availability"), JSON.stringify(availability));
  }
  const release = clone() as unknown as Record<string, unknown>;
  delete release.availability;
  assert.ok(has(issuesOf(release), "availability", /release\.availability/));
});

test("text is plain, sized and honest", () => {
  const cases: [string, Issue["code"]][] = [
    ["<b>Echo</b>", "text"],
    ["See https://evil.example", "text"],
    ["**Bold**", "text"],
    ["", "text"],
    ["x".repeat(61), "text"],
    ["Tab\u0007", "text"],
    ["Your data is 100% secure", "claim"],
    ["We guarantee your marks", "claim"],
    ["You will never lose a record", "claim"],
    ["Try Dreamscape again", "claim"],
    ["Speak to Echo in Hindi", "claim"],
  ];
  for (const [title, code] of cases) assert.ok(has(issuesOf({ ...clone(), title }), code, /release\.title/), title);
  // Saying a language isn't available is honest.
  assert.deepEqual(claimIssues("No setting turns on Hindi or Hinglish speech.", "x"), []);
  assert.deepEqual(claimIssues("Typed Hindi and Hinglish are read too.", "x"), []);
});

test("notes-only, restricted and superseded entries can't take a place in a chapter", () => {
  for (const feature of ["echo-voice-english", "data-guardian-center", "dock-plus-and-pill", "echo-other-spoken-languages"]) {
    const r = clone();
    r.chapters[0].features.push({ feature, role: "supporting" });
    const issues = issuesOf(r);
    assert.ok(has(issues, "placement") || has(issues, "availability"), feature);
  }
  const noLead = clone();
  noLead.chapters[2].features = noLead.chapters[2].features.map((f) => ({ ...f, role: "supporting" }));
  assert.ok(has(issuesOf(noLead), "placement", /chapters\[2\]\.features/));
});

test("announcements: a minor release is never announced, and the revision bounds the announcement", () => {
  assert.ok(has(issuesOf({ ...clone(), kind: "minor" }), "announcement"));
  assert.ok(has(issuesOf({ ...clone(), announcement: { enabled: true, announceRevision: 2 } }), "announcement"));
  assert.ok(has(issuesOf({ ...clone(), announcement: { enabled: true, announceRevision: 1, popupCampaignId: "not-a-uuid" } }), "reference"));
});

test("the source range must account for every pull request in it", () => {
  const gap = clone();
  gap.source.includedPrs = gap.source.includedPrs.filter((n) => n !== 100);
  assert.ok(issuesOf(gap).some((i) => i.code === "source" && i.message.includes("#100")));
  const both = clone();
  both.source.excludedPrs = [90, 100, 109];
  assert.ok(has(issuesOf(both), "source"));
  const commit = clone();
  commit.source.targetCommit = "2be0977";
  assert.ok(has(issuesOf(commit), "source", /targetCommit/));
  const unordered = clone();
  unordered.source.includedPrs = [...unordered.source.includedPrs].reverse();
  assert.ok(has(issuesOf(unordered), "source"));
});

test("status: only a published release has a publication time", () => {
  assert.ok(has(issuesOf({ ...clone(), publishedAt: "2026-12-10T00:00:00Z" }), "status", /publishedAt/));
  assert.ok(has(issuesOf({ ...clone(), status: "published" }), "status", /publishedAt/));
  assert.ok(has(issuesOf({ ...clone(), status: "live" }), "status"));
});

test("published revisions are frozen: a changed word needs a new revision", () => {
  const published: DiscoverRelease = { ...clone(), status: "published", publishedAt: "2026-12-10T05:00:00Z" };
  const fp = releaseFingerprint(published);
  const ledger = { [published.id]: { 1: fp } };
  const ok = validateRelease(published, { ...DEFAULT_CONTEXT, published: ledger }, { resolve: (x) => resolveRelease(x) });
  assert.equal(ok.ok, true);

  // A chapter's words change.
  const edited = structuredClone(published);
  edited.chapters[0].matters = "Something else entirely.";
  const v1 = validateRelease(edited, { ...DEFAULT_CONTEXT, published: ledger }, { resolve: (x) => resolveRelease(x) });
  assert.equal(v1.ok, false);
  assert.ok(!v1.ok && has(v1.issues, "fingerprint", /revision/));

  // An inventory entry it shows changes: the release as read changed too.
  const inventory = FEATURE_INVENTORY.map((f) => (f.id === "diary-library" ? { ...f, summary: "A different summary." } : f));
  const ctx = { ...DEFAULT_CONTEXT, inventory, published: ledger };
  const v2 = validateRelease(published, ctx, { resolve: (x) => resolveRelease(x, ctx) });
  assert.equal(v2.ok, false);

  // A published revision must be recorded; a draft must come after it.
  const unrecorded = validateRelease(published, DEFAULT_CONTEXT, { resolve: (x) => resolveRelease(x) });
  assert.ok(!unrecorded.ok && has(unrecorded.issues, "fingerprint"));
  const draftSame = validateRelease(clone(), { ...DEFAULT_CONTEXT, published: ledger }, { resolve: (x) => resolveRelease(x) });
  assert.ok(!draftSame.ok && has(draftSame.issues, "fingerprint"));
  const draftNext = validateRelease({ ...clone(), revision: 2 }, { ...DEFAULT_CONTEXT, published: ledger }, { resolve: (x) => resolveRelease(x) });
  assert.equal(draftNext.ok, true);
});

test("history: releases follow one another without overlapping, from one first release", () => {
  const first: DiscoverRelease = { ...clone(), status: "published", publishedAt: "2026-12-10T05:00:00Z" };
  // The next release presents only its own pull requests' improvements (tests/fixtures/discover/next-release.ts).
  const second = nextRelease();
  const ctx = { ...DEFAULT_CONTEXT, inventory: [...FEATURE_INVENTORY, ...NEXT_FEATURES], notes: [...DEFAULT_CONTEXT.notes, ...NEXT_NOTES], published: { [first.id]: { 1: releaseFingerprint(first) } } };
  assert.deepEqual(validateCatalog([first, second], ctx).issues, []);
  // Telling The Next Chapter's improvements again, as if they were new, is refused.
  const retold = { ...second, chapters: [...second.chapters, { ...clone().chapters[0], id: "told-again", eyebrow: "Chapter 04" }] };
  assert.ok(validateCatalog([first, retold], ctx).issues.some((i) => i.code === "source" && /outside this release/.test(i.message)));

  const overlap = { ...second, source: { ...second.source, firstPr: 111, includedPrs: [111, 112] } };
  assert.ok(validateCatalog([first, overlap], ctx).issues.some((i) => i.code === "source"));
  const orphan = { ...second, previousReleaseId: "nowhere" };
  assert.ok(validateCatalog([first, orphan], ctx).issues.some((i) => i.code === "reference"));
  const twoFirsts = { ...second, previousReleaseId: undefined };
  delete (twoFirsts as Partial<DiscoverRelease>).previousReleaseId;
  assert.ok(validateCatalog([first, twoFirsts], ctx).issues.some((i) => i.message.includes("exactly one first release")));
  const sameSlug = { ...second, slug: first.slug };
  assert.ok(validateCatalog([first, sameSlug], ctx).issues.some((i) => i.code === "duplicate"));
});

test("fingerprints: order of keys doesn't matter, content does", () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
  assert.equal(fingerprint({ a: 1, b: 2 }), fingerprint({ b: 2, a: 1 }));
  assert.notEqual(fingerprint({ a: 1 }), fingerprint({ a: 2 }));
  assert.match(releaseFingerprint(THE_NEXT_CHAPTER), /^[0-9a-f]{16}$/);
  assert.throws(() => canonicalJson({ f: () => 1 }));
});

test("the walkthrough ids the validator knows are the registry's", () => {
  assert.deepEqual([...WALKTHROUGH_IDS].sort(), WALKTHROUGHS.map((w) => w.id).sort());
});

test("the manifest is small: a few kilobytes of data, no markup and no code", () => {
  const bytes = Buffer.byteLength(JSON.stringify(THE_NEXT_CHAPTER));
  assert.ok(bytes < 16_000, `${bytes} bytes`);
  const text = JSON.stringify(resolveRelease(THE_NEXT_CHAPTER));
  assert.ok(!/<script|javascript:|onerror=|https?:\/\//i.test(text));
});
