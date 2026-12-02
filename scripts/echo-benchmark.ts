/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — npm run echo:bench
   Runs the dev and held-out corpora on synthetic accounts and prints
   accuracy per category (passed / cases, counted), the failures, and
   propose latency on small, medium and large accounts. Offline: no
   network, no model, no real data.
   ════════════════════════════════════════════════════════════════ */

import { DEV, HELDOUT, KNOWN_HELDOUT_FAILURES } from "../tests/echo/corpus";
import { latency, runBench } from "../tests/echo/bench";

const pct = (passed: number, cases: number) => (cases ? `${((passed / cases) * 100).toFixed(1)}%` : "n/a");

async function main() {
  const report = await runBench([...DEV, ...HELDOUT]);
  const categories = [...new Set(report.results.map((r) => r.category))];
  console.log("\nProject Echo — interpretation benchmark (deterministic rules, synthetic medium account)\n");
  console.log("| Category | Dev passed | Dev cases | Held-out passed | Held-out cases |");
  console.log("|---|---|---|---|---|");
  for (const c of categories) {
    const d = report.bySet.dev[c] ?? { passed: 0, cases: 0 };
    const h = report.bySet.heldout[c] ?? { passed: 0, cases: 0 };
    console.log(`| ${c} | ${d.passed} (${pct(d.passed, d.cases)}) | ${d.cases} | ${h.passed} (${pct(h.passed, h.cases)}) | ${h.cases} |`);
  }
  const t = report.totals;
  console.log(`| **all** | ${t.dev.passed} (${pct(t.dev.passed, t.dev.cases)}) | ${t.dev.cases} | ${t.heldout.passed} (${pct(t.heldout.passed, t.heldout.cases)}) | ${t.heldout.cases} |`);
  const failures = report.results.filter((r) => !r.passed);
  if (failures.length) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`- ${f.id}${KNOWN_HELDOUT_FAILURES[f.id] ? " (recorded)" : " (NEW)"}: ${f.problems.join("; ")}`);
  }
  const lat = await latency("Yesterday I studied Polity for three hours, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.", 30);
  console.log("\nPropose latency, demo sentence, cold caches (fresh copy of the account each run), 30 runs:\n");
  console.log("| Account | Records | Median ms | p95 ms | Max ms |");
  console.log("|---|---|---|---|---|");
  for (const [size, v] of Object.entries(lat)) console.log(`| ${size} | ${v.records} | ${v.median.toFixed(2)} | ${v.p95.toFixed(2)} | ${v.max.toFixed(2)} |`);
  const unexpected = failures.filter((f) => !KNOWN_HELDOUT_FAILURES[f.id]);
  const security = failures.filter((f) => f.category === "security");
  if (unexpected.length || security.length) {
    console.error(`\n${unexpected.length} unexpected failure(s), ${security.length} security failure(s).`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
