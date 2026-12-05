import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  account,
  ack,
  claimAccounts,
  claimDeliveries,
  commit,
  deliveriesOf,
  deliveryById,
  due,
  event,
  finish,
  fresh,
  inAnHour,
  mine,
  planFor,
  q,
  recheck,
  rollout,
  save,
  service,
  start,
  stop,
  student,
  type Claimed,
} from "./signal-pg";

/* Project SIGNAL's delivery safety, against the real migrations: every
   delivery is checked again before it is claimed or sent (a lease that ran
   out included) for the account's suspension, the rollout, its
   notification settings, the device's owner, the event's cancellation,
   read state and expiry; turning notifications off stops what is waiting
   and what would be retried; the rollout's changes never let anything
   queued before reach an account outside it; and workers interleaving
   their claims never send anything twice. */

before(start);
after(stop);

const later = () => new Date(Date.now() + 10 * 60_000).toISOString();
const earlier = () => new Date(Date.now() - 1000).toISOString();
const status = (rows: { key: string; status: string; failure_class: string | null }[]) => rows.map((r) => `${r.key} ${r.status}${r.failure_class ? `/${r.failure_class}` : ""}`);

test("turning device notifications off stops what is waiting at once, queued or retrying; a push being sent finishes and is recorded as it went", async () => {
  await fresh();
  const s = await account({ devices: 2 });
  assert.equal((await planFor(s.id, [event("revision-overdue:off")])).deliveries, 2);
  const [inflight] = mine(await claimDeliveries("w-off", 1), s.id);
  // The other device's first try failed: it waits for a retry.
  await planFor(s.id, [event("goal-deadline:off", { rule_id: "goal-deadline", category: "goals" })]);
  const [flaky] = mine(await claimDeliveries("w-off-2", 1), s.id);
  await finish("w-off-2", [{ id: flaky.delivery_id, outcome: "retry", status: 503, class: "server", retryAt: later() }]);
  assert.equal((await deliveryById(flaky.delivery_id)).status, "retrying");

  await save(s.id, { deliver: false });

  const rows = await deliveriesOf(s.id);
  assert.equal(rows.find((r) => r.id === inflight.delivery_id)?.status, "processing", "the push being sent is left to its worker");
  assert.deepEqual(
    rows.filter((r) => r.id !== inflight.delivery_id).map((r) => `${r.status}/${r.failure_class}`),
    ["cancelled/withdrawn", "cancelled/withdrawn", "cancelled/withdrawn"],
    "queued and retrying are stopped in the same save",
  );
  assert.equal(await finish("w-off", [{ id: inflight.delivery_id, outcome: "accepted", status: 201 }]), 1);
  assert.equal((await deliveryById(inflight.delivery_id)).status, "accepted", "what reached the push service is recorded as it went");
  assert.equal(mine(await claimDeliveries("w-off-3"), s.id).length, 0);
  const states = await q<{ key: string; delivery_state: string }>("select key, delivery_state from public.signal_events where user_id = $1 order by key", [s.id]);
  assert.deepEqual(states.map((e) => `${e.key} ${e.delivery_state}`), ["goal-deadline:off none", "revision-overdue:off accepted"], "stopped everywhere reads as never sent");
});

test("a send that fails after notifications were turned off is stopped, not retried, and still counts against the device", async () => {
  await fresh();
  const s = await account({ devices: 1 });
  await planFor(s.id, [event("goal-deadline:retry-off", { rule_id: "goal-deadline", category: "goals" })]);
  const [d] = mine(await claimDeliveries("w-r"), s.id);
  await save(s.id, { enabled: false });
  assert.equal((await deliveryById(d.delivery_id)).status, "processing");
  await finish("w-r", [{ id: d.delivery_id, outcome: "retry", status: 503, class: "server", retryAt: earlier(), error: "Service Unavailable" }]);
  const row = await deliveryById(d.delivery_id);
  assert.deepEqual([row.status, row.failure_class, row.last_status, row.lease_owner], ["cancelled", "withdrawn", 503, null]);
  const sub = await q<{ failure_count: number; last_failure_class: string }>("select failure_count, last_failure_class from public.chronicle_push_subscriptions where id = $1", [s.devices[0]]);
  assert.deepEqual([sub[0].failure_count, sub[0].last_failure_class], [1, "server"]);
  assert.equal(mine(await claimDeliveries("w-r-2"), s.id).length, 0);
});

