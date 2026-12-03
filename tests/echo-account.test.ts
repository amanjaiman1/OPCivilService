import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { getActiveAccountId, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { markDemoMounted } from "@/lib/demo/mode";
import { blankChronicleState, cloudSnapshotOf, createScratchChronicle, readCloudSnapshot, STORE_VERSION, useChronicle } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine } from "@/lib/sync/engine";
import { EchoAccountRuntime, carryOver } from "@/lib/echo/runtime";
import { distribute, MemoryLedger, type AccountTarget } from "@/lib/echo/agents/distribution-agent";
import { EchoOrchestrator, type ExecutionReport } from "@/lib/echo/orchestrator";
import { commitEcho, recordsAsState } from "@/lib/echo-cloud";
import type { EchoResult } from "@/lib/echo/types";
import type { ChronicleData } from "@/lib/types";
import { createFeaturesSource, FEATURES_OFF, parseFeatures, type FeaturesState } from "@/lib/runtime-features";
import { accountBreach, createAccountHost } from "@/components/echo/account-host";
import { isolationBreach } from "@/components/echo/demo-host";
import { movedOn, reachedAccount, saveAnnouncement } from "@/components/echo/controller";
import { memoryBase } from "./echo/cloud";
import { accountClient, EchoCloud, operationFrom, REAL } from "./echo/account-cloud";
import { accountId, NOW, request, snapshotOf, YESTERDAY } from "./echo/fixtures";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — saving to a signed-in account
   The real store and its trusted actions, the real sync engine, the
   real account host and runtime, against an in-memory server that
   follows echo_commit's rules (tests/echo/account-cloud.ts; the same
   rules are proven in Postgres by supabase/tests/echo_release.sql).
   What's checked: the account changes only once the server has saved;
   a save repeated (a second press, a retry after a lost answer) applies
   once; two devices adding to one value end on the sum; a restore, the
   switches, another tab, being offline and a destructive save each stop
   it with nothing written; and a real account is never written any
   other way.
   ════════════════════════════════════════════════════════════════ */

const ENV = process.env.NEXT_PUBLIC_ECHO_MODE;
const state = () => useChronicle.getState();
const polity = (date: string, s: { journal: ChronicleData["journal"] } = state()) =>
  (s.journal.find((j) => j.date === date)?.blocks ?? []).filter((b) => b.subjectId === "polity").reduce((a, b) => a + b.hours * 60, 0);
const polityIn = (snapshot: unknown, date: string) => polity(date, snapshot as { journal: ChronicleData["journal"] });

beforeEach(() => {
  process.env.NEXT_PUBLIC_ECHO_MODE = "on";
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  markDemoMounted(false);
  setActiveAccount(REAL);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data()) });
});
afterEach(() => {
  if (ENV === undefined) delete process.env.NEXT_PUBLIC_ECHO_MODE;
  else process.env.NEXT_PUBLIC_ECHO_MODE = ENV;
  setActiveAccount(null);
});

interface DeviceOptions {
  cloud?: EchoCloud;
  lose?: number;
  online?: boolean;
  /** The controls this device read earlier, never asked again (a server that changed since). */
  staleFeatures?: boolean;
  exclusive?: "follower";
  /** Skip the pull before saving (another device saves in between). */
  noPull?: boolean;
}

