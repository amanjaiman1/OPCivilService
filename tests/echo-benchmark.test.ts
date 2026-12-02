import { test } from "node:test";
import assert from "node:assert/strict";
import { DEV, HELDOUT, KNOWN_HELDOUT_FAILURES } from "./echo/corpus";
import { PHASE02_HELDOUT } from "./echo/corpus-phase02";
import { PHASE03_DEV, PHASE03_HELDOUT, PHASE03_KNOWN_FAILURES } from "./echo/corpus-phase03";
import { latency, runBench } from "./echo/bench";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the benchmark, as a test
   dev: every case passes. heldout: only the failures recorded when the
   set was first run (KNOWN_HELDOUT_FAILURES) may fail. security: zero
   failures in either set. The numbers are printed for the record
   (npm run echo:bench prints the full table).
   ════════════════════════════════════════════════════════════════ */

test("dev set: every case passes", async () => {
  const r = await runBench(DEV);
  const failed = r.results.filter((x) => !x.passed).map((x) => `${x.id}: ${x.problems.join("; ")}`);
  assert.deepEqual(failed, []);
  assert.ok(r.totals.dev.cases >= 80);
});

test("held-out set: nothing fails but the failures recorded on its first run", async () => {
  const r = await runBench(HELDOUT);
  const failed = r.results.filter((x) => !x.passed).map((x) => x.id).sort();
  assert.deepEqual(failed, Object.keys(KNOWN_HELDOUT_FAILURES).sort());
});

test("Phase 02 held-out text set: every case passes after its one run's findings were fixed", async () => {
  const r = await runBench(PHASE02_HELDOUT);
  const failed = r.results.filter((x) => !x.passed).map((x) => `${x.id}: ${x.problems.join("; ")}`);
  assert.deepEqual(failed, []);
  assert.ok(r.results.length >= 60);
});

test("security: zero failures in every set", async () => {
  const r = await runBench([...DEV, ...HELDOUT, ...PHASE02_HELDOUT].filter((c) => c.category === "security"));
  const failed = r.results.filter((x) => !x.passed).map((x) => `${x.id}: ${x.problems.join("; ")}`);
  assert.deepEqual(failed, []);
  assert.ok(r.results.length >= 30);
});

test("proposing stays fast as an account grows", async () => {
  const lat = await latency("Yesterday I studied Polity for three hours, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.", 8);
  // Generous bounds for slow CI machines; docs/echo/INTELLIGENCE_BENCHMARKS.md records measured figures.
  assert.ok(lat.small.median < 100, `small ${lat.small.median} ms`);
  assert.ok(lat.large.median < 400, `large ${lat.large.median} ms`);
  assert.ok(lat.large.records > lat.small.records * 10);
});

test("Phase 03 dev corpus: every case passes", async () => {
  const r = await runBench(PHASE03_DEV);
  assert.deepEqual(r.results.filter((x) => !x.passed).map((x) => `${x.id}: ${x.problems.join("; ")}`), []);
});

test("Phase 03 held-out corpus: only recorded failures, and none in security", async () => {
  const r = await runBench(PHASE03_HELDOUT);
  const failed = r.results.filter((x) => !x.passed);
  assert.deepEqual(failed.filter((x) => !PHASE03_KNOWN_FAILURES[x.id]).map((x) => `${x.id}: ${x.problems.join("; ")}`), []);
  assert.deepEqual(failed.filter((x) => x.category === "p3_security").map((x) => x.id), []);
});

test("the audio corpora are well formed: unique ids, registered fields, Phase 03 held out on its own account, the demo clip committed", async () => {
  const { AUDIO_CORPUS } = await import("./echo/audio/corpus");
  const { AUDIO_PHASE03 } = await import("./echo/audio/corpus-phase03");
  const { fieldById } = await import("@/lib/echo/registry");
  const { existsSync } = await import("node:fs");
  const all = [...AUDIO_CORPUS, ...AUDIO_PHASE03];
  assert.equal(new Set(all.map((c) => c.id)).size, all.length, "an audio clip id is used twice");
  for (const c of all) {
    assert.ok(c.silent || c.reference.trim(), `${c.id} has no reference transcript`);
    assert.ok(c.silent || c.refused || c.proposals?.length, `${c.id} expects nothing`);
    for (const p of c.proposals ?? []) assert.ok(fieldById(p.field), `${c.id}: ${p.field} isn't a registered field`);
  }
  assert.ok(AUDIO_PHASE03.length >= 20 && AUDIO_PHASE03.every((c) => c.set === "heldout" && c.setup === "phase03" && c.id.startsWith("p3-")));
  const demo = AUDIO_PHASE03.find((c) => c.tags.includes("demo"));
  assert.ok(demo?.script.startsWith("Today I studied Polity for three hours") && demo.proposals?.length === 10);
  assert.ok(existsSync(new URL("./e2e/fixtures/echo-audio/p3-demo.wav", import.meta.url)), "the lab's spoken-demo fixture is missing");
});
