import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, STORE_VERSION, useChronicle } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine } from "@/lib/sync/engine";
import { MemoryCloud, memoryBase } from "./echo/cloud";
import { activityEvents } from "@/lib/habit-engine";
import { bucketRevisions } from "@/lib/revision";
import type { ChronicleData } from "@/lib/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { approvalDigest, type EchoApproval } from "@/lib/echo/actions/protocol";
import type { EchoStorePort } from "@/lib/echo/actions/adapters";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoResult } from "@/lib/echo/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY, YESTERDAY } from "./echo/fixtures";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — execution, on a synthetic account only
   The real store, with its real trusted actions, and the real sync
   engine against an in-memory cloud. Nothing here touches a real
   account: the account id carries the synthetic prefix and the cloud
   is a Map in this file.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("exec-a");
const AT = "2026-11-25T18:31:00+05:30";
const DEMO = "Yesterday I studied two more hours of Polity, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.";

const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (over: Partial<SyntheticTarget> = {}): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1, ...over });

async function proposeHere(echo: EchoOrchestrator, text: string, opts: Parameters<typeof request>[1] = {}): Promise<EchoResult> {
  return echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS, ...opts }), snapshot());
}
function approveAll(echo: EchoOrchestrator, r: EchoResult): EchoApproval {
  const a = echo.approve(r, r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId), AT);
  if ("refused" in a) throw new Error(a.refused);
  return a;
}
const polityMinutes = (date: string) => (state().journal.find((j) => j.date === date)?.blocks ?? []).filter((b) => b.subjectId === "polity").reduce((a, b) => a + b.hours * 60, 0);

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data()) });
});

test("the demo end to end: applied through the store's own actions, read back, and confirmed in the cloud", async () => {
  const cloud = new MemoryCloud();
  const adapter = chronicleStoreAdapter(ID);
  cloud.seed(adapter.read());
  const engine = new SyncEngine({ transport: cloud.transport(), store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  assert.equal(await engine.start(), true);

  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, DEMO);
  assert.equal(r.status, "ok");
  assert.equal(r.proposals.length, 4);
  const report = await echo.execute(r, approveAll(echo, r), target({ flush: () => engine.flush(5_000), readRemote: async () => (cloud.row?.data ?? null) as never }));
  engine.stop();

  assert.equal(report.status, "applied");
  assert.equal(report.atomic, false);
  for (const a of report.actions) {
    assert.equal(a.state, "content_verified", `${a.action}: ${a.reasons}`);
    assert.equal(a.local, "verified");
    assert.equal(a.remote, "verified");
    // Phase 03 names the steps in between: validated before approval, and the cloud's push and confirmation.
    assert.deepEqual(a.history, ["proposed", "validated", "approved", "applying", "applied_locally", "pending_sync", "cloud_synchronized", "content_verified"]);
  }
  // The store holds it, and so does the cloud.
  assert.equal(polityMinutes(YESTERDAY), 300);
  const cloudDay = (cloud.row!.data.journal as ChronicleData["journal"]).find((j) => j.date === YESTERDAY)!;
  assert.equal(cloudDay.blocks.filter((b) => b.subjectId === "polity").reduce((a, b) => a + b.hours, 0), 5);
  assert.equal(cloud.saves, 1, "one sync after the writes");
  // What the app works out by itself followed, through its own code.
  const rev = state().revisions.find((x) => x.id === "rev-fr")!;
  assert.equal(rev.lastRevised, YESTERDAY);
  assert.ok(bucketRevisions([rev], TODAY).upcoming.length === 1);
  const item = state().plans[0].items!.find((i) => i.id === "item-gandhi")!;
  assert.deepEqual([item.status, item.completedOn, item.journalDates], ["completed", YESTERDAY, [YESTERDAY]]);
  assert.equal(state().lifeLog.find((l) => l.date === YESTERDAY)?.waterLiters, 3);
  const events = activityEvents(state());
  assert.ok(events.some((e) => e.date === YESTERDAY && e.kind === "revisionPass"));
});

test("a new journal day gets the journal's defaults and is marked accomplished, as the composer does", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Studied Geography for 2 hours on 2026-09-01");
  const report = await echo.execute(r, approveAll(echo, r), target());
  assert.equal(report.status, "applied");
  const day = state().journal.find((j) => j.date === "2026-09-01")!;
  assert.deepEqual([day.totalHours, day.mood, day.blocks], [2, 3, [{ subjectId: "geography", hours: 2 }]]);
  assert.ok(state().accomplished.includes("2026-09-01"));
  assert.equal(report.actions[0].local, "verified");
  assert.equal(report.actions[0].remote, "not_available");
  assert.equal(report.actions[0].state, "applied_locally", "not called verified without the cloud");
});

