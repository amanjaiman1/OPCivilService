#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — validate every release before review
     npm run discover:validate            the report
     npm run discover:validate -- --json  the same, as JSON

   Runs the same checks the unit tests do, in one place, for whoever is
   preparing a release: the catalog (every manifest, history, published
   fingerprints), the inventory, the release notes, and the ledger's
   coverage of every included pull request. Exits 1 on any issue.
   Reads nothing from the network and writes nothing.
   ════════════════════════════════════════════════════════════════ */

import { existsSync } from "node:fs";

const { RELEASE_CATALOG, releaseFingerprint, resolveRelease, validateCatalog, PUBLISHED_FINGERPRINTS } = await import("../../src/lib/discover/catalog.ts");
const { FEATURE_INVENTORY } = await import("../../src/lib/discover/inventory.ts");
const { RELEASE_NOTES } = await import("../../src/lib/discover/release-notes.ts");
const { PR_LEDGER, coverageOf, isReleased, ledgerSummary, RELEASE_BOUNDARY } = await import("../../src/lib/discover/pr-ledger.ts");
const { inventoryIssues } = await import("../../src/lib/discover/validate.ts");
const { DEMONSTRATIONS } = await import("../../src/lib/discover/demonstrations.ts");

const issues = [];
const catalog = validateCatalog();
issues.push(...catalog.issues);
issues.push(...inventoryIssues(FEATURE_INVENTORY));
for (const item of [...FEATURE_INVENTORY, ...RELEASE_NOTES]) {
  for (const f of item.sourceFiles) if (!existsSync(f)) issues.push({ path: `${item.id}.sourceFiles`, code: "source", message: `${f} doesn't exist.` });
}
for (const r of PR_LEDGER.filter(isReleased)) {
  const c = coverageOf(r.number);
  if (!c.features.length && !c.releaseNotes.length) issues.push({ path: `ledger.#${r.number}`, code: "source", message: "Included but described nowhere." });
}

const releases = RELEASE_CATALOG.map((r) => {
  const resolved = resolveRelease(r);
  return {
    id: r.id,
    status: r.status,
    revision: r.revision,
    chapters: r.chapters.length,
    features: resolved.allChanges.features.length,
    notes: resolved.allChanges.notes.length,
    fingerprint: releaseFingerprint(r),
    publishedFingerprint: PUBLISHED_FINGERPRINTS[r.id]?.[r.revision] ?? null,
    manifestBytes: Buffer.byteLength(JSON.stringify(r)),
  };
});
const summary = {
  boundary: RELEASE_BOUNDARY,
  ledger: ledgerSummary(),
  inventory: { entries: FEATURE_INVENTORY.length, live: FEATURE_INVENTORY.filter((f) => f.status !== "superseded").length, superseded: FEATURE_INVENTORY.filter((f) => f.status === "superseded").length },
  releaseNotes: { entries: RELEASE_NOTES.length, studentVisible: RELEASE_NOTES.filter((n) => n.studentVisible).length },
  demonstrations: { registered: DEMONSTRATIONS.length, engineReady: DEMONSTRATIONS.filter((d) => d.readiness === "engine-ready").length },
  releases,
  issues,
};

if (process.argv.includes("--matrix")) {
  // The feature-to-PR coverage matrix for docs/discover/MERGED_PR_AUDIT.md, generated from the data.
  const placedIn = new Map();
  for (const r of RELEASE_CATALOG) for (const c of r.chapters) for (const f of c.features) placedIn.set(f.feature, c.eyebrow ?? c.id);
  console.log("| PR | Disposition | Merge commit | Features | Release notes |");
  console.log("| --- | --- | --- | --- | --- |");
  for (const r of PR_LEDGER) {
    const c = coverageOf(r.number);
    const disp = r.disposition + (r.via ? ` via #${r.via}` : "") + (r.carries ? ` (carries ${r.carries.map((n) => `#${n}`).join(", ")})` : "");
    const feats = c.features.map((id) => `\`${id}\`${placedIn.has(id) ? ` (${placedIn.get(id).replace("Chapter ", "Ch ")})` : ""}`).join(", ") || "—";
    console.log(`| #${r.number} | ${disp} | ${r.mergeCommit ? `\`${r.mergeCommit.slice(0, 10)}\`` : "—"} | ${feats} | ${c.releaseNotes.map((id) => `\`${id}\``).join(", ") || "—"} |`);
  }
  process.exit(issues.length ? 1 : 0);
}

if (process.argv.includes("--json")) console.log(JSON.stringify(summary, null, 2));
else {
  console.log(`[discover:validate] range #${RELEASE_BOUNDARY.firstPr}–#${RELEASE_BOUNDARY.lastPr}, ${summary.ledger.inspected} pull requests inspected, ${summary.ledger.released} released, ${summary.ledger.excluded} excluded`);
  console.log(`  inventory: ${summary.inventory.entries} entries (${summary.inventory.live} live, ${summary.inventory.superseded} superseded); release notes: ${summary.releaseNotes.entries} (${summary.releaseNotes.studentVisible} for students)`);
  console.log(`  demonstrations: ${summary.demonstrations.registered} registered, ${summary.demonstrations.engineReady} engine-ready`);
  for (const r of releases) console.log(`  release ${r.id} r${r.revision} ${r.status}: ${r.chapters} chapters, ${r.features} features, ${r.notes} notes, ${r.manifestBytes} bytes, fingerprint ${r.fingerprint}${r.publishedFingerprint ? ` (published ${r.publishedFingerprint})` : ""}`);
  if (issues.length) for (const i of issues) console.log(`  ✗ ${i.path} [${i.code}] ${i.message}`);
  else console.log("  ✓ no issues");
}
process.exit(issues.length ? 1 : 0);
