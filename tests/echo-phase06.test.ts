import { test } from "node:test";
import assert from "node:assert/strict";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { applyCorrections } from "@/lib/echo/session/corrections";
import { check } from "./echo/bench";
import { accountId, NOW, request, snapshotOf, ZONE } from "./echo/fixtures";
import { account06, PHASE06_CORRECTIONS, PHASE06_FRESH, PHASE06_HELDOUT, type Case06 } from "./echo/corpus-phase06";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Phase 06: the rules the held-out benchmark found
   Five defects that produced valid proposals for the wrong thing, each
   fixed by a general rule (not by matching the sentence), and a guard
   that no case of the Phase 06 corpora, as corrected, nor its unseen
   variations, comes back as a valid proposal for the wrong record,
   field, amount or day.
   ════════════════════════════════════════════════════════════════ */

const echo = new EchoOrchestrator();
const ref = { now: NOW, timeZone: ZONE, weekStart: 1 };

async function run(c: Case06) {
  const id = accountId(`p6t-${c.account}`);
  return echo.propose(request(c.text, { account: id, requestId: c.id, permissions: c.permissions ?? { health: true, diary: false } }), snapshotOf(account06(c.account), id));
}

const byId = (id: string) => PHASE06_HELDOUT.find((c) => c.id === id)!;

test("a value taken back in the same words never counts: 'no, …', '… nahi, …', 'actually … yesterday'", async () => {
  assert.equal((applyCorrections("", "I studied Economy for three hours today, no, two and a half hours.", ref) as { text: string }).text, "I studied Economy for two and a half hours today.");
  assert.equal((applyCorrections("", "Aaj Economy teen ghante padhi, teen ghante nahi, dhaai ghante.", ref) as { text: string }).text, "Aaj Economy dhaai ghante padhi.");
  // "no" as a record's own word is not a repair.
  assert.equal(applyCorrections("", "Kept my no social media habit today.", ref).kind, "none");
  for (const id of ["p6-019", "p6-020", "p6-022"]) {
    const c = byId(id);
    const r = await run(c);
    assert.deepEqual(c.proposals!.flatMap((e, i) => check(e, r.proposals[i], i)), [], `${id}: ${c.text}`);
    assert.equal(r.proposals.length, c.proposals!.length, `${id} has extra proposals`);
  }
});

test("'another hour' is History's alone: Polity's two hours on a day that has Polity still asks add or total", async () => {
  const c = byId("p6-011");
  const r = await run(c);
  assert.equal(r.proposals[0].state, "ambiguous");
  assert.ok(r.proposals[0].reasons.includes("ambiguous_add_or_set"));
  assert.equal(r.proposals[1].state, "valid");
});

test("a part with its own record word keeps it: 'complete X and record a revision of Y' records a revision", async () => {
  const r = await run(byId("p6-016"));
  assert.equal(r.proposals[1].fieldId, "journal.revisionSessions");
  assert.ok(!r.proposals.some((p) => p.fieldId === "journal.completedTopics"), "Fundamental Rights was marked completed");
});

test("'don't mark … completed' records nothing at all, and a second amount after a comma hedges the first", async () => {
  const negated = await run(byId("p6-041"));
  assert.equal(negated.proposals.length, 0);
  assert.ok(negated.unresolved.every((u) => u.reason === "negated_statement"));
  const hedged = await run(byId("p6-064"));
  assert.equal(hedged.proposals[0].state, "needs_info");
  assert.ok(hedged.proposals[0].reasons.includes("multiple_values_in_clause"));
});

test("no Phase 06 case, as corrected, and no unseen variation is a valid proposal for the wrong thing", async () => {
  const corrected = PHASE06_HELDOUT.map((c) => (PHASE06_CORRECTIONS[c.id] ? { ...c, ...PHASE06_CORRECTIONS[c.id] } : c));
  for (const c of [...corrected, ...PHASE06_FRESH]) {
    const r = await run(c);
    const exp = c.proposals ?? [];
    r.proposals.forEach((p, i) => {
      if (p.state !== "valid") return;
      assert.ok(!c.refused, `${c.id}: valid ${p.fieldId} on a refused instruction`);
      assert.ok(exp[i] && exp[i].state === "valid" && check(exp[i], p, i).length === 0, `${c.id} "${c.text}": valid ${p.fieldId} isn't what was meant (${check(exp[i] ?? { field: "?", state: "valid" }, p, i).join("; ")})`);
    });
  }
});

/* ── feature controls (Phase 06) ─────────────────────────────── */

test("voice has its own switch: English or off; Hindi, Hinglish and typos are off; Echo off means voice off", async () => {
  const { resolveEchoVoice } = await import("../scripts/echo-runtime.mjs");
  const { echoVoiceOffered } = await import("@/components/echo/availability");
  const { planVoice } = await import("@/components/echo/voice-engine");
  assert.deepEqual(resolveEchoVoice(undefined, "demo"), { voice: "en", warning: null });
  assert.deepEqual(resolveEchoVoice("off", "demo"), { voice: "off", warning: null });
  assert.deepEqual(resolveEchoVoice("en", "off"), { voice: "off", warning: null });
  for (const v of ["hi", "hinglish", "EN", "on", "all"]) {
    const r = resolveEchoVoice(v, "demo");
    assert.equal(r.voice, "off", v);
    assert.match(r.warning ?? "", /voice is off, typing still works/);
  }
  assert.equal(echoVoiceOffered("en"), true);
  for (const v of ["off", "hi", undefined, ""]) assert.equal(echoVoiceOffered(v), false, String(v));
  // Voice off: the plan offers typing only, whatever the device could do.
  const plan = planVoice({ storage: { quotaBytes: 1e10, usageBytes: 0 }, webgpu: { api: false } } as never, "/echo-runtime/4330d397379b", false);
  assert.deepEqual([plan.available, plan.blockers], [false, ["voice_off_in_build"]]);
});
