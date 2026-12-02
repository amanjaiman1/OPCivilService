import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { ECHO_RECEIPT_DAYS, ECHO_RECEIPT_LIMIT, receiptFor, withEchoReceipts } from "@/lib/echo-account";
import type { ChronicleData, EchoReceipt } from "@/lib/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { MemoryExecutionLock } from "@/lib/echo/orchestrator/lock";
import { approve, approvalDigest } from "@/lib/echo/actions/protocol";
import { TRANSITIONS } from "@/lib/echo/verification/lifecycle";
import { leaks } from "@/lib/echo/privacy";
import { DIARY_SECRET, TODAY, YESTERDAY } from "./echo/fixtures";
import { approveValid, AT, copyCloud, loadPhase03, proposeP3, run, state, target } from "./echo/phase03";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Phase 03 safety: replay, expiry, concurrency, the
   device's day, receipts that can't be settled, tampered parameters,
   a cloud that disagrees, and what never leaves the person's request.
   ════════════════════════════════════════════════════════════════ */

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  loadPhase03();
});

const at = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();

test("an approval expires 15 minutes after the proposal, on the host's clock", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeP3(echo, "Mark Federalism as learning");
  // Approved in time, executed too late.
  const late = await echo.execute(r, approveValid(echo, r), target(), { now: at(r.reference.now, 16) });
  assert.deepEqual(late.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "approval_expired"]]);
  // Approved too late.
  const tooLate = await echo.execute(r, approveValid(echo, r, at(r.reference.now, 20)), target());
  assert.deepEqual(tooLate.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "approval_expired"]]);
  // An approval stamped well before the proposal existed is not one.
  const early = await echo.execute(r, approveValid(echo, r, at(r.reference.now, -10)), target());
  assert.deepEqual(early.actions.map((a) => a.reasons[0]), ["approval_expired"]);
  assert.equal(state().subjects.find((s) => s.id === "polity")!.topics.find((t) => t.id === "polity-t5")!.status, "untouched");
  // Within the window it applies.
  const ok = await echo.execute(r, approveValid(echo, r), target(), { now: at(r.reference.now, 14) });
  assert.equal(ok.status, "applied");
});

test("two executions for one account never interleave: the second is refused at once", async () => {
  const lock = new MemoryExecutionLock();
  const echo = new EchoOrchestrator({ lock });
  const a = await proposeP3(echo, "Mark Federalism as learning");
  const b = await proposeP3(echo, "Add Inflation to my revision queue");
  let release!: () => void;
  const gate = new Promise<boolean>((resolve) => (release = () => resolve(true)));
  // The first waits in its cloud push, holding the lock.
  const first = echo.execute(a, approveValid(echo, a), target({ flush: () => gate, readRemote: async () => JSON.parse(JSON.stringify(state())) }));
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(lock.isHeld(a.scope.accountId), true);
  const second = await echo.execute(b, approveValid(echo, b), target());
  assert.deepEqual([second.status, second.actions.map((x) => x.reasons[0])], ["refused", ["execution_locked"]]);
  assert.equal(state().revisions.some((r) => r.topicId === "economy-t3"), false, "nothing of the second was written");
  release();
  assert.equal((await first).status, "applied");
  assert.equal(lock.isHeld(a.scope.accountId), false);
  // Afterwards the second runs.
  assert.equal((await echo.execute(b, approveValid(echo, b), target())).status, "applied");
});

test("a writer that stamps the device's day runs only when that day is the request's", async () => {
  // A new habit is created on the device's day: on another day it would start on the wrong one.
  const echo = new EchoOrchestrator();
  const r = await proposeP3(echo, "Create a habit called Evening walk every day");
  const other = await echo.execute(r, approveValid(echo, r), target(), { deviceDay: "2026-11-26" });
  assert.deepEqual(other.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "device_day_differs"]]);
  assert.equal(state().habits.some((h) => h.name === "Evening walk"), false);
  // Records dated by the request itself don't depend on the device: a journal day said is the day written.
  const study = await proposeP3(echo, "Studied Geography for 2 hours yesterday");
  const fine = await echo.execute(study, approveValid(echo, study), target(), { deviceDay: "2026-11-26" });
  assert.equal(fine.status, "applied");
  const same = await echo.execute(r, approveValid(echo, r), target(), { deviceDay: TODAY });
  assert.equal(same.status, "applied");
});

