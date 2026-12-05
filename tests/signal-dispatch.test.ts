import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyRpcError, dispatchPass, modeFromRpc, ROLLOUT_UNREADABLE, type ModeRead, type PassDeps } from "@/lib/signal/dispatch";
import type { DispatchResult } from "@/lib/push-dispatch-run";
import type { TickResult } from "@/lib/signal/relay";

/* Which sender runs on a scheduler's call (lib/signal/dispatch.ts): the SIGNAL
   migration missing is the only failure that lets the earlier dispatcher serve
   everyone; any other failure to read the rollout sends nothing, and says so. */

const tick = (over: Partial<TickResult> = {}): TickResult => ({
  ok: true, campaigns: 0, planned: 1, events: 1, queued: 1, sent: 1, accepted: 1, retrying: 0, failed: 0, gone: 0, expired: 0, cancelled: 0, more: false, ...over,
});
const legacyOk = (sent = 2): DispatchResult => ({ ok: true, users: 3, sent, pruned: 0, remaining: 0, ignored: 0, skippedCount: 0, skipped: [] });

function pass(read: ModeRead | (() => Promise<ModeRead>), over: Partial<PassDeps> = {}) {
  const calls = { signal: [] as string[], legacy: [] as (Set<string> | null)[], slot: 0, staff: 0, runs: [] as Record<string, unknown>[], logs: [] as string[] };
  const order: string[] = [];
  const deps: PassDeps = {
    readMode: typeof read === "function" ? read : async () => read,
    runSignal: async (mode) => {
      calls.signal.push(mode);
      order.push("signal");
      return tick();
    },
    legacySlot: async () => {
      calls.slot++;
      order.push("slot");
      return true;
    },
    staffIds: async () => {
      calls.staff++;
      order.push("staff");
      return new Set(["staff-1"]);
    },
    runLegacy: async (exclude) => {
      calls.legacy.push(exclude);
      order.push("legacy");
      return legacyOk();
    },
    recordRun: async (r) => {
      calls.runs.push(r);
    },
    log: (m) => calls.logs.push(m),
    elapsed: () => 1234,
    ...over,
  };
  return { deps, calls, order };
}

test("only the rollout function itself being missing counts as the migration not applied", () => {
  assert.equal(classifyRpcError({ code: "PGRST202", message: "Could not find the function public.signal_relay_mode without parameters in the schema cache" }, "signal_relay_mode"), "missing");
  assert.equal(classifyRpcError({ message: "Could not find the function public.signal_relay_mode without parameters in the schema cache" }, "signal_relay_mode"), "missing");
  assert.equal(classifyRpcError({ code: "42883", message: "function public.signal_relay_mode() does not exist" }, "signal_relay_mode"), "missing");
  // Anything else is an error: the function exists but failed, or something it calls is missing.
  assert.equal(classifyRpcError({ code: "42883", message: "function public.platform_settings_current() does not exist" }, "signal_relay_mode"), "error");
  assert.equal(classifyRpcError({ message: "Could not find the function public.signal_relay_mode_v2" }, "signal_relay_mode"), "error");
  assert.equal(classifyRpcError({ code: "57014", message: "canceling statement due to statement timeout" }, "signal_relay_mode"), "error");
  assert.equal(classifyRpcError({ code: "42501", message: "permission denied for function signal_relay_mode" }, "signal_relay_mode"), "error");
  assert.equal(classifyRpcError({ code: "", message: "TypeError: fetch failed" }, "signal_relay_mode"), "error");
  assert.equal(classifyRpcError({ code: "PGRST301", message: "JWT expired" }, "signal_relay_mode"), "error");
  assert.equal(classifyRpcError(null, "signal_relay_mode"), "error");
});

test("the rollout is read as off, staff or everyone; any other answer is an error", () => {
  assert.deepEqual(modeFromRpc("staff", null), { kind: "mode", mode: "staff" });
  assert.deepEqual(modeFromRpc("off", null), { kind: "mode", mode: "off" });
  assert.deepEqual(modeFromRpc(null, { code: "PGRST202", message: "Could not find the function" }), { kind: "missing" });
  assert.equal(modeFromRpc(null, { code: "08006", message: "connection failure" }).kind, "error");
  assert.equal(modeFromRpc("STAFF", null).kind, "error");
  assert.equal(modeFromRpc(null, null).kind, "error");
});

test("before the SIGNAL migration, the earlier dispatcher serves everyone on every call, as it always did", async () => {
  const { deps, calls } = pass({ kind: "missing" });
  const r = await dispatchPass(deps);
  assert.equal(r.status, 200);
  assert.deepEqual(calls.signal, []);
  assert.deepEqual(calls.legacy, [null]);
  assert.equal(calls.slot, 0, "no slot to ask for: its function isn't there either");
  assert.equal(calls.runs.length, 0, "no heartbeat table yet");
  assert.equal(r.body.relay, "not installed");
  assert.equal(r.body.sent, 2);
});

