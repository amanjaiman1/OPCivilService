import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import type { Profile } from "@/lib/types";
import type { DeliveryLog } from "@/lib/notifications";
import type { PushPayload, Snapshot } from "@/lib/push-dispatch";
import { runDispatch, type DispatchDeps, type DispatchRow, type LogRow } from "@/lib/push-dispatch-run";

/* A pass against fakes: every call the route would make is recorded, in order. */

const AT = new Date("2026-11-15T02:00:00Z"); // 07:30 in India, the digest hour
const profile: Profile = {
  name: "Tester",
  targetExam: "UPSC CSE 2028",
  examDate: "2028-05-28",
  attemptNumber: 1,
  optionalSubject: "",
  startDate: "2026-11-01",
  dailyHourTarget: 8,
  timezone: "Asia/Kolkata",
};
const due: Snapshot = {
  profile,
  notify: { deliver: true },
  revisions: [{ id: "r", subjectId: "polity", topic: "Rights", addedOn: "2026-10-01", nextDue: "2026-11-14", intervalDays: 3, repetitions: 1, confidence: 3 }],
};
/** A moment in the digest hour at which a pass of `batches` batches starts with the first. */
function firstBatchAt(batches: number): () => Date {
  const n = Math.floor(AT.getTime() / 900_000);
  const k = (batches - (n % batches)) % batches;
  return () => new Date((n + k) * 900_000);
}
const row = (user: string, n = 1, endpoint = `https://push.example/${user}/${n}`): DispatchRow => ({
  id: `${user}-${n}`,
  user_id: user,
  endpoint,
  key_p256dh: "p",
  key_auth: "a",
  platform: "android",
  timezone: "Asia/Kolkata",
});

function fakes(rows: DispatchRow[], over: Partial<DispatchDeps> & { snapshots?: Record<string, Snapshot>; failing?: Record<string, number> } = {}) {
  const events: string[] = [];
  const sentTo: string[] = [];
  const logs: LogRow[] = [];
  const removed: string[] = [];
  let inFlight = 0;
  let peak = 0;
  const deps: DispatchDeps = {
    now: () => AT,
    elapsed: () => 0,
    subscriptions: async () => rows,
    eligible: async (ids) => ids,
    removeExpiredActions: async () => void events.push("expire"),
    batch: async (ids) => {
      events.push(`batch:${ids.join(",")}`);
      const snapshots = new Map(ids.map((id) => [id, (over.snapshots ?? {})[id] ?? due] as const));
      return { snapshots, logs: new Map<string, Partial<DeliveryLog>>() };
    },
    issueAction: async () => true,
    revokeAction: async () => undefined,
    send: async (r: DispatchRow, _payload: PushPayload) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 2));
      inFlight--;
      const status = over.failing?.[r.endpoint];
      if (status) throw Object.assign(new Error("refused"), { statusCode: status });
      sentTo.push(r.endpoint);
    },
    saveLogs: async (r) => {
      events.push(`log:${r.map((x) => x.user_id).join(",")}`);
      logs.push(...r);
    },
    removeEndpoints: async (e) => void removed.push(...e),
    token: () => "f".repeat(64),
    sha256: (v) => createHash("sha256").update(v).digest("hex"),
    ...over,
  };
  return { deps, events, sentTo, logs, removed, peak: () => peak };
}