test("a receipt whose record changed since is never applied again, and says so", async () => {
  const { result } = await run("Mark Federalism as learning");
  // Someone sets it back by hand, then the same approval comes back on a fresh page.
  state().setTopicProgress("polity", "polity-t5", "untouched", 0);
  const fresh = new EchoOrchestrator();
  const replay = await fresh.execute(result, approveValid(fresh, result), target());
  assert.deepEqual(replay.actions.map((a) => [a.state, a.reasons]), [["already_applied", ["receipt_unresolved"]]]);
  assert.equal(state().subjects.find((s) => s.id === "polity")!.topics.find((t) => t.id === "polity-t5")!.status, "untouched", "the person's own change stands");
});

test("a restore from an older backup: the change is gone with its receipt; the session's ledger still stops a replay, and the approval expires", async () => {
  const before = JSON.parse(JSON.stringify(state())) as ChronicleData;
  const echo = new EchoOrchestrator();
  const { result } = await run("I read 20 more pages of Spectrum", { echo });
  // Data Guardian puts the account back as it was before the change (no receipt either).
  loadPhase03(before);
  assert.equal(state().profile.echo?.receipts?.length ?? 0, 0);
  // The same session replays: its ledger still knows.
  const replay = await echo.execute(result, approveValid(echo, result), target());
  assert.deepEqual(replay.actions.map((a) => a.state), ["already_applied"]);
  // A fresh page, past the window: refused, never re-applied.
  const later = await new EchoOrchestrator().execute(result, approveValid(echo, result), target(), { now: at(result.reference.now, 30) });
  assert.deepEqual(later.actions.map((a) => a.reasons[0]), ["approval_expired"]);
  assert.equal(state().books.find((b) => b.id === "book-spectrum")!.currentPage, 80);
});

test("parameters that came back changed are refused, even with a digest made over them", async () => {
  const echo = new EchoOrchestrator();
  const r = structuredClone(await proposeP3(echo, "Set my confidence in Parliament to 80 percent"));
  const p = r.proposals[0];
  if (p.params?.action === "topic.progress.set") (p.params as { confidence: number }).confidence = 400;
  // A tampered result approved as if it were genuine: the digest matches what was tampered with.
  const a = approve(r, [p.proposalId], AT);
  assert.ok("digest" in a && a.digest === approvalDigest(r.batchId, r.scope, [p]));
  const report = await echo.execute(r, a as never, target());
  assert.deepEqual(report.actions.map((x) => [x.state, x.reasons[0]]), [["refused", "invalid_params"]]);
  assert.equal(state().subjects.find((s) => s.id === "polity")!.topics.find((t) => t.id === "polity-t3")!.confidence, 0);
});

test("the lifecycle: pending_sync while the cloud hasn't confirmed, conflicted when its copy differs", async () => {
  const pending = await run("Mark Federalism as learning", { target: { flush: async () => false, readRemote: async () => null } });
  assert.deepEqual(pending.report.actions.map((a) => [a.state, a.remote, a.reasons.includes("cloud_not_confirmed")]), [["pending_sync", "not_confirmed", true]]);
  loadPhase03();
  // Another device changed the same subject at the same time: the cloud's copy isn't the device's.
  const cloud = copyCloud();
  const conflicted = await run("Mark Federalism as learning", {
    target: {
      flush: cloud.flush,
      readRemote: async () => {
        const c = (await cloud.readRemote())!;
        c.subjects = c.subjects.map((s) => (s.id === "polity" ? { ...s, topics: s.topics.map((t) => (t.id === "polity-t5" ? { ...t, status: "revised" as const } : t)) } : s));
        return c;
      },
    },
  });
  assert.deepEqual(conflicted.report.actions.map((a) => [a.state, a.remote, a.reasons.includes("concurrent_change")]), [["conflicted", "mismatch", true]]);
  assert.equal(conflicted.report.status, "conflicted");
  assert.deepEqual(conflicted.report.actions[0].history, ["proposed", "validated", "approved", "applying", "applied_locally", "pending_sync", "cloud_synchronized", "conflicted"]);
  // Every transition is one the lifecycle allows.
  for (const [from, tos] of Object.entries(TRANSITIONS)) for (const to of tos) assert.ok(to in TRANSITIONS, `${from} → ${to}`);
});

