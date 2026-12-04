#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — prepare a release's candidate inventory
   A development-time tool for the owner's machine (or a session like
   this one), never for a student's browser. It reads the repository's
   own history with git, and GitHub's pull-request state with the gh
   CLI when it is installed and signed in. It needs no token of its
   own, calls no AI service and writes only the report you ask for.

     npm run discover:intel -- --since the-next-chapter
     npm run discover:intel -- --since <commit> --until origin/main --out report.json
     npm run discover:intel -- --since <commit> --no-github

   --since   a release id from the catalog (its target commit is used)
             or a commit; the default is the newest release's target
   --until   where to stop (default: origin/main, else HEAD)
   --out     write the candidate list as JSON (and .md beside it)

   The workflow it supports (docs/discover/RELEASE_MANIFEST.md):
     1. the preceding release and its exact target commit;
     2. the pull requests merged after it (first-parent, and those
        carried inside a combining pull request);
     3. what each changed (files, top-level areas);
     4. consolidation: combined and carried pull requests marked so
        nothing is counted twice; open and unmerged ones excluded;
     5. which released pull requests the inventory doesn't describe yet.
   Writing the inventory entries, the manifest and the student-facing
   words stays with a person; publishing needs the owner (Phase 03).
   ════════════════════════════════════════════════════════════════ */

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { classifyPullRequests, prFromMergeSubject, RELEASED, reviewList } from "./intel-lib.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).flatMap((a, i, all) => {
    if (!a.startsWith("--")) return [];
    const [k, v] = a.slice(2).split("=");
    const next = all[i + 1];
    return [[k, v ?? (next && !next.startsWith("--") ? next : true)]];
  }),
);

const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const tryGit = (...a) => {
  try {
    return git(...a);
  } catch {
    return null;
  }
};

const { RELEASE_CATALOG } = await import("../../src/lib/discover/catalog.ts");
const { PR_LEDGER, coverageOf } = await import("../../src/lib/discover/pr-ledger.ts");

const newest = [...RELEASE_CATALOG].sort((a, b) => b.source.lastPr - a.source.lastPr)[0];
const sinceArg = typeof args.since === "string" ? args.since : newest?.id;
const fromRelease = RELEASE_CATALOG.find((r) => r.id === sinceArg || r.slug === sinceArg);
const since = fromRelease ? fromRelease.source.targetCommit : sinceArg;
const until = typeof args.until === "string" ? args.until : tryGit("rev-parse", "--verify", "origin/main") ? "origin/main" : "HEAD";
if (!since || !tryGit("rev-parse", "--verify", `${since}^{commit}`)) {
  console.error(`[discover:intel] Can't find the starting commit ${since ?? "(none)"}. Fetch the history (git fetch --unshallow) or pass --since <commit>.`);
  process.exit(2);
}
const untilSha = git("rev-parse", until);
const sinceSha = git("rev-parse", `${since}^{commit}`);

// First-parent merges after the starting point, oldest first.
const firstParent = git("log", "--first-parent", "--merges", "--reverse", "--format=%H%x09%s", `${sinceSha}..${untilSha}`)
  .split("\n")
  .filter(Boolean)
  .map((line) => {
    const [sha, subject] = line.split("\t");
    return { sha, pr: prFromMergeSubject(subject) };
  });

// Pull requests merged inside each first-parent merge's second parent (a combining pull request).
const nested = {};
for (const { sha, pr } of firstParent) {
  if (pr === null) continue;
  const inner = tryGit("log", "--merges", "--format=%s", `${sha}^1..${sha}^2`) ?? "";
  nested[pr] = inner.split("\n").map(prFromMergeSubject).filter((n) => n !== null);
}

const prs = firstParent.map((m) => m.pr).filter((n) => n !== null);
const carried = Object.values(nested).flat();
if (!prs.length && typeof args.first !== "string") {
  console.log(`[discover:intel] No pull requests merged between ${sinceSha.slice(0, 12)}${fromRelease ? ` (release ${fromRelease.id})` : ""} and ${until} (${untilSha.slice(0, 12)}). Nothing to prepare.`);
  process.exit(0);
}
const first = typeof args.first === "string" ? Number(args.first) : Math.min(...prs, ...carried);
const last = typeof args.last === "string" ? Number(args.last) : Math.max(...prs, ...carried);