test("retrying after a partial failure applies only what didn't apply", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Yesterday I studied two more hours of Polity and drank another litre of water");
  const approval = approveAll(echo, r);
  const failing: EchoStorePort = {
    getState: () => ({ ...useChronicle.getState(), upsertLifeEntry: () => { throw new Error("storage full"); } }),
  };
  const first = await echo.execute(r, approval, target({ store: failing }));
  assert.equal(first.status, "partially_applied");
  assert.deepEqual(first.actions.map((a) => [a.action, a.state]), [["journal.day.apply", "applied_locally"], ["life.day.apply", "failed"]]);
  assert.ok(first.actions[1].reasons.includes("writer_error"));
  assert.equal(polityMinutes(YESTERDAY), 300);
  assert.equal(state().lifeLog.find((l) => l.date === YESTERDAY)?.waterLiters, 2);

  const second = await echo.execute(r, approval, target());
  assert.deepEqual(second.actions.map((a) => a.state), ["already_applied", "applied_locally"]);
  assert.equal(polityMinutes(YESTERDAY), 300, "not 420: the journal write isn't repeated");
  assert.equal(state().lifeLog.find((l) => l.date === YESTERDAY)?.waterLiters, 3);
  // And again: nothing at all.
  const third = await echo.execute(r, approval, target());
  assert.deepEqual(third.actions.map((a) => a.state), ["already_applied", "already_applied"]);
});

test("resubmitting the same request after it was applied proposes nothing new", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Add two hours of Polity yesterday", { requestId: "same-utterance" });
  await echo.execute(r, approveAll(echo, r), target());
  const again = await proposeHere(echo, "Add two hours of Polity yesterday", { requestId: "same-utterance" });
  assert.deepEqual(again.proposals.map((p) => [p.state, p.reasons.includes("already_applied")]), [["noop", true]]);
  assert.equal(polityMinutes(YESTERDAY), 300);
});

test("a record that changed after the proposal is not overwritten", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Yesterday I studied two more hours of Polity and drank another litre of water");
  // Someone edits yesterday's journal in another tab.
  const day = state().journal.find((j) => j.date === YESTERDAY)!;
  state().saveJournalEntry({ entry: { ...day, blocks: [...day.blocks, { subjectId: "economy", hours: 1 }], totalHours: 4 } });
  const report = await echo.execute(r, approveAll(echo, r), target());
  assert.deepEqual(report.actions.map((a) => [a.action, a.state, a.reasons[0]]), [["journal.day.apply", "refused", "stale_precondition"], ["life.day.apply", "applied_locally", undefined]]);
  assert.equal(polityMinutes(YESTERDAY), 180);
});

test("duplicate ids, missing approvals, conflicts and dependencies are refused", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Studied Economy for 2 hours, then another hour");
  const [first, second] = r.proposals;
  const approval = approveAll(echo, r);
  const dup = await echo.execute(r, { ...approval, proposalIds: [first.proposalId, first.proposalId] }, target());
  assert.ok(dup.actions.every((a) => a.state === "refused" && a.reasons.includes("duplicate_action_id")));
  // Approving the second without the first it builds on.
  const partial = { ...approval, proposalIds: [second.proposalId], digest: approvalDigest(r.batchId, r.scope, [second]) };
  const dep = await echo.execute(r, partial, target());
  assert.deepEqual(dep.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "dependency_failed"]]);
  // Not in the result at all.
  const ghost = await echo.execute(r, { ...approval, proposalIds: ["ep_nothing"], digest: approvalDigest(r.batchId, r.scope, []) }, target());
  assert.deepEqual(ghost.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "not_approved"]]);
  assert.equal(state().journal.find((j) => j.date === TODAY)!.blocks.some((b) => b.subjectId === "economy"), false);
  // Conflicting proposals can't be approved in the first place.
  const conflict = await proposeHere(echo, "Set polity to 2 hours today. Set polity to 3 hours today.");
  assert.deepEqual(echo.approve(conflict, [conflict.proposals[0].proposalId], AT), { refused: "not_approved", proposalId: conflict.proposals[0].proposalId });
});