async function device(opts: DeviceOptions = {}) {
  const cloud = opts.cloud ?? new EchoCloud();
  // The server's clock agrees with the device's (the approval's time is checked against it).
  cloud.serverNow = () => Date.parse(NOW);
  const adapter = chronicleStoreAdapter(REAL);
  if (!cloud.row) cloud.seed(adapter.read(), 1);
  const engine = new SyncEngine({ transport: cloud.transport(), store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  assert.equal(await engine.start(), true);
  const client = accountClient(cloud, { lose: opts.lose });
  let features: FeaturesState = { features: cloud.features(), known: true, checkedAt: 0 };
  const host = createAccountHost({
    accountId: REAL,
    mode: () => "cloud",
    permissions: () => ({ health: true, diary: false }),
    generation: () => 1,
    features: () => features,
    refreshFeatures: async () => (opts.staleFeatures ? features : (features = { features: cloud.features(), known: true, checkedAt: 0 })),
    sync: {
      syncAndWait: () => (opts.noPull ? Promise.resolve(true) : engine.sync()),
      exclusive: (work) => (opts.exclusive === "follower" ? Promise.resolve({ ok: false as const, reason: "follower" as const }) : engine.exclusive(work)),
    },
    client,
    device: () => "test-device",
    clock: { now: () => new Date(NOW) },
    online: () => opts.online ?? true,
    commitRetryDelaysMs: [0, 0],
  });
  const rt = new EchoAccountRuntime(host);
  const propose = async (text: string, requestId = `req-${Math.random().toString(36).slice(2)}`) => {
    const r = await rt.propose({ requestId, text, permissions: { health: true, diary: false } });
    assert.ok("proposals" in r, `refused: ${JSON.stringify(r)}`);
    return r as EchoResult;
  };
  const approve = (r: EchoResult, ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId)) => {
    const a = rt.approve(r, ids);
    assert.ok(!("refused" in a) && !("status" in a), `approval refused: ${JSON.stringify(a)}`);
    return a as Exclude<typeof a, { refused: unknown } | { status: "refused" }>;
  };
  const save = async (r: EchoResult, ids?: string[]) => rt.execute(r, approve(r, ids));
  return { cloud, engine, client, host, rt, propose, approve, save, setFeatures: (f: FeaturesState) => (features = f) };
}

const report = (x: unknown) => {
  assert.ok(x && typeof x === "object" && "actions" in x, `expected a report, got ${JSON.stringify(x)}`);
  return x as ExecutionReport;
};

/* ── the save itself ─────────────────────────────────────────── */

test("a signed-in account's save goes through the server first: the account changes only once it has saved", async () => {
  const d = await device();
  const seen: number[] = [];
  const commit = d.cloud.echoCommit.bind(d.cloud);
  d.cloud.echoCommit = (args) => {
    // What the account held while the server decided: the change isn't in it yet.
    seen.push(polity(YESTERDAY));
    return commit(args);
  };
  assert.equal(polity(YESTERDAY), 180);
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  const rep = report(await d.save(r));
  assert.equal(rep.status, "applied");
  assert.equal(rep.atomic, true);
  for (const a of rep.actions) {
    assert.equal(a.state, "content_verified", `${a.action}: ${a.reasons}`);
    assert.equal(a.local, "verified");
    assert.equal(a.remote, "verified");
    assert.deepEqual(a.history, ["proposed", "validated", "approved", "applying", "applied_locally", "pending_sync", "cloud_synchronized", "content_verified"]);
  }
  assert.deepEqual(seen, [180]);
  // Saved once, with one receipt, and folded into the account: the store, its stamp, the engine's base.
  assert.equal(d.cloud.saved, 1);
  assert.equal(d.cloud.receipts.size, 1);
  assert.equal(polity(YESTERDAY), 300);
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 300);
  assert.equal(state()._sync?.version, 2);
  assert.equal(d.engine.getState().baseVersion, 2);
  assert.equal(d.engine.getState().pending, false);
  // The receipt also travels in the account (profile.echo), so any device sees the change was made.
  assert.ok(state().profile.echo?.receipts?.some((x) => x.id === r.proposals[0].idempotencyKey));
  // The read-back asked for the record written, not the account.
  assert.deepEqual(d.cloud.reads, [["journal:2026-11-24"]]);
  // What went to the server: the account's records (as any save sends them) and ids. Never the words said.
  const sent = JSON.stringify(d.cloud.sentCommits);
  assert.equal(d.cloud.sentCommits.length, 1);
  assert.ok(!sent.includes("two more hours") && !sent.includes(r.input.original), "the words reached the server");
  assert.deepEqual(Object.keys((d.cloud.sentCommits[0].p_operations as object[])[0]).sort(), ["batch", "fingerprint", "id", "key"]);
  assert.equal(reachedAccount(rep, true), true);
  assert.equal(saveAnnouncement(rep), "1 change recorded in your account.");
  // The approval's time went with it, and the recovery count the proposal was made under.
  assert.equal(d.cloud.sentCommits[0].p_recovery, 0);
  assert.equal(d.cloud.sentCommits[0].p_approved_at, new Date(NOW).toISOString());
  d.engine.stop();
});