// GitHub's view, when gh is available: open, closed-unmerged, titles, merge times.
const github = {};
let githubNote = "GitHub not consulted (--no-github).";
if (!args["no-github"] && Number.isFinite(first) && Number.isFinite(last)) {
  const repo = (tryGit("remote", "get-url", "origin") ?? "").replace(/^.*github\.com[/:]/, "").replace(/\.git$/, "").replace(/^.*\/github\//, "");
  try {
    for (let n = first; n <= last; n++) {
      const raw = execFileSync("gh", ["api", `repos/${repo}/pulls/${n}`, "--jq", "{state,merged,title,merged_at,merge_commit_sha}"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      const p = JSON.parse(raw);
      github[n] = { state: p.state, merged: Boolean(p.merged), title: p.title, mergedAt: p.merged_at ?? undefined, mergeCommit: p.merged ? p.merge_commit_sha : undefined };
    }
    githubNote = `GitHub consulted for #${first}–#${last} (${repo}).`;
  } catch {
    githubNote = "GitHub unavailable (gh missing or signed out): open and unmerged pull requests can't be told apart; they show as unknown.";
  }
}

const classified = Number.isFinite(first) ? classifyPullRequests({ firstParent, nested, github, range: { first, last } }) : [];
for (const c of classified) {
  if (!RELEASED.includes(c.disposition)) continue;
  const commit = c.mergeCommit ?? null;
  // `git cat-file -e` prints nothing when the commit exists, so only a failure (null) means it's missing.
  if (!commit || tryGit("cat-file", "-e", `${commit}^{commit}`) === null) continue;
  const files = (tryGit("diff", "--name-only", `${commit}^1`, commit) ?? "").split("\n").filter(Boolean);
  c.files = files.length;
  c.areas = [...new Set(files.map((f) => f.split("/").slice(0, 2).join("/")))].slice(0, 8);
  // A carried pull request is verified as an ancestor of the target, not trusted from GitHub alone.
  c.inHistory = tryGit("merge-base", "--is-ancestor", commit, untilSha) !== null;
}
const review = reviewList(classified, PR_LEDGER, coverageOf);

const report = {
  generatedAt: new Date().toISOString(),
  since: { ref: sinceArg, commit: sinceSha, release: fromRelease?.id ?? null },
  until: { ref: until, commit: untilSha },
  range: Number.isFinite(first) ? { first, last } : null,
  github: githubNote,
  pullRequests: classified,
  review,
  next: "Describe each uncovered pull request in src/lib/discover/inventory.ts or release-notes.ts, add a ledger entry, prepare the manifest, run npm run discover:validate, and open a pull request for the owner's review. Nothing here publishes.",
};

if (typeof args.out === "string") {
  writeFileSync(args.out, `${JSON.stringify(report, null, 2)}\n`);
  const md = [
    `# Discover candidate inventory`,
    ``,
    `From ${report.since.release ? `release \`${report.since.release}\` ` : ""}\`${sinceSha.slice(0, 12)}\` to \`${until}\` (\`${untilSha.slice(0, 12)}\`). ${githubNote}`,
    ``,
    `| PR | Disposition | Files | Areas | Described |`,
    `| --- | --- | --- | --- | --- |`,
    ...classified.map((c) => {
      const cov = coverageOf(c.number);
      return `| #${c.number} | ${c.disposition}${c.via ? ` (via #${c.via})` : ""}${c.carries ? ` (carries ${c.carries.map((n) => `#${n}`).join(", ")})` : ""} | ${c.files ?? ""} | ${(c.areas ?? []).join(", ")} | ${cov.features.length + cov.releaseNotes.length || "no"} |`;
    }),
    ``,
    `Uncovered: ${review.uncovered.length ? review.uncovered.map((n) => `#${n}`).join(", ") : "none"}. Disagreements with the ledger: ${review.disagreements.length}. Unknown: ${review.unknown.length}.`,
    ``,
  ].join("\n");
  writeFileSync(args.out.replace(/\.json$/, "") + ".md", md);
}

console.log(`[discover:intel] ${classified.length} pull requests from #${first} to #${last}; released ${classified.filter((c) => RELEASED.includes(c.disposition)).length}; uncovered ${review.uncovered.length}; ledger disagreements ${review.disagreements.length}; unknown ${review.unknown.length}.`);
for (const c of classified) console.log(`  #${c.number}  ${c.disposition}${c.via ? ` via #${c.via}` : ""}${c.carries ? ` carries ${c.carries.join(",")}` : ""}${c.inHistory === false ? "  NOT IN HISTORY" : ""}`);
if (review.disagreements.length) console.log("  disagreements:", JSON.stringify(review.disagreements));