test("only approved proposals run", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Studied Geography for 2 hours and drank another litre of water");
  const [geo, water] = r.proposals;
  const a = echo.approve(r, [water.proposalId], AT);
  assert.ok("digest" in a);
  const report = await echo.execute(r, a as EchoApproval, target());
  assert.deepEqual(report.actions.map((x) => x.proposalId), [water.proposalId]);
  assert.equal(state().journal.find((j) => j.date === TODAY)!.blocks.some((b) => b.subjectId === "geography"), false);
  assert.ok(geo.state === "valid");
});

test("an approval that doesn't match what was shown is refused, and nothing is written", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Yesterday I studied two more hours of Polity");
  const approval = approveAll(echo, r);
  const tampered = structuredClone(r);
  const p = tampered.proposals[0];
  if (p.params?.action === "journal.day.apply" && p.params.studyMinutes) p.params.studyMinutes.minutes = 600;
  const report = await echo.execute(tampered, approval, target());
  assert.ok(report.actions.every((a) => a.state === "refused" && a.reasons.includes("approval_mismatch")));
  assert.equal(polityMinutes(YESTERDAY), 180);
  const wrongBatch = await echo.execute(r, { ...approval, batchId: "eb_other" }, target());
  assert.ok(wrongBatch.actions.every((a) => a.reasons.includes("approval_mismatch")));
  // Made under another version of the registry: the fields may mean something else now.
  const older = { ...r, registryVersion: "2026-01-01.1", proposals: r.proposals.map((x) => ({ ...x, registryVersion: "2026-01-01.1" })) };
  const stale = await echo.execute(older, approval, target());
  assert.ok(stale.actions.every((a) => a.state === "refused" && a.reasons.includes("registry_version_mismatch")));
  assert.equal(polityMinutes(YESTERDAY), 180);
});

test("an action outside the allowlist is refused even when the digest matches", async () => {
  const echo = new EchoOrchestrator();
  const r = structuredClone(await proposeHere(echo, "Yesterday I studied two more hours of Polity"));
  const p = r.proposals[0] as unknown as { action: string; params: { action: string } };
  p.action = "journal.day.delete";
  p.params.action = "journal.day.delete";
  const approval: EchoApproval = { protocol: "echo.approval/1", batchId: r.batchId, scope: r.scope, proposalIds: [r.proposals[0].proposalId], digest: approvalDigest(r.batchId, r.scope, r.proposals), approvedAt: AT };
  const report = await echo.execute(r, approval, target());
  assert.deepEqual(report.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "unknown_action"]]);
  assert.equal(polityMinutes(YESTERDAY), 180);
});

test("production execution is disabled: real accounts and production targets are refused", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Yesterday I studied two more hours of Polity");
  const approval = approveAll(echo, r);
  const prod = await echo.execute(r, approval, { kind: "production", accountId: ID });
  assert.ok(prod.actions.every((a) => a.state === "refused" && a.reasons.includes("production_execution_disabled")));
  // A real-looking account, even through a synthetic-shaped target.
  const real = "5f0c7a3e-9b1d-4c2e-8f6a-1d2b3c4d5e6f";
  const rr = await echo.propose(request("Yesterday I studied two more hours of Polity", { account: real }), snapshotOf(state() as unknown as ChronicleData, real));
  const realReport = await echo.execute(rr, approveAll(echo, rr), { kind: "synthetic", accountId: real, store: useChronicle, generation: () => 1 });
  assert.ok(realReport.actions.every((a) => a.state === "refused" && a.reasons.includes("not_synthetic_account")));
  // Scope must match the target, too.
  const elsewhere = await echo.execute(r, approval, target({ accountId: accountId("someone-else") }));
  assert.ok(elsewhere.actions.every((a) => a.reasons.includes("scope_mismatch")));
  assert.equal(polityMinutes(YESTERDAY), 180);
});