test("while a batch is being sent, the worker asks again: what hasn't been handed over yet is stopped, and only its own worker can ask", async () => {
  await fresh();
  const s = await account({ devices: 2 });
  await planFor(s.id, [event("journal-unlogged:batch", { rule_id: "journal-unlogged", category: "journal" })]);
  const batch = mine(await claimDeliveries("w-batch"), s.id);
  const ids = batch.map((d) => d.delivery_id);
  assert.equal(ids.length, 2);
  assert.deepEqual(await recheck("w-batch", ids), [], "nothing changed: both still go");
  await save(s.id, { deliver: false });
  assert.deepEqual(await recheck("w-other", ids), [], "a worker that doesn't hold them can't stop them");
  const stopped = await recheck("w-batch", ids);
  assert.deepEqual(stopped.map((x) => x.reason).sort(), ["withdrawn", "withdrawn"]);
  assert.deepEqual(status(await deliveriesOf(s.id)), ["journal-unlogged:batch cancelled/withdrawn", "journal-unlogged:batch cancelled/withdrawn"]);
  assert.equal(await finish("w-batch", ids.map((id) => ({ id, outcome: "accepted", status: 201 }))), 0, "a late answer for a stopped push isn't taken");
});

test("muting one kind of reminder stops only that kind's waiting pushes", async () => {
  await fresh();
  const s = await account({ devices: 1 });
  await planFor(s.id, [
    event("habits-pending:mute", { rule_id: "habits-pending", category: "habits" }),
    event("revision-overdue:mute", { rule_id: "revision-overdue", category: "revision" }),
  ]);
  await save(s.id, { mutedRules: ["habits-pending"] });
  assert.deepEqual(status(await deliveriesOf(s.id)), ["habits-pending:mute cancelled/withdrawn", "revision-overdue:mute queued"]);
  await save(s.id, { mutedCategories: ["revision"] });
  assert.deepEqual(status(await deliveriesOf(s.id)), ["habits-pending:mute cancelled/withdrawn", "revision-overdue:mute cancelled/withdrawn"]);
});

test("a settings change that lands while a plan is being written is still caught when the delivery is claimed", async () => {
  await fresh();
  const s = await account({ devices: 1 });
  await due(s.id);
  assert.deepEqual(await claimAccounts("w-race"), [s.id]);
  // The worker read the account with notifications on; the student turns them off before the plan is saved.
  await save(s.id, { deliver: false });
  const r = await commit("w-race", [{ user: s.id, next: inAnHour(), result: "x", cancel: [], events: [event("revision-overdue:race")] }]);
  assert.equal(r.deliveries, 1, "written from what the worker read");
  assert.equal(mine(await claimDeliveries("w-race-send"), s.id).length, 0, "but never claimed");
  assert.deepEqual(status(await deliveriesOf(s.id)), ["revision-overdue:race cancelled/withdrawn"]);

  // And a change the save's own check missed (a trigger that couldn't run) is caught the same way.
  const t = await account({ devices: 1 });
  await planFor(t.id, [event("revision-overdue:missed")]);
  await q("alter table public.chronicle_state disable trigger signal_chronicle_due");
  try {
    await save(t.id, { mutedCategories: ["revision"] });
  } finally {
    await q("alter table public.chronicle_state enable trigger signal_chronicle_due");
  }
  assert.deepEqual(status(await deliveriesOf(t.id)), ["revision-overdue:missed queued"]);
  assert.equal(mine(await claimDeliveries("w-missed"), t.id).length, 0);
  assert.deepEqual(status(await deliveriesOf(t.id)), ["revision-overdue:missed cancelled/withdrawn"]);
});

