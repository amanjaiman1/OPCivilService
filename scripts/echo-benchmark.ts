/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — npm run echo:bench
   Runs the dev and held-out corpora on synthetic accounts and prints
   accuracy per category (passed / cases, counted), the failures, and
   propose latency on small, medium and large accounts. Offline: no
   network, no model, no real data.
   ════════════════════════════════════════════════════════════════ */

import { DEV, HELDOUT, KNOWN_HELDOUT_FAILURES } from "../tests/echo/corpus";
import { PHASE03_DEV, PHASE03_FIRST_RUN, PHASE03_HELDOUT, PHASE03_KNOWN_FAILURES } from "../tests/echo/corpus-phase03";
import { latency, proposalScores, runBench } from "../tests/echo/bench";
import { phase03Data } from "../tests/echo/fixtures";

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
  // ── Phase 03: commands and dictation on the Phase 03 account (corpus v3) ──
  const p3 = await runBench([...PHASE03_DEV, ...PHASE03_HELDOUT]);
  const p3cats = [...new Set(p3.results.map((r) => r.category))];
  console.log("\nPhase 03 — commands and dictation (corpus v3, synthetic Phase 03 account)\n");
  console.log("| Category | Dev passed | Dev cases | Held-out passed | Held-out cases |");
  console.log("|---|---|---|---|---|");
  for (const c of p3cats) {
    const d = p3.bySet.dev[c] ?? { passed: 0, cases: 0 };
    const h = p3.bySet.heldout[c] ?? { passed: 0, cases: 0 };
    console.log(`| ${c} | ${d.passed} (${pct(d.passed, d.cases)}) | ${d.cases} | ${h.passed} (${pct(h.passed, h.cases)}) | ${h.cases} |`);
  }
  const p3t = p3.totals;
  console.log(`| **all** | ${p3t.dev.passed} (${pct(p3t.dev.passed, p3t.dev.cases)}) | ${p3t.dev.cases} | ${p3t.heldout.passed} (${pct(p3t.heldout.passed, p3t.heldout.cases)}) | ${p3t.heldout.cases} |`);
  const score = (rs: typeof p3.results) => {
    const x = proposalScores(rs);
    return `recall ${x.matched}/${x.expected} (${pct(x.matched, x.expected)}), precision ${x.matched}/${x.got} (${pct(x.matched, x.got)})`;
  };
  const held3 = p3.results.filter((r) => r.set === "heldout");
  console.log(`\nProposals, held-out: ${score(held3)}; multi-intent only: ${score(held3.filter((r) => r.category === "p3_multi_intent"))}.`);
  const fr = PHASE03_FIRST_RUN;
  console.log(`Held-out first run, before any change made for it: ${fr.passed}/${fr.cases} (${pct(fr.passed, fr.cases)}); proposals recall ${fr.proposals.matched}/${fr.proposals.expected} (${pct(fr.proposals.matched, fr.proposals.expected)}), multi-intent recall ${fr.multiIntent.matched}/${fr.multiIntent.expected} (${pct(fr.multiIntent.matched, fr.multiIntent.expected)}).`);
  const p3failures = p3.results.filter((r) => !r.passed);
  if (p3failures.length) {
    console.log("\nPhase 03 failures:");
    for (const f of p3failures) console.log(`- ${f.id}${PHASE03_KNOWN_FAILURES[f.id] ? " (recorded)" : " (NEW)"}: ${f.problems.join("; ")}`);
  }
  const demo = "Today I studied Polity for three hours and another two hours of History. I completed Fundamental Rights, revised Parliament, drank one more litre of water, ran four kilometres, completed my meditation habit, scored 110 out of 200 in my Prelims GS mock and finished my weekly History objective. I also read thirty more pages of Spectrum. Record my biggest achievement as completing Modern History.";
  // On the Phase 03 account (its books, mocks, goals and habits) with every permission, as the demo needs.
  const lat3 = await latency(demo, 30, { data: phase03Data, permissions: { health: true, diary: true } });
  const m = lat3.medium;
  console.log(`\nPropose latency, the Phase 03 mandatory demo on the Phase 03 account (${m.clauses} clauses, ${m.proposals} proposals writing to ${m.modules.length} modules: ${m.modules.join(", ")}), cold caches, 30 runs:\n`);
  console.log("| Account | Records | Clauses | Proposals | Median ms | p95 ms | Max ms |");
  console.log("|---|---|---|---|---|---|---|");
  for (const [size, v] of Object.entries(lat3)) console.log(`| ${size} | ${v.records} | ${v.clauses} | ${v.proposals} | ${v.median.toFixed(2)} | ${v.p95.toFixed(2)} | ${v.max.toFixed(2)} |`);

  const unexpected = [...failures.filter((f) => !KNOWN_HELDOUT_FAILURES[f.id]), ...p3failures.filter((f) => !PHASE03_KNOWN_FAILURES[f.id])];
  const security = [...failures, ...p3failures].filter((f) => f.category === "security" || f.category === "p3_security");
  if (unexpected.length || security.length) {
    console.error(`\n${unexpected.length} unexpected failure(s), ${security.length} security failure(s).`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