test("a second press, and the same approval again, apply nothing more", async () => {
  const d = await device();
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  const approval = d.approve(r);
  // Two at once: the sync engine runs one save at a time, and the second finds the first's receipt.
  const [a, b] = await Promise.all([d.rt.execute(r, approval), d.rt.execute(r, approval)]);
  const reports = [report(a), report(b)];
  assert.equal(reports.filter((x) => x.actions.every((y) => y.state === "content_verified")).length, 1);
  assert.equal(reports.filter((x) => x.actions.every((y) => y.state === "already_applied" || y.reasons.includes("execution_locked"))).length, 1);
  // And again afterwards: the account's receipts say it was applied.
  const again = report(await d.rt.execute(r, approval));
  assert.ok(again.actions.every((x) => x.state === "already_applied"), JSON.stringify(again.actions));
  assert.equal(d.cloud.saved, 1);
  assert.equal(d.cloud.commits, 1);
  assert.equal(polity(YESTERDAY), 300);
  // Proposed again, the same words are "already recorded".
  const same = await d.propose("Yesterday I studied two more hours of Polity", r.requestId);
  assert.equal(same.proposals[0].state, "noop");
  assert.ok(same.proposals[0].reasons.includes("already_applied"));
  d.engine.stop();
});

test("a lost answer: the retry finds it saved and applies nothing again", async () => {
  // The server saves; the answer never arrives; the retry with the same operation is told it was saved.
  const d = await device({ lose: 1 });
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  const rep = report(await d.save(r));
  assert.ok(rep.actions.every((a) => a.state === "already_applied"), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.commits, 2);
  assert.equal(d.cloud.saved, 1);
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 300);
  // This device hadn't folded it in (no answer came); the next sync brings it, once.
  assert.equal(polity(YESTERDAY), 180);
  await d.engine.sync();
  assert.equal(polity(YESTERDAY), 300);
  assert.equal(reachedAccount(rep, true), true);
  d.engine.stop();
});

test("no answer at all: unconfirmed, never called saved, and the same words later apply once", async () => {
  const d = await device({ lose: 3 });
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  const rep = report(await d.save(r));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("commit_unconfirmed")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(reachedAccount(rep, true), false);
  // Never "Nothing was saved": nobody knows yet.
  assert.equal(saveAnnouncement(rep), "It isn't known yet whether this saved: your account didn't answer. Check again before saving anything else.");
  // It did reach the server (its first try): the same request, after a sync, is already recorded.
  assert.equal(d.cloud.saved, 1);
  await d.engine.sync();
  const again = await d.propose("Yesterday I studied two more hours of Polity", r.requestId);
  assert.equal(again.proposals[0].state, "noop");
  assert.equal(polity(YESTERDAY), 300);
  d.engine.stop();
});

/* ── two devices ─────────────────────────────────────────────── */

/** Device B's addition, saved by the same server function from B's own copy of the account. */
function otherDeviceAdds(cloud: EchoCloud, minutes: number) {
  const copy = structuredClone(cloud.row!.data) as unknown as ChronicleData;
  const day = copy.journal.find((j) => j.date === YESTERDAY)!;
  const row = day.blocks.find((b) => b.subjectId === "polity")!;
  row.hours = Math.round(((row.hours * 60 + minutes) / 60) * 1e6) / 1e6;
  const answer = cloud.commitFrom("device-b", copy as never, cloud.row!.version, [operationFrom(`device-b-${minutes}`, `journal:${YESTERDAY}`)]);
  assert.equal(answer.status, "saved");
}

/** As the workspace does: a save turned away because the records moved on is worked out again, the yes carried over when it can be. */
async function saveLikeTheWorkspace(d: Awaited<ReturnType<typeof device>>, text: string) {
  let r = await d.propose(text);
  let ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  let rep = report(await d.save(r, ids));
  let rounds = 0;
  while (movedOn(rep) && rounds++ < 3) {
    await d.host.account!.catchUp();
    const next = await d.propose(text, r.requestId);
    const decision = carryOver(r, ids, next, false);
    assert.equal(decision.kind, "carry", JSON.stringify(decision));
    ids = (decision as { ids: string[] }).ids;
    r = next;
    rep = report(await d.save(r, ids));
  }
  return { result: r, report: rep, rounds };
}

