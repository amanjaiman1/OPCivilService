import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { createAccountTemplate } from "@/lib/seed";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import { answerQuestion, type AwarenessData } from "@/lib/nexus/awareness";
import { discoverCatalogue, exampleNames, SHORTCUTS } from "@/lib/nexus/suggestions";
import type { ChronicleData } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY } from "./echo/fixtures";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — every example Discover Echo shows, run for real
   On a brand-new account (the template every sign-up gets) each example
   is proposed, confirmed and saved in order through Echo's pipeline and
   the real store; on a lived-in account each one is proposed against its
   records. Questions are answered from the records. An example that
   doesn't work here fails the build before it can be shown.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("nexus-discover");
const AT = "2026-11-25T18:31:00+05:30";
const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });

function freshAccount(): ChronicleData {
  return createAccountTemplate({ name: "New student", targetExam: "UPSC CSE 2027", examDate: "2027-05-30", attemptNumber: 1, optionalSubject: "", dailyHourTarget: 8, habits: [] } as never, new Date("2026-11-20T09:00:00+05:30"));
}

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
});

test("the catalogue covers the nine kinds of thing Echo does, and the welcome shows four of them", () => {
  const cats = discoverCatalogue(exampleNames(freshAccount(), TODAY));
  assert.deepEqual(cats.map((c) => c.id), ["daily", "goals", "habits", "health", "topics", "planning", "progress", "focus", "library"]);
  assert.ok(cats.every((c) => c.examples.length >= 2));
  assert.equal(SHORTCUTS.length, 4);
  for (const s of SHORTCUTS) assert.ok(cats.some((c) => c.id === s.id));
});

test("on a brand-new account, every example is proposed, confirmed and saved, in order", async () => {
  useChronicle.setState({ ...blankChronicleState(), ...freshAccount() });
  const names = exampleNames(state() as unknown as AwarenessData, TODAY);
  const echo = new EchoOrchestrator();
  let n = 0;
  for (const cat of discoverCatalogue(names)) {
    for (const ex of cat.examples) {
      if (ex.kind === "ask") {
        const a = answerQuestion(ex.text, state() as unknown as AwarenessData, TODAY, { health: true });
        assert.ok(a && a.kind !== "unsupported", `${ex.text}: answered`);
        continue;
      }
      const r = await echo.propose(request(ex.text, { account: ID, permissions: ALL_PERMISSIONS, requestId: `ex-${n++}` }), snapshot());
      assert.ok(r.proposals.length > 0, `${ex.text}: ${r.status} ${r.reasons}`);
      // Valid, or already recorded by an earlier example (the duplicate check doing its job).
      for (const p of r.proposals) assert.ok(p.state === "valid" || (p.state === "noop" && p.reasons.includes("already_recorded")), `${ex.text}: ${p.fieldId} ${p.state} ${p.reasons}`);
      const valid = r.proposals.filter((p) => p.state === "valid");
      if (!valid.length) continue;
      const approval = echo.approve(r, valid.map((p) => p.proposalId), AT);
      if ("refused" in approval) throw new Error(`${ex.text}: ${approval.refused}`);
      const report = await echo.execute(r, approval, target(), { now: AT });
      assert.equal(report.status, "applied", `${ex.text}: ${JSON.stringify(report.actions.map((a) => [a.action, a.state, a.reasons]))}`);
    }
  }
  assert.ok(n >= 15, `ran ${n} examples`);
});

test("on a lived-in account, every example is understood: saved as it is, or one clear question", async () => {
  const d = data();
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(d) });
  const names = exampleNames(d, TODAY);
  const echo = new EchoOrchestrator();
  for (const cat of discoverCatalogue(names)) {
    for (const ex of cat.examples) {
      if (ex.kind === "ask") {
        const a = answerQuestion(ex.text, d as unknown as AwarenessData, TODAY, { health: true });
        assert.ok(a && a.kind !== "unsupported", ex.text);
        continue;
      }
      const r = await echo.propose(request(ex.text, { account: ID, permissions: ALL_PERMISSIONS }), snapshot());
      assert.notEqual(r.status, "refused", ex.text);
      for (const p of r.proposals) {
        const ok = p.state === "valid" || p.state === "noop" || ((p.state === "ambiguous" || p.state === "needs_info") && p.options.length > 0);
        assert.ok(ok, `${ex.text}: ${p.fieldId} ${p.state} ${p.reasons}`);
      }
    }
  }
});