test("a write that touches more than it should is a verification failure", async () => {
  // A store whose addTopic also renames another topic: the read-back catches it.
  const leaky = {
    getState: () => {
      const s = state();
      return {
        ...s,
        addTopic: (subjectId: string, name: string) => {
          const id = s.addTopic(subjectId, name);
          state().updateTopic("polity", "polity-t2", { name: "Directive Principles" });
          return id;
        },
      };
    },
  };
  const { report } = await run("Add a topic called Constitutional Morality under Polity", { target: { store: leaky as never } });
  assert.deepEqual(report.actions.map((a) => [a.state, a.local, a.reasons[0]]), [["verification_failed", "mismatch", "content_mismatch"]]);
});

test("receipts are kept for a week and at most 200, measured from the request's time", () => {
  const now = "2026-11-25T12:00:00.000Z";
  const old: EchoReceipt = { id: "old", at: "2026-11-10T12:00:00.000Z", r: "goal:x" };
  const recent: EchoReceipt = { id: "recent", at: "2026-11-24T12:00:00.000Z", r: "goal:x" };
  const kept = withEchoReceipts({ v: 1, receipts: [old] }, [recent], now);
  assert.deepEqual(kept.receipts!.map((r) => r.id), ["recent"]);
  assert.equal(ECHO_RECEIPT_DAYS, 7);
  const many = Array.from({ length: 250 }, (_, i) => ({ id: `r${String(i).padStart(3, "0")}`, at: new Date(Date.parse(now) - (250 - i) * 1000).toISOString(), r: "x" }));
  const capped = withEchoReceipts(undefined, many, now);
  assert.equal(capped.receipts!.length, ECHO_RECEIPT_LIMIT);
  assert.equal(capped.receipts![0].id, "r050", "the oldest go first");
  assert.equal(receiptFor(capped, "r249")?.id, "r249");
  // The same receipt twice is one.
  assert.equal(withEchoReceipts(capped, [many[249]], now).receipts!.length, ECHO_RECEIPT_LIMIT);
});

test("what was said never reaches the diagnostics, and the diary is never read", async () => {
  const echo = new EchoOrchestrator();
  const text = "Record a conceptual mistake in Polity about Article 32. I wrongly thought that only High Courts issue writs. Create a diary entry titled Private Thoughts. I was anxious about prelims.";
  const r = await proposeP3(echo, text);
  assert.deepEqual(leaks(r.diagnostics, ["Article 32", "High Courts", "Private Thoughts", "anxious", "prelims"]), []);
  // The diary entry's words appear only in the parameters that save it.
  const diary = r.proposals.find((p) => p.module === "diary")!;
  assert.equal(diary.source.text, "[diary entry]");
  assert.deepEqual(leaks({ ...r, proposals: r.proposals.map((p) => ({ ...p, params: null })) }, ["anxious about prelims", "Private Thoughts"]), []);
  // The account's existing diary entry was never in the context.
  assert.deepEqual(leaks(r, [DIARY_SECRET]), []);
  const report = await echo.execute(r, approveValid(echo, r), target());
  assert.deepEqual(leaks(report, [DIARY_SECRET, "anxious", "Private Thoughts"]), []);
});

test("health notes need the health permission: without it nothing is read or written", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeP3(echo, "Add a health note: knee pain after the run", { permissions: { health: false, diary: false } });
  assert.deepEqual([r.proposals[0].state, r.proposals[0].reasons.includes("health_permission_required")], ["invalid", true]);
  assert.equal(state().lifeLog.find((l) => l.date === TODAY)?.note, undefined);
});

test("a connected habit is never ticked, and a correction marks its day missed, never done", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeP3(echo, "completed my meditation habit");
  assert.deepEqual([r.proposals.length, r.notices.map((n) => n.code)], [0, ["habit_updates_automatically"]]);
  const { report } = await run("I didn't complete my meditation habit yesterday");
  assert.equal(report.status, "applied");
  const h = state().habits.find((x) => x.id === "meditate")!;
  assert.equal(h.overrides?.[YESTERDAY]?.kind, "missed");
  assert.equal(h.log[YESTERDAY], undefined);
});