test("a rollout that can't be read sends nothing, answers 503 and says why", async () => {
  for (const read of [{ kind: "error", message: "canceling statement due to statement timeout" } as ModeRead, async (): Promise<ModeRead> => { throw new Error("socket hang up"); }]) {
    const { deps, calls } = pass(read);
    const r = await dispatchPass(deps);
    assert.equal(r.status, 503);
    assert.deepEqual([calls.signal, calls.legacy, calls.slot, calls.staff], [[], [], 0, 0], "neither sender runs, nor takes its turn");
    assert.deepEqual([r.body.ok, r.body.relay, r.body.error], [false, "unknown", ROLLOUT_UNREADABLE]);
    assert.equal(calls.runs[0]?.ok, false, "the Control Room hears of it if the database takes it");
    assert.match(calls.logs[0], /rollout unreadable, nothing sent/);
  }
  const { deps } = pass({ kind: "error", message: "down" }, { recordRun: async () => { throw new Error("still down"); } });
  assert.equal((await dispatchPass(deps)).status, 503, "and the same when even the heartbeat can't be written");
});

test("off: the earlier dispatcher alone, once in 14 minutes; without its turn it doesn't run", async () => {
  const on = pass({ kind: "mode", mode: "off" });
  const r = await dispatchPass(on.deps);
  assert.deepEqual([r.status, on.calls.signal, on.calls.legacy, on.calls.staff], [200, [], [null], 0]);
  assert.deepEqual([on.calls.runs[0].mode, on.calls.runs[0].ok], ["off", true]);

  const taken = pass({ kind: "mode", mode: "off" }, { legacySlot: async () => false });
  const t = await dispatchPass(taken.deps);
  assert.deepEqual([t.status, t.body.ok, t.body.skipped, taken.calls.legacy], [200, true, "Ran less than 14 minutes ago.", []]);

  const unknown = pass({ kind: "mode", mode: "off" }, { legacySlot: async () => null });
  const u = await dispatchPass(unknown.deps);
  assert.deepEqual([u.status, u.body.ok, unknown.calls.legacy], [503, false, []], "a turn that couldn't be taken isn't assumed");
  assert.match(String(u.body.error), /Couldn't take the earlier dispatcher's turn/);
  assert.equal(unknown.calls.runs[0].ok, false);
});

test("staff: SIGNAL for staff, the earlier dispatcher for everyone else, with the staff list read before its turn is taken", async () => {
  const { deps, calls, order } = pass({ kind: "mode", mode: "staff" });
  const r = await dispatchPass(deps);
  assert.equal(r.status, 200);
  assert.deepEqual(calls.signal, ["staff"]);
  assert.deepEqual(calls.legacy.map((x) => [...(x ?? [])]), [["staff-1"]]);
  assert.deepEqual(order, ["signal", "staff", "slot", "legacy"]);
  assert.deepEqual((r.body.signal as Record<string, unknown>).accepted, 1);

  const blind = pass({ kind: "mode", mode: "staff" }, { staffIds: async () => null });
  const b = await dispatchPass(blind.deps);
  assert.deepEqual([b.status, blind.calls.legacy, blind.calls.slot], [503, [], 0], "no list: it can't tell whose are SIGNAL's, so it doesn't run, and its turn isn't spent");
  assert.match(String(b.body.error), /Staff list unavailable/);
});

test("everyone: SIGNAL alone; the earlier dispatcher doesn't run or take its turn", async () => {
  const { deps, calls } = pass({ kind: "mode", mode: "everyone" });
  const r = await dispatchPass(deps);
  assert.deepEqual([r.status, calls.signal, calls.legacy, calls.slot, calls.staff], [200, ["everyone"], [], 0, 0]);
  assert.equal(r.body.skipped, "SIGNAL serves every account.");
});

test("a failed tick or a failed earlier pass is reported, and one never stops the other", async () => {
  const failing = pass({ kind: "mode", mode: "staff" }, { runSignal: async () => { throw new Error("boom"); } });
  const f = await dispatchPass(failing.deps);
  assert.deepEqual([f.status, f.body.ok, failing.calls.legacy.length], [503, false, 1]);
  assert.equal((f.body.signal as Record<string, unknown>).error, "The tick failed.");

  const legacyDown = pass({ kind: "mode", mode: "off" }, { runLegacy: async () => { throw new Error("db"); } });
  const l = await dispatchPass(legacyDown.deps);
  assert.deepEqual([l.status, l.body.ok, l.body.error], [503, false, "Subscriptions unavailable."]);
});