test("two devices: 180, plus 30 on one, plus 45 on the other, is 255, each applied once", async () => {
  const d = await device();
  // Device B adds 30 minutes first; this device still shows 180.
  otherDeviceAdds(d.cloud, 30);
  assert.equal(polity(YESTERDAY), 180);
  const { result, report: rep, rounds } = await saveLikeTheWorkspace(d, "Yesterday I studied 45 more minutes of Polity");
  assert.equal(rounds, 1, "the save was worked out again once, on the records as they are now");
  assert.ok(rep.actions.every((a) => a.state === "content_verified"), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  // The proposal shown at the end says what it did: 210 to 255.
  const p = result.proposals[0];
  assert.equal(p.existing?.kind === "number" ? p.existing.value : null, 210);
  assert.equal(p.proposed?.kind === "number" ? p.proposed.value : null, 255);
  assert.equal(polity(YESTERDAY), 255);
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 255);
  assert.equal(d.cloud.saved, 2);
  // Retrying B's increment, or this device's, changes nothing.
  assert.equal(d.cloud.commitFrom("device-b", structuredClone(d.cloud.row!.data), 2, [operationFrom("device-b-30", `journal:${YESTERDAY}`)]).status, "replayed");
  const again = report(await d.rt.execute(result, d.approve(result)));
  assert.ok(again.actions.every((a) => a.state === "already_applied"));
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 255);
  d.engine.stop();
});

test("two devices: another save lands between this device's sync and its commit; the server's version check catches it", async () => {
  const d = await device({ noPull: true });
  const r = await d.propose("Yesterday I studied 45 more minutes of Polity");
  // Between this device's sync and its commit, B saves.
  otherDeviceAdds(d.cloud, 30);
  const rep = report(await d.save(r));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("commit_conflict")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(movedOn(rep), true);
  // Nothing of it in the account, here or in the cloud.
  assert.equal(polity(YESTERDAY), 180);
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 210);
  // Worked out again on 210 with the same key, the yes carries over: 255.
  await d.engine.sync();
  const next = await d.propose("Yesterday I studied 45 more minutes of Polity", r.requestId);
  assert.equal(next.proposals[0].idempotencyKey, r.proposals[0].idempotencyKey);
  const decision = carryOver(r, [r.proposals[0].proposalId], next, false);
  assert.equal(decision.kind, "carry");
  const rep2 = report(await d.save(next, (decision as { ids: string[] }).ids));
  assert.ok(rep2.actions.every((a) => a.state === "content_verified"));
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 255);
  d.engine.stop();
});

test("an edit made on this device while the save is with the server is kept, and synced", async () => {
  const d = await device();
  const commit = d.cloud.echoCommit.bind(d.cloud);
  d.cloud.echoCommit = (args) => {
    // The student ticks a habit in another part of the app meanwhile.
    useChronicle.getState().updateProfile({ name: "Edited meanwhile" });
    return commit(args);
  };
  const rep = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(rep.actions.every((a) => a.state === "content_verified"));
  assert.equal(state().profile.name, "Edited meanwhile");
  assert.equal(polity(YESTERDAY), 300);
  // Both reached the cloud: Echo's save, then the edit on top of it.
  assert.equal((d.cloud.row!.data as unknown as ChronicleData).profile.name, "Edited meanwhile");
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 300);
  d.engine.stop();
});

/* ── what stops a save ───────────────────────────────────────── */

test("saving switched off on the server: refused there, nothing written, the words still there to save later", async () => {
  // The device's controls are from before the switch (it never asked again): the server still refuses.
  const d = await device({ staleFeatures: true });
  d.cloud.controls.execution = false;
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  const rep = report(await d.save(r));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("echo_paused")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.saved, 0);
  assert.equal(d.cloud.receipts.size, 0);
  assert.equal(polity(YESTERDAY), 180);
  assert.equal(d.cloud.row!.version, 1);
  d.engine.stop();
});

test("switched off just before saving: the fresh look refuses it before anything is sent", async () => {
  const d = await device();
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  d.cloud.controls.execution = false;
  assert.deepEqual(await d.save(r), { status: "refused", reasons: ["echo_paused"] });
  d.cloud.controls.execution = true;
  d.cloud.controls.typed = false;
  assert.deepEqual(await d.save(r), { status: "refused", reasons: ["typed_paused"] });
  assert.equal(d.cloud.commits, 0);
  assert.equal(polity(YESTERDAY), 180);
  d.engine.stop();
});

test("a restore since the proposal: refused, and its approval never applies over the restored records", async () => {
  const d = await device();
  const before = structuredClone(d.cloud.row!.data);
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  d.cloud.restore(before);
  // The device's fresh look sees the count rise.
  assert.deepEqual(await d.save(r), { status: "refused", reasons: ["account_recovered"] });
  // A device that didn't look again: the server refuses it as recovered.
  const stale = await device({ cloud: d.cloud, staleFeatures: true });
  const r2 = await stale.propose("Yesterday I studied two more hours of Polity");
  stale.setFeatures({ features: { ...d.cloud.features(), recovery: 0 }, known: true, checkedAt: 0 });
  const r3 = await stale.propose("Yesterday I studied two more hours of Polity", r2.requestId);
  const rep = report(await stale.save(r3));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("account_recovered")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.saved, 0);
  // The person confirms again: a new proposal under the new count saves.
  assert.equal(carryOver(r3, [r3.proposals[0].proposalId], r3, true).kind, "confirm");
  d.engine.stop();
  stale.engine.stop();
});