test("a suspended account gets nothing more: what waits is stopped when claimed, it isn't planned, and a plan read before isn't written", async () => {
  await fresh();
  const s = await account({ devices: 1 });
  await planFor(s.id, [event("revision-overdue:suspended")]);
  await due(s.id);
  assert.deepEqual(await claimAccounts("w-susp"), [s.id]);
  await q("update auth.users set banned_until = '2999-01-01' where id = $1", [s.id]);

  assert.equal(mine(await claimDeliveries("w-susp-send"), s.id).length, 0);
  assert.deepEqual(status(await deliveriesOf(s.id)), ["revision-overdue:suspended cancelled/suspended"]);
  const late = await commit("w-susp", [{ user: s.id, next: inAnHour(), result: "x", cancel: [], events: [event("goal-deadline:suspended", { rule_id: "goal-deadline", category: "goals" })] }]);
  assert.deepEqual(late, { committed: 0, events: 0, deliveries: 0, skipped: 1 });
  assert.equal((await q("select 1 from public.signal_events where user_id = $1 and key = 'goal-deadline:suspended'", [s.id])).length, 0);
  assert.deepEqual((await q<{ lease_owner: string | null }>("select lease_owner from public.signal_accounts where user_id = $1", [s.id]))[0], { lease_owner: null });
  await due(s.id);
  assert.deepEqual(await claimAccounts("w-susp-2"), [], "not planned while suspended");

  await q("update auth.users set banned_until = null where id = $1", [s.id]);
  assert.deepEqual(await claimAccounts("w-susp-3"), [s.id], "restored: planned again");
});

test("a lease that ran out is checked again before it is taken over: read meanwhile, it stops; still wanted, it goes with a new token", async () => {
  await fresh();
  const s = await account({ devices: 2 });
  await planFor(s.id, [event("roadmap-due-today:lease", { rule_id: "roadmap-due-today", category: "roadmap" })]);
  const dead = mine(await claimDeliveries("w-dead"), s.id);
  assert.equal(dead.length, 2);
  // The worker stops mid-send; the student reads it on another device; the leases run out.
  await student(s.id, "select public.signal_mark(array['roadmap-due-today:lease'], 'read')");
  await q("update public.signal_deliveries set lease_until = now() - interval '1 second' where lease_owner = 'w-dead'");
  assert.equal(mine(await claimDeliveries("w-next"), s.id).length, 0, "read: never sent again");
  assert.deepEqual(status(await deliveriesOf(s.id)), ["roadmap-due-today:lease cancelled/cancelled", "roadmap-due-today:lease cancelled/cancelled"]);

  const t = await account({ devices: 1 });
  await planFor(t.id, [event("goal-ready:lease", { rule_id: "goal-ready", category: "goals", priority: "normal" })]);
  const [old] = mine(await claimDeliveries("w-old"), t.id);
  await q("update public.signal_deliveries set lease_until = now() - interval '1 second' where id = $1", [old.delivery_id]);
  const [taken] = mine(await claimDeliveries("w-new"), t.id);
  assert.equal(taken.delivery_id, old.delivery_id);
  assert.equal(taken.attempts, 2);
  assert.notEqual(taken.ack_token, old.ack_token);
  assert.equal(await ack(old.ack_token, "displayed"), "unknown", "the first attempt's token no longer counts");
  assert.equal(await finish("w-old", [{ id: old.delivery_id, outcome: "failed", status: 400, class: "payload" }]), 0, "the worker that lost the lease can't record anything");
  assert.equal((await deliveryById(old.delivery_id)).lease_owner, "w-new");
  assert.equal(await finish("w-new", [{ id: taken.delivery_id, outcome: "accepted", status: 201 }]), 1);
  assert.equal(await ack(taken.ack_token, "displayed"), "ok");
});

test("a test is sent by the request that asked for it, or not at all: the worker never sends one later", async () => {
  await fresh();
  const s = await account({ devices: 1 });
  const t = (await service<{ r: { deliveries: { delivery_id: string }[] } }>("select public.signal_test_begin($1, null, 'w-test-crash') as r", [s.id]))[0].r;
  assert.equal(t.deliveries.length, 1);
  // The request never finished; its lease runs out.
  await q("update public.signal_deliveries set lease_until = now() - interval '1 second' where id = $1", [t.deliveries[0].delivery_id]);
  assert.equal(mine(await claimDeliveries("w-after-test"), s.id).length, 0);
  const row = await deliveryById(t.deliveries[0].delivery_id);
  assert.deepEqual([row.status, row.failure_class], ["cancelled", "abandoned"]);
});