test("each batch's deliveries are recorded before the next batch starts", async () => {
  const users = ["u1", "u2", "u3", "u4", "u5"];
  const f = fakes(users.map((u) => row(u)), { now: firstBatchAt(3) });
  const result = await runDispatch(f.deps, { usersPerBatch: 2 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.users, 5);
  assert.deepEqual(f.events, ["expire", "batch:u1,u2", "log:u1,u2", "batch:u3,u4", "log:u3,u4", "batch:u5", "log:u5"]);
});

test("addresses that aren't public push services are never sent to", async () => {
  const f = fakes([row("u1"), row("u2", 1, "http://169.254.169.254/latest"), row("u2", 2, "https://127.0.0.1/x")]);
  const result = await runDispatch(f.deps);
  assert.equal(result.ok && result.ignored, 2);
  assert.deepEqual(f.sentTo, ["https://push.example/u1/1"]);
});

test("suspended or deleted accounts get nothing, and an unknown answer pauses the pass", async () => {
  const f = fakes([row("u1"), row("u2")], { eligible: async () => ["u2"] });
  await runDispatch(f.deps);
  assert.deepEqual(f.sentTo, ["https://push.example/u2/1"]);

  const g = fakes([row("u1")], { eligible: async () => null });
  const paused = await runDispatch(g.deps);
  assert.equal(paused.ok, false);
  assert.deepEqual(g.sentTo, []);
});

test("a pass that runs out of time stops between batches, with what it sent already recorded", async () => {
  let t = 0;
  const f = fakes(["a", "b", "c", "d"].map((u) => row(u)), { now: firstBatchAt(2), elapsed: () => t });
  const save = f.deps.saveLogs;
  f.deps.saveLogs = async (r) => {
    await save(r);
    t = 50_000; // the first batch took the whole budget
  };
  const result = await runDispatch(f.deps, { usersPerBatch: 2, budgetMs: 40_000 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.users, 2);
  assert.equal(result.remaining, 2);
  assert.deepEqual(f.logs.map((l) => l.user_id), ["a", "b"]);
});

test("passes start at a different batch each quarter-hour", async () => {
  const users = ["a", "b", "c", "d"];
  const first = firstBatchAt(2)();
  const f = fakes(users.map((u) => row(u)), { now: () => new Date(first.getTime() + 900_000) });
  await runDispatch(f.deps, { usersPerBatch: 2 });
  assert.equal(f.events[1], "batch:c,d");
});

test("a device that is gone is removed, and a send that reached nobody isn't logged", async () => {
  const f = fakes([row("u1"), row("u2")], { failing: { "https://push.example/u1/1": 410, "https://push.example/u2/1": 500 } });
  const result = await runDispatch(f.deps);
  assert.deepEqual(f.removed, ["https://push.example/u1/1"], "a 500 is transient and keeps the row");
  assert.deepEqual(f.logs, [], "nothing arrived, so neither day's cap is spent");
  assert.equal(result.ok && result.skippedCount, 2);
});

test("unreadable snapshots pause the pass without losing the batches already sent", async () => {
  let calls = 0;
  const f = fakes(["a", "b", "c"].map((u) => row(u)), { now: firstBatchAt(2) });
  const batch = f.deps.batch;
  f.deps.batch = async (ids) => (++calls === 2 ? null : batch(ids));
  const result = await runDispatch(f.deps, { usersPerBatch: 2 });
  assert.equal(result.ok, false);
  assert.deepEqual(f.logs.map((l) => l.user_id), ["a", "b"]);
  assert.equal(!result.ok && result.remaining, 1);
});

test("accounts are worked on a few at a time, and the public response lists only short ids", async () => {
  const users = Array.from({ length: 30 }, (_, i) => `user-${String(i).padStart(4, "0")}-abcdef`);
  const f = fakes(users.map((u) => row(u)), { snapshots: Object.fromEntries(users.map((u) => [u, { notify: { deliver: true } }])) });
  const result = await runDispatch(f.deps, { concurrency: 4, maxListed: 5 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.skippedCount, 30, "no profile: every account skipped");
  assert.equal(result.skipped.length, 5);
  assert.ok(result.skipped.every((s) => s.user.length <= 9));

  const g = fakes(users.map((u) => row(u)));
  await runDispatch(g.deps, { concurrency: 4 });
  assert.ok(g.peak() <= 4, `peak ${g.peak()}`);
  assert.equal(g.sentTo.length, 30);
});