test("another tab syncs the account, the device is offline, or still sending: refused with what to do, nothing sent", async () => {
  const follower = await device({ exclusive: "follower" });
  const r = await follower.propose("Yesterday I studied two more hours of Polity");
  assert.deepEqual(await follower.save(r), { status: "refused", reasons: ["another_tab_syncs"] });
  follower.engine.stop();
  const offline = await device({ online: false });
  const r2 = await offline.propose("Yesterday I studied two more hours of Polity");
  assert.deepEqual(await offline.save(r2), { status: "refused", reasons: ["offline"] });
  assert.equal(offline.cloud.commits, 0);
  offline.engine.stop();
});

test("a save the server would hold (records removed) is refused, with nothing written", async () => {
  const d = await device();
  d.cloud.echoCommit = () => ({ status: "refused", version: d.cloud.row!.version, detail: { summary: { removed: 30 } } });
  const rep = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("commit_refused")));
  assert.equal(polity(YESTERDAY), 180);
  d.engine.stop();
});

test("an approval the server's clock puts more than a day away: expired, nothing written", async () => {
  const d = await device();
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  // This device's clock runs two days behind the server's.
  d.cloud.serverNow = () => Date.parse(NOW) + 2 * 86_400_000;
  const rep = report(await d.save(r));
  assert.equal(rep.atomic, true);
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("commit_expired")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.saved, 0);
  assert.equal(polity(YESTERDAY), 180);
  // Hours off (a device on the wrong time zone) is fine.
  d.cloud.serverNow = () => Date.parse(NOW) + 9.5 * 3_600_000;
  const again = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(again.actions.every((a) => a.state === "content_verified"), JSON.stringify(again.actions.map((a) => [a.state, a.reasons])));
  d.engine.stop();
});

test("a recovery count the account doesn't have, higher or lower, is refused; the person confirms again", async () => {
  // Higher: a device that kept a count it never read from this account (made up, or from before the database went back).
  const d = await device({ staleFeatures: true });
  d.setFeatures({ features: { ...d.cloud.features(), recovery: 5 }, known: true, checkedAt: 0 });
  const rep = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("account_recovered")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.saved, 0);
  d.engine.stop();
  // Lower than when proposed: the database itself was put back. The fresh look refuses it before anything is sent.
  const cloud = new EchoCloud();
  cloud.recovery = 2;
  const e = await device({ cloud });
  const r = await e.propose("Yesterday I studied two more hours of Polity");
  cloud.recovery = 1;
  const commits = cloud.commits;
  assert.deepEqual(await e.save(r), { status: "refused", reasons: ["account_recovered"] });
  assert.equal(cloud.commits, commits);
  e.engine.stop();
});

test("a snapshot that changes more than its operations can is refused whole by the server", async () => {
  const d = await device();
  const commit = d.cloud.echoCommit.bind(d.cloud);
  // A faulty app: the copy it sends also switches notifications off.
  d.cloud.echoCommit = (args) => {
    const data = args.p_data as Record<string, unknown>;
    return commit({ ...args, p_data: { ...data, notify: { ...(data.notify as object), enabled: false } } });
  };
  const rep = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("commit_out_of_scope")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.saved, 0);
  assert.equal(polityIn(d.cloud.row!.data, YESTERDAY), 180);
  // What the app itself sends stays in scope: the same save, unaltered, goes through.
  d.cloud.echoCommit = commit;
  const again = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(again.actions.every((a) => a.state === "content_verified"));
  d.engine.stop();
});