/** A security notice that is pushed: the account's own, recorded read when made, like a new device's. */
async function securityNotice(user: string, device: string, key: string) {
  const e = await q<{ id: string }>(
    "insert into public.signal_events (user_id, key, kind, source, category, priority, title, dedupe_key, routine, surfaced_at, read_at, expires_at) values ($1, $2, 'account', 'system', 'account', 'high', 'A new device signed in', $2, false, now(), now(), now() + interval '1 day') returning id",
    [user, key],
  );
  await q("insert into public.signal_deliveries (event_id, user_id, subscription_id, expires_at, priority) values ($1, $2, $3, now() + interval '1 hour', 0)", [e[0].id, user, device]);
}

test("a security notice ignores the notification settings, but never reaches another account's device, a suspended account, or one outside the rollout", async () => {
  await fresh();
  const s = await account({ devices: 1, deliver: false, notify: { enabled: false, mutedCategories: ["account"] } });
  await securityNotice(s.id, s.devices[0], "account:signin-1");
  const [sent] = mine(await claimDeliveries("w-sec"), s.id);
  assert.equal(sent?.event.kind, "account", "notifications off, muted and already read: it still goes");
  await finish("w-sec", [{ id: sent.delivery_id, outcome: "accepted", status: 201 }]);

  // The device moved to another account: nothing of this one's goes to it.
  const other = await account();
  await securityNotice(s.id, s.devices[0], "account:signin-2");
  await q("update public.chronicle_push_subscriptions set user_id = $1 where id = $2", [other.id, s.devices[0]]);
  assert.equal(mine(await claimDeliveries("w-sec-2"), s.id).length, 0);
  assert.deepEqual(status(await deliveriesOf(s.id)).slice(-1), ["account:signin-2 cancelled/reassigned"]);

  const t = await account({ devices: 1 });
  await securityNotice(t.id, t.devices[0], "account:signin-3");
  await q("update auth.users set banned_until = '2999-01-01' where id = $1", [t.id]);
  assert.equal(mine(await claimDeliveries("w-sec-3"), t.id).length, 0);
  assert.deepEqual(status(await deliveriesOf(t.id)), ["account:signin-3 cancelled/suspended"]);

  const u = await account({ devices: 1 });
  await securityNotice(u.id, u.devices[0], "account:signin-4");
  await rollout("staff");
  try {
    assert.deepEqual(status(await deliveriesOf(u.id)), ["account:signin-4 cancelled/rollout"]);
  } finally {
    await rollout("everyone");
  }
});

test("a new device is noted in the account's history whatever its notification settings", async () => {
  const s = await account({ notify: { enabled: false } });
  const endpoint = `https://fcm.googleapis.com/fcm/send/security-${s.id}`;
  await service("select public.signal_register_device($1, $2, 'p256', 'auth', 'android', 'Asia/Kolkata', 'UA', false, 'your Android phone')", [s.id, endpoint]);
  const notes = await q<{ kind: string; read_at: Date | null }>("select kind, read_at from public.signal_events where user_id = $1", [s.id]);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].kind, "account");
  assert.ok(notes[0].read_at);
});

