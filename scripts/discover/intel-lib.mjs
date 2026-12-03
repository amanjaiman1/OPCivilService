/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — release intelligence, the pure part
   How a candidate inventory is worked out from the repository's
   history, without a network or a model, so it can be tested:

     - a pull request is released when its merge commit is on main's
       first-parent line (merged directly), or inside a first-parent
       merge's second-parent history (merged through a combining pull
       request, like #92 carrying #88, #89 and #91);
     - a combining pull request is recorded as `combined`, and the ones
       it carried as `merged-via-combined`, so nothing is counted twice;
     - GitHub's state, when available, decides open and closed-unmerged;
       a pull request merged on GitHub but not in this history is
       `merged-elsewhere` and is never treated as released;
     - nothing here writes the catalog or publishes anything: the
       result is a candidate list for the owner to review.

   scripts/discover/release-intel.mjs feeds it from git and gh.
   ════════════════════════════════════════════════════════════════ */

/**
 * The pull request a merge commit's subject names, or null:
 *   "Merge pull request #92 from owner/branch"   GitHub's own merge
 *   "Merge #88: Keep three themes"               a combining pull request's merge of one it carries (#92)
 */
export function prFromMergeSubject(subject) {
  const s = String(subject ?? "");
  const m = /^Merge pull request #(\d+) from /.exec(s) ?? /^Merge #(\d+)(?::|\s|$)/.exec(s);
  return m ? Number(m[1]) : null;
}

/**
 * @param {object} input
 * @param {{ sha: string, pr: number | null }[]} input.firstParent  first-parent merges on main, oldest first
 * @param {Record<number, number[]>} input.nested                    for each first-parent PR, PR merges inside its second parent
 * @param {Record<number, { state: "open" | "closed", merged: boolean, title?: string, mergedAt?: string, mergeCommit?: string }>} [input.github]
 * @param {{ first: number, last: number }} input.range              PR numbers to account for
 * @returns {{ number: number, disposition: string, via?: number, carries?: number[], mergeCommit?: string, title?: string, mergedAt?: string }[]}
 */
export function classifyPullRequests({ firstParent, nested, github = {}, range }) {
  const out = new Map();
  for (const { sha, pr } of firstParent) {
    if (pr === null || pr < range.first || pr > range.last) continue;
    const carries = (nested[pr] ?? []).filter((n) => n !== pr && n >= range.first && n <= range.last).sort((a, b) => a - b);
    out.set(pr, { number: pr, disposition: carries.length ? "combined" : "included", mergeCommit: sha, ...(carries.length ? { carries } : {}) });
    for (const n of carries) if (!out.has(n)) out.set(n, { number: n, disposition: "merged-via-combined", via: pr });
  }
  for (let n = range.first; n <= range.last; n++) {
    const gh = github[n];
    const known = out.get(n);
    if (known) {
      if (gh?.title) known.title = gh.title;
      if (gh?.mergedAt) known.mergedAt = gh.mergedAt;
      if (known.disposition === "merged-via-combined" && gh?.mergeCommit) known.mergeCommit = gh.mergeCommit;
      continue;
    }
    if (!gh) out.set(n, { number: n, disposition: "unknown" });
    else if (gh.state === "open") out.set(n, { number: n, disposition: "excluded-open", ...(gh.title ? { title: gh.title } : {}) });
    else if (!gh.merged) out.set(n, { number: n, disposition: "excluded-unmerged", ...(gh.title ? { title: gh.title } : {}) });
    else out.set(n, { number: n, disposition: "merged-elsewhere", ...(gh.title ? { title: gh.title } : {}) });
  }
  return [...out.values()].sort((a, b) => a.number - b.number);
}

/** The released dispositions: the same three lib/discover/pr-ledger.ts treats as released. */
export const RELEASED = ["included", "merged-via-combined", "combined"];

/**
 * What the owner should look at: released pull requests the inventory
 * doesn't describe yet, and ledger entries the history disagrees with.
 * @param {ReadonlyArray<{ number: number, disposition: string }>} classified
 * @param {ReadonlyArray<{ number: number, disposition: string }>} ledger
 * @param {(n: number) => { features: string[], releaseNotes: string[] }} coverage
 */
export function reviewList(classified, ledger, coverage) {
  const byNumber = new Map(ledger.map((r) => [r.number, r]));
  const uncovered = [];
  const disagreements = [];
  const unknown = [];
  for (const c of classified) {
    if (c.disposition === "unknown") unknown.push(c.number);
    const l = byNumber.get(c.number);
    if (l && l.disposition !== c.disposition) disagreements.push({ number: c.number, ledger: l.disposition, history: c.disposition });
    if (RELEASED.includes(c.disposition)) {
      const cov = coverage(c.number);
      if (cov.features.length + cov.releaseNotes.length === 0) uncovered.push(c.number);
    }
  }
  return { uncovered, disagreements, unknown };
}