test("operations not in Echo's own forms are turned away by the server, and nothing is saved", async () => {
  const d = await device();
  const commit = d.cloud.echoCommit.bind(d.cloud);
  d.cloud.echoCommit = (args) => commit({ ...args, p_operations: (args.p_operations as Record<string, unknown>[]).map((o) => ({ ...o, words: "two more hours" })) });
  const rep = report(await d.save(await d.propose("Yesterday I studied two more hours of Polity")));
  assert.ok(rep.actions.every((a) => a.state === "failed" && a.reasons.includes("not_saved")), JSON.stringify(rep.actions.map((a) => [a.state, a.reasons])));
  assert.equal(d.cloud.saved, 0);
  // Echo's own operations are in those forms.
  const sent = d.cloud.sentCommits.at(-1)!.p_operations as Record<string, unknown>[];
  for (const o of sent) assert.match(String(o.id), /^[0-9a-f]{22}$/);
  d.engine.stop();
});

test("a batch partly saved before is a conflict, never 'already recorded' for the part that wasn't", async () => {
  const d = await device();
  const r = await d.propose("Yesterday I studied two more hours of Polity");
  assert.ok(report(await d.save(r)).actions.every((a) => a.state === "content_verified"));
  const saved = (d.cloud.sentCommits[0].p_operations as ReturnType<typeof operationFrom>[])[0];
  // The saved operation again, with one that never was, from the same batch.
  const fresh = { ...operationFrom("never-saved", `journal:${YESTERDAY}`), batch: saved.batch };
  const answer = d.cloud.commitFrom("device-b", structuredClone(d.cloud.row!.data), d.cloud.row!.version, [saved, fresh]);
  assert.equal(answer.status, "conflict");
  assert.deepEqual((answer.detail as { replayed: { id: string }[] }).replayed.map((x) => x.id), [saved.id]);
  assert.equal(d.cloud.receipts.has(fresh.id), false);
  assert.equal(d.cloud.saved, 1);
  // The whole batch saved before is replayed.
  assert.equal(d.cloud.commitFrom("device-b", structuredClone(d.cloud.row!.data), d.cloud.row!.version, [saved]).status, "replayed");
  d.engine.stop();
});

/* ── a real account is written no other way ──────────────────── */

test("an account target needs the server behind it and a real id; nothing else executes against a real account", async () => {
  const echo = new EchoOrchestrator();
  const r = await echo.propose(request("Yesterday I studied two more hours of Polity", { account: REAL, permissions: { health: true, diary: false } }), snapshotOf(state() as unknown as ChronicleData, REAL));
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  const approval = echo.approve(r, ids, "2026-11-25T18:31:00+05:30");
  assert.ok(!("refused" in approval));
  const scratch = createScratchChronicle(state());
  const ok: AccountTarget = { kind: "account", accountId: REAL, store: scratch, generation: () => 1, commit: async () => ({ status: "saved", version: 2 }), readRemote: async () => null };
  const refused = (target: unknown) => distribute({ result: r, approval: approval as never, target: target as never, ledger: new MemoryLedger() }).outcomes.map((o) => o.lifecycle.reasons[0]);
  // No commit, or no read-back: there is no server behind it.
  assert.deepEqual(refused({ ...ok, commit: undefined }), ["server_authority_missing"]);
  assert.deepEqual(refused({ ...ok, readRemote: undefined }), ["server_authority_missing"]);
  // A synthetic id, "local" or anything not a Supabase id can't be an account target.
  for (const id of [accountId("demo"), "local", "", "not-a-uuid"]) assert.deepEqual(refused({ ...ok, accountId: id }), ["scope_mismatch"], id);
  // Handed over directly, or dressed as a synthetic target: refused as before.
  assert.deepEqual(refused({ kind: "production", accountId: REAL }), ["production_execution_disabled"]);
  assert.deepEqual(refused({ kind: "synthetic", accountId: REAL, store: useChronicle, generation: () => 1 }), ["not_synthetic_account"]);
  // Executing against the working copy never touches the account's store.
  const ran = distribute({ result: r, approval: approval as never, target: ok, ledger: new MemoryLedger() });
  assert.equal(ran.outcomes[0].lifecycle.state, "applied_locally");
  assert.equal(polity(YESTERDAY), 180);
  assert.equal(polity(YESTERDAY, scratch.getState()), 300);
  assert.equal(ran.receipts.length, 1);
});

test("the working copy is the store's own actions in memory: nothing reaches the account or storage", () => {
  const storage = new MemoryStorage();
  setStorageBackend(storage as unknown as Storage);
  const before = JSON.stringify(readCloudSnapshot());
  const keys = storage.keys().length;
  const scratch = createScratchChronicle(state());
  scratch.getState().updateProfile({ name: "Only in the copy" });
  scratch.getState().toggleHabit(state().habits[0].id, YESTERDAY);
  assert.equal(JSON.stringify(readCloudSnapshot()), before);
  assert.equal(storage.keys().length, keys);
  assert.equal(cloudSnapshotOf(scratch.getState()).profile.name, "Only in the copy");
  // A deep copy: changing the copy's records never changes the account's.
  (scratch.getState().journal[0].blocks as unknown[]).push({ subjectId: "x", hours: 1 });
  assert.equal(JSON.stringify(readCloudSnapshot()), before);
});