test("workers interleaving their claims, plans and sends never send anything twice; one that dies mid-send is taken over once", async () => {
  await fresh();
  const accounts = [];
  for (let i = 0; i < 24; i++) accounts.push(await account({ devices: 2 }));
  const ours = new Set(accounts.map((a) => a.id));
  for (const a of accounts) await due(a.id);
  const claims = new Map<string, string[]>();
  let deadBatch: Claimed[] = [];

  async function worker(owner: string, dies: boolean) {
    for (let round = 0; round < 12; round++) {
      const users = (await claimAccounts(owner, 5)).filter((u) => ours.has(u));
      if (users.length) {
        await commit(owner, users.map((u) => ({ user: u, next: inAnHour(), result: "x", cancel: [], events: [event(`revision-overdue:${u}`)] })));
      }
      const batch = (await claimDeliveries(owner, 7)).filter((d) => ours.has(d.user_id));
      for (const d of batch) claims.set(d.delivery_id, [...(claims.get(d.delivery_id) ?? []), owner]);
      if (dies && batch.length) {
        // Stops mid-send: its leases run out; its answer comes back long after.
        deadBatch = batch;
        await q("update public.signal_deliveries set lease_until = now() - interval '1 second' where lease_owner = $1", [owner]);
        return;
      }
      await finish(owner, batch.map((d) => ({ id: d.delivery_id, outcome: "accepted", status: 201 })));
      await new Promise((r) => setImmediate(r));
    }
  }
  await Promise.all([worker("w-a", false), worker("w-b", false), worker("w-dead", true), worker("w-c", false)]);
  await worker("w-drain", false);

  const events = await q<{ user_id: string; n: number }>("select user_id, count(*)::int as n from public.signal_events where user_id = any ($1) group by user_id", [[...ours]]);
  assert.equal(events.length, 24);
  assert.ok(events.every((e) => e.n === 1), "one event per account, however many workers planned");
  const rows = await q<{ id: string; status: string; attempts: number }>("select id, status, attempts from public.signal_deliveries where user_id = any ($1)", [[...ours]]);
  assert.equal(rows.length, 48, "one delivery per device");
  assert.ok(rows.every((r) => r.status === "accepted"), "every one accepted");
  assert.ok(deadBatch.length > 0, "the dead worker had claimed some");
  const dead = new Set(deadBatch.map((d) => d.delivery_id));
  for (const [id, owners] of claims) {
    if (dead.has(id)) {
      assert.equal(owners.length, 2, "taken over once, after its lease ran out");
      assert.equal(owners[0], "w-dead");
    } else {
      assert.equal(owners.length, 1, `claimed once: ${owners.join(", ")}`);
    }
  }
  assert.equal(claims.size, 48);
  assert.equal(await finish("w-dead", deadBatch.map((d) => ({ id: d.delivery_id, outcome: "failed", status: 400, class: "payload" }))), 0, "its late answer changes nothing");
});

test("narrowing the rollout stops what waits outside it, and widening it again brings nothing back", async () => {
  await fresh();
  const staffer = await account({ devices: 1, staff: true });
  const member = await account({ devices: 1 });
  await planFor(staffer.id, [event("revision-overdue:ro-staff")]);
  await planFor(member.id, [event("revision-overdue:ro-member")]);
  // One of the member's was mid-send when its worker stopped.
  await planFor(member.id, [event("goal-deadline:ro-member", { rule_id: "goal-deadline", category: "goals", priority: "critical" })]);
  const [stuck] = mine(await claimDeliveries("w-stuck", 1), member.id);
  assert.equal(stuck.event.key, "goal-deadline:ro-member");
  await q("update public.signal_deliveries set lease_until = now() - interval '1 second' where id = $1", [stuck.delivery_id]);

  try {
    await rollout("staff");
    assert.deepEqual(status(await deliveriesOf(member.id)), ["goal-deadline:ro-member cancelled/rollout", "revision-overdue:ro-member cancelled/rollout"]);
    assert.deepEqual(status(await deliveriesOf(staffer.id)), ["revision-overdue:ro-staff queued"]);
    // A worker that read "everyone" before the change plans staff only now.
    await due(staffer.id);
    await due(member.id);
    assert.deepEqual(await claimAccounts("w-ro"), [staffer.id]);
    const [kept] = mine(await claimDeliveries("w-ro-send"), staffer.id);
    assert.ok(kept, "staff are still served");
    await finish("w-ro-send", [{ id: kept.delivery_id, outcome: "accepted", status: 201 }]);
    await planFor(staffer.id, [event("goal-deadline:ro-staff", { rule_id: "goal-deadline", category: "goals" })]);

    await rollout("off");
    assert.deepEqual(status(await deliveriesOf(staffer.id)), ["goal-deadline:ro-staff cancelled/rollout", "revision-overdue:ro-staff accepted"]);
    await due(staffer.id);
    assert.deepEqual(await claimAccounts("w-ro-off"), [], "nobody is planned");
    assert.deepEqual(await claimAccounts("w-ro-off", 50, "staff"), []);

    await rollout("everyone");
    assert.equal(mine(await claimDeliveries("w-ro-back"), staffer.id).length + mine(await claimDeliveries("w-ro-back-2"), member.id).length, 0, "nothing from before is sent");
    assert.deepEqual(status(await deliveriesOf(member.id)), ["goal-deadline:ro-member cancelled/rollout", "revision-overdue:ro-member cancelled/rollout"]);
  } finally {
    await rollout("everyone");
  }
});