test("an account switch between approval and execution stops everything", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Yesterday I studied two more hours of Polity");
  const report = await echo.execute(r, approveAll(echo, r), target({ generation: () => 2 }));
  assert.ok(report.actions.every((a) => a.reasons.includes("account_changed")));
  assert.equal(polityMinutes(YESTERDAY), 180);
});

test("a write that doesn't hold what was approved is reported as a verification failure", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "read 30 pages of Laxmikanth");
  const lying: EchoStorePort = { getState: () => ({ ...useChronicle.getState(), updateBookProgress: (id: string, page: number) => useChronicle.getState().updateBookProgress(id, page - 1) }) };
  const report = await echo.execute(r, approveAll(echo, r), target({ store: lying }));
  assert.deepEqual(report.actions.map((a) => [a.state, a.local, a.reasons[0]]), [["verification_failed", "mismatch", "content_mismatch"]]);
  assert.equal(report.status, "failed");
});

test("a cloud that doesn't confirm leaves changes applied locally, never 'verified'", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "drank another litre of water");
  const report = await echo.execute(r, approveAll(echo, r), target({ flush: async () => false, readRemote: async () => null }));
  // Phase 03: it waits for the cloud as pending_sync (applied on the device, the push not confirmed).
  assert.deepEqual(report.actions.map((a) => [a.state, a.local, a.remote]), [["pending_sync", "verified", "not_confirmed"]]);
  assert.ok(report.actions[0].reasons.includes("cloud_not_confirmed"));
});

test("cancelling before execution writes nothing", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Yesterday I studied two more hours of Polity");
  const controller = new AbortController();
  controller.abort();
  const report = await echo.execute(r, approveAll(echo, r), target(), { signal: controller.signal });
  assert.deepEqual([report.status, report.actions[0].state], ["cancelled", "cancelled"]);
  assert.equal(polityMinutes(YESTERDAY), 180);
});

test("a diary entry is written once, with its own id, and checked by digest", async () => {
  const echo = new EchoOrchestrator();
  const before = state().reflections.length;
  const r = await proposeHere(echo, "Dear diary, the mock went better than I feared.", { requestId: "diary-1" });
  const approval = approveAll(echo, r);
  const report = await echo.execute(r, approval, target());
  assert.deepEqual(report.actions.map((a) => [a.action, a.state, a.local]), [["diary.entry.create", "applied_locally", "verified"]]);
  assert.equal(state().reflections.length, before + 1);
  const written = state().reflections.find((x) => x.id.startsWith("rf_echo_"))!;
  assert.equal(written.content, "the mock went better than I feared.");
  // A fresh orchestrator (empty ledger) still won't write it twice: the id is already there.
  const again = await new EchoOrchestrator().execute(r, approval, target());
  assert.deepEqual(again.actions.map((a) => a.state), ["already_applied"]);
  assert.equal(state().reflections.length, before + 1);
});

test("ecosystem regression: records Echo writes are read by the app's features like any others", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeHere(echo, "Studied Geography for 3 hours today. Read the newspaper today. completed the first 25 answers milestone. my answer writing goal is at 20 in total.");
  const report = await echo.execute(r, approveAll(echo, r), target());
  assert.equal(report.status, "applied");
  const s = state();
  const events = activityEvents(s);
  assert.ok(events.some((e) => e.date === TODAY && e.kind === "study"), "the habit engine sees the study");
  assert.equal(s.habits.find((h) => h.id === "news")!.log[TODAY], true);
  const goal = s.goals.find((g) => g.id === "g-answers")!;
  assert.deepEqual([goal.current, goal.milestones!.find((m) => m.id === "ms-25")!.doneOn], [20, TODAY]);
  assert.equal(s.journal.find((j) => j.date === TODAY)!.totalHours, 4.5);
});