test("the account host serves the signed-in account only, under its own id, and never beside the demo", () => {
  assert.equal(accountBreach("cloud", REAL), null);
  assert.equal(accountBreach("demo", REAL), "not_a_signed_in_account");
  assert.equal(accountBreach("local", REAL), "not_a_signed_in_account");
  assert.equal(accountBreach("cloud", accountId("demo")), "not_a_real_account");
  setActiveAccount("another-account");
  assert.equal(accountBreach("cloud", REAL), "another_account_is_active");
  setActiveAccount(REAL);
  markDemoMounted(true);
  assert.equal(accountBreach("cloud", REAL), "demo_is_active");
  markDemoMounted(false);
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
  assert.equal(accountBreach("cloud", REAL), "echo_not_on_in_this_build");
  // The demo's host, with the build at "on", still serves the demo only.
  process.env.NEXT_PUBLIC_ECHO_MODE = "on";
  assert.equal(isolationBreach("cloud"), "not_the_demo");
  setActiveAccount(null);
  markDemoMounted(true);
  assert.equal(isolationBreach("demo"), null);
  markDemoMounted(false);
  assert.equal(getActiveAccountId(), null);
});

test("with the workspace off, or the controls unknown, the account host offers nothing", async () => {
  const d = await device();
  d.setFeatures({ features: FEATURES_OFF, known: true, checkedAt: 0 });
  assert.deepEqual(await d.rt.propose({ requestId: "r-off", text: "Yesterday I studied two more hours of Polity", permissions: { health: false, diary: false } }), { status: "refused", reasons: ["echo_disabled"] });
  d.setFeatures({ features: d.cloud.features(), known: false, checkedAt: null });
  assert.deepEqual(await d.rt.propose({ requestId: "r-unknown", text: "Yesterday I studied two more hours of Polity", permissions: { health: false, diary: false } }), { status: "refused", reasons: ["echo_disabled"] });
  d.engine.stop();
});

/* ── carrying a yes over ─────────────────────────────────────── */

test("a yes carries over only to the same additions; anything else is confirmed again", async () => {
  const echo = new EchoOrchestrator();
  const snap = () => snapshotOf(state() as unknown as ChronicleData, REAL);
  const ask = (text: string, requestId: string) => echo.propose(request(text, { account: REAL, requestId, permissions: { health: true, diary: false } }), snap());
  const add = await ask("Yesterday I studied 45 more minutes of Polity", "carry-1");
  const ids = [add.proposals[0].proposalId];
  // The records move on (another device's 30 minutes): the same words, the same key, a new value.
  const day = state().journal.find((j) => j.date === YESTERDAY)!;
  useChronicle.setState({ journal: state().journal.map((j) => (j === day ? { ...j, blocks: j.blocks.map((b) => (b.subjectId === "polity" ? { ...b, hours: 3.5 } : b)) } : j)) });
  const moved = await ask("Yesterday I studied 45 more minutes of Polity", "carry-1");
  assert.equal(carryOver(add, ids, moved, false).kind, "carry");
  // Restored meanwhile: always confirmed again.
  assert.deepEqual(carryOver(add, ids, moved, true), { kind: "confirm", why: "recovered" });
  // A total ("set to"), whose meaning depends on what was there: confirmed again.
  const set = await ask("Yesterday I studied Polity for 4 hours", "carry-2");
  const setMoved = await ask("Yesterday I studied Polity for 4 hours", "carry-2");
  if (set.proposals[0]?.state === "valid" && set.proposals[0].operation !== "increment") {
    assert.deepEqual(carryOver(set, [set.proposals[0].proposalId], setMoved, false), { kind: "confirm", why: "not_additive" });
  }
  // Different words: a different request, never carried.
  const other = await ask("Yesterday I studied 50 more minutes of Polity", "carry-3");
  assert.equal(carryOver(add, ids, other, false).kind, "confirm");
});

/* ── the runtime controls ────────────────────────────────────── */