test("a plan worked out before the rollout narrowed isn't written for an account it no longer serves", async () => {
  await fresh();
  const member = await account({ devices: 1 });
  await due(member.id);
  assert.deepEqual(await claimAccounts("w-before"), [member.id]);
  try {
    await rollout("staff");
    const r = await commit("w-before", [{ user: member.id, next: inAnHour(), result: "x", cancel: [], events: [event("revision-overdue:late-plan")] }]);
    assert.deepEqual(r, { committed: 0, events: 0, deliveries: 0, skipped: 1 });
    assert.equal((await deliveriesOf(member.id)).length, 0);
  } finally {
    await rollout("everyone");
  }
});

test("leaving the staff while SIGNAL serves staff only stops that account's waiting notifications", async () => {
  await fresh();
  try {
    await rollout("staff");
    const s = await account({ devices: 1, staff: true });
    await planFor(s.id, [event("revision-overdue:left-staff")], "staff");
    assert.deepEqual(status(await deliveriesOf(s.id)), ["revision-overdue:left-staff queued"]);
    await q("delete from public.platform_admin_memberships where user_id = $1", [s.id]);
    assert.deepEqual(status(await deliveriesOf(s.id)), ["revision-overdue:left-staff cancelled/rollout"]);
  } finally {
    await rollout("everyone");
  }
});

test("a push being sent when the rollout narrows is recorded as it went: checked again before sending, never retried", async () => {
  await fresh();
  const s = await account({ devices: 2 });
  await planFor(s.id, [event("revision-overdue:ro-inflight")]);
  const [first, second] = mine(await claimDeliveries("w-ro-in"), s.id);
  try {
    await rollout("staff");
    assert.deepEqual((await deliveriesOf(s.id)).map((r) => r.status), ["processing", "processing"], "left to its worker");
    // Not yet handed over: stopped by the worker's check.
    assert.deepEqual(await recheck("w-ro-in", [second.delivery_id]), [{ delivery_id: second.delivery_id, reason: "rollout" }]);
    // Handed over and failed: not retried.
    await finish("w-ro-in", [{ id: first.delivery_id, outcome: "retry", status: 500, class: "server", retryAt: earlier() }]);
    assert.deepEqual(status(await deliveriesOf(s.id)), ["revision-overdue:ro-inflight cancelled/rollout", "revision-overdue:ro-inflight cancelled/rollout"]);
  } finally {
    await rollout("everyone");
  }
});

test("the team's notifications follow the rollout: in everyone's history, on devices only where SIGNAL serves and they allow it", async () => {
  await fresh();
  const admin = await account({ devices: 1, staff: true });
  const member = await account({ devices: 1 });
  const audience = { kind: "selected", users: [admin.id, member.id] };
  const save1 = async (title: string) =>
    (await service<{ c: { id: string } }>("select public.signal_admin_save_campaign($1, null, $2::jsonb) as c", [admin.id, JSON.stringify({ title, body: "Sunday 9 pm, for ten minutes.", push: true, audience })]))[0].c;
  const estimate = async () =>
    (await service<{ e: Record<string, unknown> }>("select public.signal_admin_estimate($1, $2::jsonb, true) as e", [admin.id, JSON.stringify(audience)]))[0].e;
  const pushedTo = async (id: string) =>
    (await q<{ user_id: string }>("select d.user_id from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.campaign_id = $1", [id])).map((r) => r.user_id);
  const testIt = async (id: string) => (await service<{ r: { devices: number; served: boolean } }>("select public.signal_admin_campaign_test($1, $2) as r", [admin.id, id]))[0].r;

  try {
    await rollout("off");
    assert.deepEqual(await estimate(), { users: 2, inAppNow: 0, pushUsers: 0, devices: 0, relay: "off" });
    const off = await save1("Maintenance tonight");
    assert.deepEqual(await testIt(off.id), { inApp: true, devices: 0, served: false }, "a test reaches no device while SIGNAL serves nobody");
    await service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin.id, off.id]);
    assert.equal((await q("select 1 from public.signal_events where campaign_id = $1", [off.id])).length, 2, "kept in both histories");
    assert.deepEqual(await pushedTo(off.id), [], "and pushed to nobody");

    await rollout("staff");
    assert.deepEqual(await estimate(), { users: 2, inAppNow: 1, pushUsers: 1, devices: 1, relay: "staff" });
    const staffOnly = await save1("New: Focus Mode");
    assert.deepEqual(await testIt(staffOnly.id), { inApp: true, devices: 1, served: true });
    await service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin.id, staffOnly.id]);
    assert.deepEqual(await pushedTo(staffOnly.id), [admin.id], "pushed to staff only");

    await rollout("everyone");
    const all = await save1("Exam schedule out");
    await service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin.id, all.id]);
    assert.deepEqual((await pushedTo(all.id)).sort(), [admin.id, member.id].sort());
    // Read in the app first: its push isn't needed. Muting the team's notifications stops the rest.
    await student(member.id, "select public.signal_mark(array[$1], 'read')", [`campaign:${all.id}`]);
    const [memberPush] = (await deliveriesOf(member.id)).filter((r) => r.key === `campaign:${all.id}`);
    assert.deepEqual([memberPush.status, memberPush.failure_class], ["cancelled", "cancelled"]);
    await save(admin.id, { mutedCategories: ["updates"] });
    const adminPushes = (await deliveriesOf(admin.id)).filter((r) => r.key === `campaign:${all.id}`);
    assert.deepEqual(adminPushes.map((r) => `${r.status}/${r.failure_class}`), ["cancelled/withdrawn"]);
  } finally {
    await rollout("everyone");
  }
});