test("the controls are read strictly, start off, and an answer that can't be had is off", async () => {
  assert.equal(parseFeatures(null), null);
  assert.equal(parseFeatures({ focus: "yes", echo: {}, recovery: 0 }), null);
  assert.equal(parseFeatures({ focus: true, echo: { workspace: true, typed: true, voice: false, execution: true }, recovery: -1 }), null);
  // Inputs and saving only with the workspace.
  assert.deepEqual(parseFeatures({ focus: true, echo: { workspace: false, typed: true, voice: true, execution: true }, recovery: 2 }), {
    focus: true,
    echo: { workspace: false, typed: false, voice: false, execution: false },
    recovery: 2,
  });
  let answer: Parameters<typeof createFeaturesSource>[0]["fetch"] extends () => Promise<infer A> ? A : never = { ok: false, kind: "network" };
  let calls = 0;
  let now = 0;
  const source = createFeaturesSource({ fetch: async () => (calls++, answer), now: () => now, minIntervalMs: 60_000 });
  assert.deepEqual(source.get(), { features: FEATURES_OFF, known: false, checkedAt: null });
  // Offline at first: still nothing.
  await source.refresh({ force: true });
  assert.equal(source.get().known, false);
  answer = { ok: true, features: { focus: true, echo: { workspace: true, typed: true, voice: false, execution: true }, recovery: 0 } };
  await source.refresh({ force: true });
  assert.equal(source.get().features.echo.execution, true);
  // Offline later: the answer this page had stays.
  answer = { ok: false, kind: "network" };
  now = 61_000;
  await source.refresh();
  assert.equal(source.get().features.echo.execution, true);
  // The server can't say: off.
  answer = { ok: false, kind: "unavailable" };
  await source.refresh({ force: true });
  assert.deepEqual(source.get().features, FEATURES_OFF);
  // At most once a minute unless forced, and one request for calls at the same moment.
  const n = calls;
  now = 62_000;
  await source.refresh();
  assert.equal(calls, n);
  await Promise.all([source.refresh({ force: true }), source.refresh({ force: true })]);
  assert.equal(calls, n + 1);
});

/* ── the server calls ────────────────────────────────────────── */

test("an Echo commit is sent again only when no answer came, and is never called saved without one", async () => {
  const cloud = new EchoCloud();
  cloud.seed({ journal: [] } as never, 1);
  const input = { accountId: REAL, snapshot: { journal: [] }, baseVersion: 1, operations: [operationFrom("op1", "journal:2026-11-24")], source: "typed" as const, recovery: 0, approvedAt: new Date().toISOString(), schema: STORE_VERSION, device: "d" };
  // Answers lost twice: the third try is told the first saved it.
  const lossy = accountClient(cloud, { lose: 2 });
  assert.deepEqual(await commitEcho(lossy, input, { delays: [0, 0] }), { status: "replayed", version: 2 });
  assert.equal(cloud.saved, 1);
  // Signed out (or another account): nothing is sent.
  const before = cloud.commits;
  assert.deepEqual(await commitEcho(accountClient(cloud, { signedInAs: "someone-else" }), input, { delays: [] }), { status: "invalid" });
  assert.equal(cloud.commits, before);
  // A refusal is an answer: never retried.
  const refusing = { auth: lossy.auth, rpc: async () => ({ data: null, error: { code: "22023", message: "bad" }, status: 400 }) } as never;
  assert.deepEqual(await commitEcho(refusing, input, { delays: [0, 0] }), { status: "invalid" });
  const missing = { auth: lossy.auth, rpc: async () => ({ data: null, error: { code: "PGRST202", message: "missing" }, status: 404 }) } as never;
  assert.deepEqual(await commitEcho(missing, input, { delays: [] }), { status: "unavailable" });
});

test("chronicle_records' answer is read as records in their own collections", () => {
  const s = recordsAsState({
    "journal:2026-11-24": { id: "j1", date: "2026-11-24" },
    "habit:h1": { id: "h1", name: "Read" },
    "habits:*": [{ id: "h1", name: "Read" }, { id: "h2", name: "Run" }],
    "diary:d1": { id: "d1", content: "x" },
    "alias:a1": { id: "a1", phrase: "laxmi" },
    "goal:g9": null,
  });
  assert.equal(s.journal?.length, 1);
  assert.deepEqual(s.habits?.map((h) => h.id), ["h1", "h2"]);
  assert.equal(s.reflections?.length, 1);
  assert.equal(s.profile?.echo?.aliases?.[0].id, "a1");
  assert.equal(s.goals, undefined);
});