test("a campaign read in the app before its push is claimed isn't pushed, even if the read was missed when it happened", async () => {
  await fresh();
  const admin = await account({ staff: true });
  const s = await account({ devices: 1 });
  const c = (await service<{ c: { id: string } }>("select public.signal_admin_save_campaign($1, null, $2::jsonb) as c", [admin.id, JSON.stringify({ title: "Your feedback", body: "We fixed what you reported.", push: true, audience: { kind: "selected", users: [s.id] } })]))[0].c;
  await service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin.id, c.id]);
  await q("update public.signal_events set read_at = now() where campaign_id = $1", [c.id]);
  assert.equal(mine(await claimDeliveries("w-campaign"), s.id).length, 0);
  assert.deepEqual(status(await deliveriesOf(s.id)), [`campaign:${c.id} cancelled/cancelled`]);
});

test("the Control Room counts what was stopped before sending apart from what failed", async () => {
  const admin = await account({ staff: true });
  const o = (await service<{ o: { deliveries: { failureClasses: Record<string, number>; stopped7d: Record<string, number> } } }>("select public.signal_admin_overview($1) as o", [admin.id]))[0].o;
  for (const cls of ["withdrawn", "rollout", "suspended", "abandoned", "reassigned", "cancelled"]) {
    assert.ok((o.deliveries.stopped7d[cls] ?? 0) > 0, `${cls} counted as stopped`);
    assert.equal(o.deliveries.failureClasses[cls], undefined, `${cls} isn't a failure`);
  }
});

test("the settings check matches the app's: on, device notifications on, neither the kind nor its category muted", async () => {
  const cases: [unknown, string, string | null, boolean][] = [
    [{ enabled: true, deliver: true }, "revision", "revision-overdue", true],
    [{ deliver: true }, "revision", "revision-overdue", true],
    [{ enabled: false, deliver: true }, "revision", "revision-overdue", false],
    [{ enabled: true }, "revision", "revision-overdue", false],
    [{ enabled: true, deliver: false }, "revision", "revision-overdue", false],
    [{ deliver: true, mutedCategories: ["revision"] }, "revision", "revision-overdue", false],
    [{ deliver: true, mutedRules: ["revision-overdue"] }, "revision", "revision-overdue", false],
    [{ deliver: true, mutedRules: ["revision-overdue"] }, "revision", "revision-due-today", true],
    [{ deliver: true, mutedCategories: ["updates"] }, "updates", null, false],
    [{ deliver: true, mutedCategories: "revision" }, "revision", "revision-overdue", true],
    [null, "revision", "revision-overdue", false],
    ["on", "revision", "revision-overdue", false],
  ];
  for (const [notify, category, rule, expected] of cases) {
    const r = await q<{ ok: boolean }>("select public.signal_consent_in($1::jsonb, $2, $3) as ok", [JSON.stringify(notify), category, rule]);
    assert.equal(r[0].ok, expected, JSON.stringify([notify, category, rule]));
  }
});
