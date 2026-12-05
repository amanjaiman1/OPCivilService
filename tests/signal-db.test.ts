import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { safeHref } from "@/lib/signal/model";

/* Project SIGNAL's database: the queue, its leases and its idempotency, each
   device's own outcome, a device changing hands, what students may read and
   do, the team's broadcasts and their audiences, and the clean-up. Against a
   throwaway Postgres with every real migration applied, as Supabase's roles
   (anon, authenticated, service_role) see it. */

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const shim = /const SUPABASE_SHIM = `([\s\S]*?)`;/.exec(read("scripts/test-db.mjs"))?.[1] ?? "";
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

let db: PGlite;
let n = 0;
/** A fresh id, so each test works on its own accounts. */
const uid = () => `5a000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}
async function as<T = Record<string, unknown>>(role: "authenticated" | "service_role" | "anon", user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(user ? { sub: user, role } : { role })]);
    await tx.query(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const service = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => as<T>("service_role", null, sql, params);
const student = <T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) => as<T>("authenticated", user, sql, params);

async function account(opts: { email?: string; banned?: boolean; deliver?: boolean; devices?: number; platform?: string; notify?: Record<string, unknown> } = {}) {
  const id = uid();
  await q("insert into auth.users (id, email, banned_until) values ($1, $2, $3)", [id, opts.email ?? `${id}@example.com`, opts.banned ? "2999-01-01" : null]);
  // An account with a device has device notifications on unless a test says otherwise: claims read the settings again.
  const deliver = opts.deliver ?? ((opts.devices ?? 0) > 0 ? true : undefined);
  if (deliver !== undefined || opts.notify) {
    await q("insert into public.chronicle_state (user_id, data) values ($1, $2)", [id, JSON.stringify({ notify: { enabled: true, deliver: deliver ?? false, ...opts.notify } })]);
  }
  const devices: string[] = [];
  for (let i = 0; i < (opts.devices ?? 0); i++) {
    const rows = await q<{ id: string }>(
      "insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth, platform) values ($1, $2, 'k', 'a', $3) returning id",
      [id, `https://fcm.googleapis.com/fcm/send/${id}-${i}`, opts.platform ?? "android"],
    );
    devices.push(rows[0].id);
  }
  return { id, devices };
}

function event(key: string, extra: Record<string, unknown> = {}) {
  return {
    key,
    dedupe_key: key.split(":")[0],
    group_key: `rhythm:2026-12-04:morning:${key.split(":")[0]}`,
    category: "revision",
    priority: "high",
    rule_id: "revision-overdue",
    title: "3 revisions overdue",
    body: "The oldest has been waiting 2 days.",
    push_title: "Revision",
    push_body: "3 revisions are past their date.",
    href: "/revision",
    action_label: "Open revision",
    local_day: "2026-12-04",
    window_id: "morning",
    routine: true,
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
    push: true,
    payload: { badge: 2 },
    ...extra,
  };
}

async function due(user: string) {
  await q("insert into public.signal_accounts (user_id, next_plan_at) values ($1, now() - interval '1 minute') on conflict (user_id) do update set next_plan_at = now() - interval '1 minute', lease_owner = null, lease_until = null", [user]);
}

async function claimAccounts(owner: string, limit = 50): Promise<string[]> {
  const rows = await service<{ signal_claim_accounts: string }>("select public.signal_claim_accounts($1, $2, 120, 'everyone')", [owner, limit]);
  return rows.map((r) => r.signal_claim_accounts);
}

async function commit(owner: string, plans: unknown[]) {
  const rows = await service<{ r: { committed: number; events: number; deliveries: number; skipped: number } }>("select public.signal_plan_commit($1, $2::jsonb) as r", [owner, JSON.stringify(plans)]);
  return rows[0].r;
}

type Claimed = { delivery_id: string; user_id: string; subscription_id: string; ack_token: string; attempts: number; event: { key: string; tag: string } };
async function claimDeliveries(owner: string, limit = 100): Promise<Claimed[]> {
  return service<Claimed>("select * from public.signal_claim_deliveries($1, $2, 120)", [owner, limit]);
}

async function finish(owner: string, results: unknown[]) {
  await service("select public.signal_finish_deliveries($1, $2::jsonb)", [owner, JSON.stringify(results)]);
}

before(async () => {
  assert.ok(shim.includes("create role anon"), "found the Supabase shim in scripts/test-db.mjs");
  db = new PGlite();
  await db.exec(shim);
  await db.exec(read("supabase/tests/storage_shim.sql"));
  await db.exec(read("supabase/tests/realtime_shim.sql"));
  await db.exec(read("supabase/schema.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(read(join("supabase/migrations", f)));
  }
  // Every account below is served by the new worker.
  await q("insert into public.platform_settings (key, value) values ('signal_relay', '\"everyone\"') on conflict (key) do update set value = excluded.value");
});

after(async () => {
  await db?.close();
});

test("claims never overlap: each due account goes to one worker, and an expired lease is taken over", async () => {
  await q("update public.signal_accounts set next_plan_at = now() + interval '1 day'");
  const a = await account();
  const b = await account();
  const c = await account();
  for (const x of [a, b, c]) await due(x.id);
  const first = await claimAccounts("worker-1", 2);
  const second = await claimAccounts("worker-2", 10);
  const third = await claimAccounts("worker-3", 10);
  assert.equal(first.length, 2);
  assert.equal(second.length, 1);
  assert.equal(third.length, 0, "nothing left to claim");
  assert.equal(new Set([...first, ...second]).size, 3, "no account claimed twice");
  // worker-1 stops mid-tick: its leases run out and another worker takes them.
  await q("update public.signal_accounts set lease_until = now() - interval '1 second' where lease_owner = 'worker-1'");
  const recovered = await claimAccounts("worker-4", 10);
  assert.deepEqual(recovered.sort(), first.sort());
  // A worker that lost its lease can't write a plan.
  const late = await commit("worker-1", [{ user: first[0], next: new Date(Date.now() + 3600_000).toISOString(), result: "late", events: [event(`revision-overdue:late-${n}`)], cancel: [] }]);
  assert.equal(late.committed, 0);
  assert.equal(late.events, 0);
});

test("a plan lands once: one event per key, one delivery per device, and a replay creates nothing", async () => {
  const s = await account({ devices: 2 });
  await due(s.id);
  assert.deepEqual(await claimAccounts("w-plan"), [s.id]);
  // Two reminders that go out together: the lead carries the push, the member rides along in its group.
  const group_key = "rhythm:2026-12-04:morning:revision-overdue";
  const plan = {
    user: s.id,
    next: new Date(Date.now() + 2 * 3600_000).toISOString(),
    result: "Sending 2 together.",
    events: [event("revision-overdue:2026-12-04", { group_key }), event("mistakes-due:2026-12-04", { push: false, rule_id: "mistakes-due", group_key })],
    cancel: [],
  };
  const first = await commit("w-plan", [plan]);
  assert.deepEqual(first, { committed: 1, events: 2, deliveries: 2, skipped: 0 });
  // Replayed by the same worker after its lease was released: the lease is gone, nothing lands.
  const replay = await commit("w-plan", [plan]);
  assert.equal(replay.committed, 0);
  // Planned again later by any worker: the same keys are left alone.
  await due(s.id);
  await claimAccounts("w-again");
  const again = await commit("w-again", [plan]);
  assert.deepEqual(again, { committed: 1, events: 0, deliveries: 0, skipped: 0 });
  const rows = await q<{ key: string; delivery_state: string }>("select key, delivery_state from public.signal_events where user_id = $1 order by key", [s.id]);
  assert.deepEqual(rows, [
    { key: "mistakes-due:2026-12-04", delivery_state: "pending" },
    { key: "revision-overdue:2026-12-04", delivery_state: "pending" },
  ], "a group's members share the lead's delivery state");
  const next = await q<{ next_plan_at: Date; lease_owner: string | null }>("select next_plan_at, lease_owner from public.signal_accounts where user_id = $1", [s.id]);
  assert.equal(next[0].lease_owner, null);
  assert.ok(next[0].next_plan_at.getTime() > Date.now() + 3600_000);
});

test("each device has its own outcome: a failure on one never hides behind success on another", async () => {
  await q("update public.signal_deliveries set status = 'cancelled' where status in ('queued', 'retrying', 'processing')");
  const s = await account({ devices: 3 });
  await due(s.id);
  await claimAccounts("w-dev");
  await commit("w-dev", [{ user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [event("revision-overdue:devices")], cancel: [] }]);
  const batch = await claimDeliveries("w-send");
  const mine = batch.filter((d) => d.user_id === s.id);
  assert.equal(mine.length, 3);
  for (const d of mine) assert.match(d.ack_token, /^[a-f0-9]{64}$/, "each attempt carries its own acknowledgement token");
  const [ok, flaky, gone] = mine;
  await finish("w-send", [
    { id: ok.delivery_id, outcome: "accepted", status: 201 },
    { id: flaky.delivery_id, outcome: "retry", status: 503, class: "server", retryAt: new Date(Date.now() - 1000).toISOString() },
    { id: gone.delivery_id, outcome: "gone", status: 410, class: "gone" },
  ]);
  const ev = await q<{ delivery_state: string; surfaced_at: Date | null }>("select delivery_state, surfaced_at from public.signal_events where user_id = $1", [s.id]);
  assert.equal(ev[0].delivery_state, "accepted");
  assert.ok(ev[0].surfaced_at);
  const subs = await q<{ id: string; retired_at: Date | null; failure_count: number; last_success_at: Date | null }>(
    "select id, retired_at, failure_count, last_success_at from public.chronicle_push_subscriptions where user_id = $1",
    [s.id],
  );
  const byId = new Map(subs.map((x) => [x.id, x]));
  assert.ok(byId.get(ok.subscription_id)?.last_success_at);
  assert.equal(byId.get(flaky.subscription_id)?.failure_count, 1);
  assert.equal(byId.get(flaky.subscription_id)?.retired_at, null, "a temporary failure never retires a device");
  assert.ok(byId.get(gone.subscription_id)?.retired_at, "404/410 retires that device only");
  // The flaky device is tried again on its own; the retired one never is.
  await q("update public.signal_deliveries set next_attempt_at = now() - interval '1 second' where id = $1", [flaky.delivery_id]);
  const retry = (await claimDeliveries("w-send-2")).filter((d) => d.user_id === s.id);
  assert.deepEqual(retry.map((d) => d.delivery_id), [flaky.delivery_id]);
  assert.equal(retry[0].attempts, 2);
  // A lease that runs out mid-send is claimed again rather than lost.
  await q("update public.signal_deliveries set lease_until = now() - interval '1 second' where id = $1", [flaky.delivery_id]);
  const recovered = (await claimDeliveries("w-send-3")).filter((d) => d.user_id === s.id);
  assert.deepEqual(recovered.map((d) => d.delivery_id), [flaky.delivery_id]);
  // Out of attempts: failed, not retried for ever.
  await q("update public.signal_deliveries set attempts = 6, status = 'retrying', lease_owner = null, next_attempt_at = now() - interval '1 second' where id = $1", [flaky.delivery_id]);
  assert.equal((await claimDeliveries("w-send-4")).filter((d) => d.user_id === s.id).length, 0);
  const st = await q<{ status: string }>("select status from public.signal_deliveries where id = $1", [flaky.delivery_id]);
  assert.equal(st[0].status, "failed");
});

test("a shared device that changes hands takes nothing of the previous account with it", async () => {
  const first = await account({ devices: 1 });
  const second = await account();
  await due(first.id);
  await claimAccounts("w-share");
  await commit("w-share", [{ user: first.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [event("goal-deadline:shared", { rule_id: "goal-deadline", category: "goals" })], cancel: [] }]);
  // The second person signs in on the same browser: the subscribe route moves the row and tells SIGNAL.
  await q("update public.chronicle_push_subscriptions set user_id = $1 where id = $2", [second.id, first.devices[0]]);
  await service("select public.signal_device_registered($1, $2, true, 'Your Android phone')", [second.id, first.devices[0]]);
  const left = await q<{ status: string; failure_class: string }>(
    "select d.status, d.failure_class from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.key = 'goal-deadline:shared'",
  );
  assert.deepEqual(left, [{ status: "cancelled", failure_class: "reassigned" }]);
  assert.equal((await claimDeliveries("w-share-send")).filter((d) => d.user_id === first.id).length, 0);
  const notes = await q<{ title: string; read_at: Date | null }>("select title, read_at from public.signal_events where user_id = $1 and kind = 'account'", [second.id]);
  assert.equal(notes[0].title, "Notifications are on for Your Android phone");
  assert.ok(notes[0].read_at, "the new owner's history notes it, already read");
});

test("registering a device is one call: new to the account or not, and a browser changing hands drops the previous account's queue", async () => {
  const a = await account();
  const b = await account();
  const endpoint = `https://fcm.googleapis.com/fcm/send/register-${n}`;
  const register = async (user: string) =>
    (await service<{ r: { id: string; new: boolean } }>("select public.signal_register_device($1, $2, 'p256', 'auth', 'android', 'Asia/Kolkata', 'UA', false, 'your Android device') as r", [user, endpoint]))[0].r;
  const first = await register(a.id);
  assert.equal(first.new, true);
  assert.equal((await register(a.id)).new, false, "the same browser again is the same device");
  await due(a.id);
  await claimAccounts("w-reg");
  await commit("w-reg", [{ user: a.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [event("goal-deadline:reg", { rule_id: "goal-deadline", category: "goals" })], cancel: [] }]);
  const moved = await register(b.id);
  assert.deepEqual([moved.id, moved.new], [first.id, true], "the same row, now the other account's, and new to it");
  const left = await q<{ status: string }>("select d.status from public.signal_deliveries d where d.subscription_id = $1", [first.id]);
  assert.deepEqual(left.map((r) => r.status), ["cancelled"]);
  const row = await q<{ user_id: string; verified_at: Date | null; failure_count: number }>("select user_id, verified_at, failure_count from public.chronicle_push_subscriptions where id = $1", [first.id]);
  assert.deepEqual([row[0].user_id, row[0].verified_at, row[0].failure_count], [b.id, null, 0], "registered is not confirmed: only a received test confirms");
  assert.equal((await q("select 1 from public.signal_events where user_id = $1 and key = $2", [b.id, `device:${first.id}`])).length, 1);
  await assert.rejects(student(a.id, "select public.signal_register_device($1, $2, 'p', 'a', null, null, null, null, null)", [a.id, endpoint]), /permission denied/);
});

test("reading it, opening it, or seeing it in the app stops the pushes still on their way", async () => {
  await q("update public.signal_deliveries set status = 'cancelled' where status in ('queued', 'retrying', 'processing')");
  const s = await account({ devices: 2 });
  await due(s.id);
  await claimAccounts("w-read");
  await commit("w-read", [{ user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [event("journal-unlogged:2026-12-04", { rule_id: "journal-unlogged", category: "journal" })], cancel: [] }]);
  const marked = await student<{ signal_mark: number }>(s.id, "select public.signal_mark(array['journal-unlogged:2026-12-04'], 'read')");
  assert.equal(marked[0].signal_mark, 1);
  assert.equal((await claimDeliveries("w-read-send")).filter((d) => d.user_id === s.id).length, 0, "read on another device: not sent");
  // Seen as a banner first: the push isn't needed either.
  await due(s.id);
  await claimAccounts("w-banner");
  await commit("w-banner", [{ user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [event("habits-pending:2026-12-04", { rule_id: "habits-pending", category: "habits", group_key: "g-habits" })], cancel: [] }]);
  await student(s.id, "select public.signal_record_surfaced($1::jsonb)", [JSON.stringify([{ key: "habits-pending:2026-12-04", channel: "banner" }])]);
  assert.equal((await claimDeliveries("w-banner-send")).filter((d) => d.user_id === s.id).length, 0);
  const ev = await q<{ channel: string; surfaced_at: Date | null }>("select channel, surfaced_at from public.signal_events where user_id = $1 and key = 'habits-pending:2026-12-04'", [s.id]);
  assert.equal(ev[0].channel, "banner");
  assert.ok(ev[0].surfaced_at);
});

test("a service worker's acknowledgement needs the token from its own push", async () => {
  await q("update public.signal_deliveries set status = 'cancelled' where status in ('queued', 'retrying', 'processing')");
  const s = await account({ devices: 2 });
  await due(s.id);
  await claimAccounts("w-ack");
  await commit("w-ack", [{ user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [event("revision-due-today:ack", { rule_id: "revision-due-today", priority: "normal" })], cancel: [] }]);
  // One device's push goes out; the other's is still waiting in the queue.
  const [one] = (await claimDeliveries("w-ack-send", 1)).filter((d) => d.user_id === s.id);
  assert.ok(one, "the first device's push was claimed");
  assert.equal((await service<{ r: string }>("select public.signal_ack($1, 'opened') as r", [sha("not-the-token")]))[0].r, "unknown");
  assert.equal((await service<{ r: string }>("select public.signal_ack($1, 'opened') as r", ["nope"]))[0].r, "invalid");
  assert.equal((await service<{ r: string }>("select public.signal_ack($1, 'displayed') as r", [sha(one.ack_token)]))[0].r, "ok");
  assert.equal((await service<{ r: string }>("select public.signal_ack($1, 'opened') as r", [sha(one.ack_token)]))[0].r, "ok");
  const ev = await q<{ opened_at: Date | null; read_at: Date | null }>("select opened_at, read_at from public.signal_events where user_id = $1 and key = 'revision-due-today:ack'", [s.id]);
  assert.ok(ev[0].opened_at && ev[0].read_at, "opened on the phone counts as read everywhere");
  const other = await q<{ status: string }>(
    "select d.status from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.key = 'revision-due-today:ack' and d.id <> $1",
    [one.delivery_id],
  );
  assert.deepEqual(other, [{ status: "cancelled" }], "the other device's copy is stopped");
  // The browser can't call the worker's functions at all.
  await assert.rejects(student(s.id, "select public.signal_ack($1, 'opened')", [sha(one.ack_token)]), /permission denied/);
});

test("a notice can come back as a new round: a stopped lead frees its group, and reading any round reads them all", async () => {
  await q("update public.signal_deliveries set status = 'cancelled' where status in ('queued', 'retrying', 'processing')");
  const s = await account({ devices: 1 });
  const group_key = "rhythm:2026-12-04:late-morning:goal-deadline";
  await due(s.id);
  await claimAccounts("w-round");
  await commit("w-round", [{
    user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", cancel: [],
    events: [event("goal-deadline:g1:2026-12-04", { group_key, rule_id: "goal-deadline", category: "goals" }), event("mistakes-due:r", { group_key, push: false, rule_id: "mistakes-due" })],
  }]);
  // The goal is closed before the push goes: the planner stops it, and the member is free again.
  await due(s.id);
  await claimAccounts("w-round-2");
  await commit("w-round-2", [{ user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", events: [], cancel: ["goal-deadline:g1:2026-12-04"] }]);
  const states = await q<{ key: string; delivery_state: string; cancelled_at: Date | null }>("select key, delivery_state, cancelled_at from public.signal_events where user_id = $1 order by key", [s.id]);
  assert.deepEqual(states.map((e) => [e.key, e.delivery_state, Boolean(e.cancelled_at)]), [
    ["goal-deadline:g1:2026-12-04", "none", true],
    ["mistakes-due:r", "none", false],
  ]);
  // The member goes out on its own later, as round 2 of the same notice.
  await due(s.id);
  await claimAccounts("w-round-3");
  const again = await commit("w-round-3", [{ user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", cancel: [], events: [event("mistakes-due:r", { round: 2, rule_id: "mistakes-due", group_key: "rhythm:2026-12-04:afternoon:mistakes-due" })] }]);
  assert.deepEqual(again, { committed: 1, events: 1, deliveries: 1, skipped: 0 });
  // A banner shows round 3 in the app; reading it reads every round.
  await student(s.id, "select public.signal_record_surfaced($1::jsonb)", [JSON.stringify([{ key: "mistakes-due:r", round: 3, channel: "banner", title: "2 mistakes to review" }])]);
  await student(s.id, "select public.signal_mark(array['mistakes-due:r'], 'read')");
  const rounds = await q<{ round: number; read_at: Date | null }>("select round, read_at from public.signal_events where user_id = $1 and key = 'mistakes-due:r' order by round", [s.id]);
  assert.deepEqual(rounds.map((r) => [r.round, Boolean(r.read_at)]), [[1, true], [2, true], [3, true]]);
  assert.equal((await claimDeliveries("w-round-send")).filter((d) => d.user_id === s.id).length, 0, "read: its waiting push is stopped");
  // A fourth round doesn't exist.
  await student(s.id, "select public.signal_record_surfaced($1::jsonb)", [JSON.stringify([{ key: "mistakes-due:r", round: 4, channel: "banner" }])]);
  assert.equal((await q("select 1 from public.signal_events where user_id = $1 and key = 'mistakes-due:r'", [s.id])).length, 3);
});

test("a push isn't planned for what the app showed while the plan was being worked out", async () => {
  const s = await account({ devices: 1 });
  await due(s.id);
  await claimAccounts("w-race");
  // The banner appears between the worker reading the account and saving its plan.
  await student(s.id, "select public.signal_record_surfaced($1::jsonb)", [JSON.stringify([{ key: "journal-unlogged:race", channel: "banner", title: "Today isn't logged yet" }])]);
  const group_key = "rhythm:2026-12-04:evening:journal-unlogged";
  const r = await commit("w-race", [{
    user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", cancel: [],
    events: [event("journal-unlogged:race", { round: 1, group_key, rule_id: "journal-unlogged" }), event("habits-pending:race", { group_key, push: false, rule_id: "habits-pending" })],
  }]);
  assert.deepEqual(r, { committed: 1, events: 0, deliveries: 0, skipped: 0 }, "neither the push nor the rest of its group");
});

test("\"Later\" on a notification puts its whole group off for an hour; a confirmed test marks the devices it reached as working", async () => {
  await q("update public.signal_deliveries set status = 'cancelled' where status in ('queued', 'retrying', 'processing')");
  const s = await account({ devices: 2 });
  const group_key = "rhythm:2026-12-04:afternoon:roadmap-due-today";
  await due(s.id);
  await claimAccounts("w-later");
  await commit("w-later", [{
    user: s.id, next: new Date(Date.now() + 3600_000).toISOString(), result: "x", cancel: [],
    events: [event("roadmap-due-today:later", { group_key, rule_id: "roadmap-due-today", category: "roadmap" }), event("roadmap-overdue:later", { group_key, push: false, rule_id: "roadmap-overdue", category: "roadmap" })],
  }]);
  const [one] = (await claimDeliveries("w-later-send", 1)).filter((d) => d.user_id === s.id);
  assert.equal((await service<{ r: string }>("select public.signal_ack($1, 'later') as r", [sha(one.ack_token)]))[0].r, "ok");
  const rows = await q<{ snoozed_until: Date | null; read_at: Date | null }>("select snoozed_until, read_at from public.signal_events where user_id = $1", [s.id]);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.snoozed_until && r.snoozed_until.getTime() > Date.now() + 55 * 60_000 && !r.read_at), "both, an hour, and still unread");
  assert.equal((await claimDeliveries("w-later-2")).filter((d) => d.user_id === s.id).length, 0, "the other device's copy is stopped");

  const before = await q<{ verified_at: Date | null }>("select verified_at from public.chronicle_push_subscriptions where user_id = $1", [s.id]);
  assert.ok(before.every((d) => d.verified_at === null));
  const t = (await service<{ r: { key: string; deliveries: { delivery_id: string }[] } }>("select public.signal_test_begin($1, null, 'w-test-c') as r", [s.id]))[0].r;
  await finish("w-test-c", [{ id: t.deliveries[0].delivery_id, outcome: "accepted", status: 201 }, { id: t.deliveries[1].delivery_id, outcome: "failed", status: 403, class: "auth" }]);
  await student(s.id, "select public.signal_mark(array[$1], 'confirmed')", [t.key]);
  const after = await q<{ verified_at: Date | null }>("select verified_at from public.chronicle_push_subscriptions where user_id = $1", [s.id]);
  assert.equal(after.filter((d) => d.verified_at !== null).length, 1, "only the device the test reached");
});

test("students reach only their own events and devices, and only through the functions", async () => {
  const a = await account({ devices: 1 });
  const b = await account({ devices: 1 });
  for (const s of [a, b]) {
    await q("insert into public.signal_events (user_id, key, kind, source, category, priority, title, dedupe_key, surfaced_at) values ($1, 'goal-ready:x', 'reminder', 'rules', 'goals', 'normal', $2, 'goal-ready:x', now())", [s.id, `Private to ${s.id}`]);
  }
  const feed = (await student<{ f: { items: { title: string }[] } }>(a.id, "select public.signal_my_feed(50, null) as f"))[0].f;
  assert.ok(feed.items.every((i) => i.title !== `Private to ${b.id}`));
  assert.ok(feed.items.some((i) => i.title === `Private to ${a.id}`));
  const devices = (await student<{ d: { id: string; endpointHash: string }[] }>(a.id, "select public.signal_my_devices() as d"))[0].d;
  assert.deepEqual(devices.map((d) => d.id), a.devices);
  assert.ok(devices.every((d) => /^[a-f0-9]{64}$/.test(d.endpointHash) && !("endpoint" in d) && !("key_auth" in d)), "never a key or an address");
  assert.equal((await student<{ ok: boolean }>(a.id, "select public.signal_forget_device($1) as ok", [b.devices[0]]))[0].ok, false, "someone else's device can't be disconnected");
  assert.equal((await q("select 1 from public.chronicle_push_subscriptions where id = $1", [b.devices[0]])).length, 1);
  assert.equal((await student<{ ok: boolean }>(a.id, "select public.signal_forget_device($1) as ok", [a.devices[0]]))[0].ok, true);
  for (const table of ["signal_events", "signal_deliveries", "signal_accounts", "signal_campaigns", "signal_heartbeats"]) {
    await assert.rejects(student(a.id, `select * from public.${table}`), /permission denied/, table);
  }
  for (const fn of ["signal_claim_accounts('x', 1, 60, 'everyone')", "signal_claim_deliveries('x', 1, 60)", "signal_test_begin(auth.uid(), null, 'x')", "signal_admin_overview(auth.uid())", "signal_cleanup()"]) {
    await assert.rejects(student(a.id, `select public.${fn}`), /permission denied/, fn);
  }
  await assert.rejects(as("anon", null, "select public.signal_my_feed(10, null)"), /permission denied/);
});

test("what the app reports is checked like the server's own, and bounded", async () => {
  const s = await account();
  const n = await student<{ n: number }>(s.id, "select public.signal_record_surfaced($1::jsonb) as n", [
    JSON.stringify([
      { key: "habit-streak:h1:7", kind: "acknowledgement", title: "7 days of reading", href: "javascript:alert(1)", category: "habits", routine: false },
      { key: "bad key with spaces", title: "x" },
      { key: "timer:abc", source: "focus", kind: "timer", title: "Focus interval done", href: "//evil.example/x", category: "focus", routine: false },
    ]),
  ]);
  assert.equal(n[0].n, 2, "the malformed key is ignored");
  const rows = await q<{ key: string; href: string; kind: string; routine: boolean }>("select key, href, kind, routine from public.signal_events where user_id = $1 order by key", [s.id]);
  assert.deepEqual(rows.map((r) => r.href), ["/dashboard", "/dashboard"], "anything but a page of the app becomes Home");
  assert.deepEqual(rows.map((r) => r.kind).sort(), ["acknowledgement", "timer"]);
  // Sixty a day at most.
  const many = Array.from({ length: 20 }, (_, i) => ({ key: `revision-due-today:flood-${i}`, title: "x" }));
  for (let i = 0; i < 4; i++) await student(s.id, "select public.signal_record_surfaced($1::jsonb)", [JSON.stringify(many.map((m) => ({ ...m, key: `${m.key}-${i}` })))]);
  const count = await q<{ c: number }>("select count(*)::int as c from public.signal_events where user_id = $1", [s.id]);
  assert.equal(count[0].c, 60);
});

test("a test notification goes to this device or every device, four in ten minutes at most", async () => {
  const s = await account({ devices: 2 });
  const endpoints = await q<{ endpoint: string }>("select endpoint from public.chronicle_push_subscriptions where user_id = $1 order by created_at", [s.id]);
  const one = await service<{ r: { limited: boolean; deliveries: { endpoint: string; ack_token: string }[] } }>("select public.signal_test_begin($1, $2, 'w-test') as r", [s.id, sha(endpoints[0].endpoint)]);
  assert.equal(one[0].r.deliveries.length, 1);
  assert.equal(one[0].r.deliveries[0].endpoint, endpoints[0].endpoint);
  const all = await service<{ r: { deliveries: unknown[] } }>("select public.signal_test_begin($1, null, 'w-test') as r", [s.id]);
  assert.equal(all[0].r.deliveries.length, 2);
  await service("select public.signal_test_begin($1, null, 'w-test')", [s.id]);
  await service("select public.signal_test_begin($1, null, 'w-test')", [s.id]);
  const limited = await service<{ r: { limited: boolean } }>("select public.signal_test_begin($1, null, 'w-test') as r", [s.id]);
  assert.equal(limited[0].r.limited, true);
  const tests = await q<{ routine: boolean }>("select routine from public.signal_events where user_id = $1 and kind = 'test'", [s.id]);
  assert.ok(tests.length === 4 && tests.every((t) => t.routine === false), "tests never count in the day's budget");
  const feed = (await student<{ f: { items: unknown[] } }>(s.id, "select public.signal_my_feed(50, null) as f"))[0].f;
  assert.equal(feed.items.length, 0, "and stay out of the history");
});

async function staff(role: "admin" | "moderator" | "super_admin") {
  const s = await account();
  await q("insert into public.platform_admin_memberships (user_id, role) values ($1, $2)", [s.id, role]);
  return s.id;
}

test("the team's notifications reach their audience only, with device pushes only where they're allowed", async () => {
  await q("update auth.users set banned_until = '2999-01-01' where id::text like '5a000000%'");
  const admin = await staff("admin");
  await q("update auth.users set banned_until = null where id = $1", [admin]);
  const allowed = await account({ deliver: true, devices: 2 });
  const declined = await account({ deliver: false, devices: 1 });
  const noDevice = await account({ deliver: true });
  const suspended = await account({ deliver: true, devices: 1, banned: true });
  const mod = await staff("moderator");
  const save = async (fields: Record<string, unknown>) =>
    (await service<{ c: { id: string } }>("select public.signal_admin_save_campaign($1, null, $2::jsonb) as c", [admin, JSON.stringify(fields)]))[0].c;
  await assert.rejects(service("select public.signal_admin_save_campaign($1, null, $2::jsonb)", [mod, JSON.stringify({ title: "Hello", body: "World!" })]), /platform:forbidden/);
  await assert.rejects(service("select public.signal_admin_save_campaign($1, null, $2::jsonb)", [admin, JSON.stringify({ title: "Hi", body: "World!" })]), /platform:invalid/);
  const everyone = await save({ title: "New: Focus Mode", body: "Choose. Focus. Accomplish.", href: "https://evil.example", push: true });
  const ests = await service<{ e: { users: number; pushUsers: number; devices: number } }>("select public.signal_admin_estimate($1, '{\"kind\":\"everyone\"}', true) as e", [admin]);
  const target = [admin, mod, allowed.id, declined.id, noDevice.id];
  const live = await q<{ c: number }>("select count(*)::int as c from auth.users where banned_until is null or banned_until <= now()");
  assert.equal(ests[0].e.users, live[0].c);
  assert.equal(ests[0].e.pushUsers, 1);
  assert.equal(ests[0].e.devices, 2);
  await service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin, everyone.id]);
  const events = await q<{ user_id: string; href: string }>("select user_id, href from public.signal_events where campaign_id = $1", [everyone.id]);
  assert.deepEqual(events.map((e) => e.user_id).sort(), target.sort(), "everyone active, nobody suspended");
  assert.ok(!events.some((e) => e.user_id === suspended.id));
  assert.ok(events.every((e) => e.href === "/dashboard"), "a destination outside the app is never kept");
  const deliveries = await q<{ user_id: string }>("select d.user_id from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.campaign_id = $1", [everyone.id]);
  assert.deepEqual(deliveries.map((d) => d.user_id), [allowed.id, allowed.id], "pushed only to the account that allows it, on each of its devices");
  // A selected audience is exactly that.
  const one = await save({ title: "Your feedback", body: "We fixed the thing you reported.", audience: { kind: "selected", users: [declined.id] } });
  await service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin, one.id]);
  assert.deepEqual((await q<{ user_id: string }>("select user_id from public.signal_events where campaign_id = $1", [one.id])).map((e) => e.user_id), [declined.id]);
  // Sent once: publishing again is refused.
  await assert.rejects(service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin, one.id]), /platform:conflict/);
  // Cancelling withdraws what nobody has seen yet, and keeps what someone has.
  await q("update public.signal_events set surfaced_at = now() where campaign_id = $1 and user_id = $2", [everyone.id, allowed.id]);
  await service("select public.signal_admin_campaign_action($1, $2, 'cancel', null, null)", [admin, everyone.id]);
  assert.deepEqual((await q<{ user_id: string }>("select user_id from public.signal_events where campaign_id = $1", [everyone.id])).map((e) => e.user_id), [allowed.id]);
  const audit = await q<{ action: string }>("select action from public.platform_admin_audit_log where actor_id = $1 order by id", [admin]);
  assert.deepEqual(audit.map((a) => a.action), ["notification.created", "notification.published", "notification.created", "notification.published", "notification.cancelled"]);
});

test("a large broadcast needs its size typed back; six device broadcasts a day at most; a scheduled one goes once", async () => {
  const admin = await staff("admin");
  await q("insert into auth.users (id, email) select gen_random_uuid(), 'bulk-' || g || '@example.com' from generate_series(1, 120) g");
  const c = (await service<{ c: { id: string } }>("select public.signal_admin_save_campaign($1, null, $2::jsonb) as c", [admin, JSON.stringify({ title: "Maintenance", body: "Sunday 9 pm, for ten minutes." })]))[0].c;
  const size = (await q<{ c: number }>("select count(*)::int as c from public.signal_audience_users('{\"kind\":\"everyone\"}')"))[0].c;
  assert.ok(size > 100);
  await assert.rejects(service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin, c.id]), /platform:confirm_required/);
  await assert.rejects(service("select public.signal_admin_campaign_action($1, $2, 'publish', null, $3)", [admin, c.id, size - 1]), /platform:confirm_required/);
  // Scheduled, confirmed, then due: the worker publishes it once even when asked twice.
  await service("select public.signal_admin_campaign_action($1, $2, 'schedule', now() + interval '1 hour', $3)", [admin, c.id, size]);
  await q("update public.signal_campaigns set scheduled_for = now() - interval '1 second' where id = $1", [c.id]);
  const runs = [
    (await service<{ n: number }>("select public.signal_publish_due_campaigns() as n"))[0].n,
    (await service<{ n: number }>("select public.signal_publish_due_campaigns() as n"))[0].n,
  ];
  assert.deepEqual(runs, [1, 0]);
  const sent = await q<{ status: string; recipients: number }>("select status, recipients from public.signal_campaigns where id = $1", [c.id]);
  assert.equal(sent[0].status, "sent");
  assert.equal(sent[0].recipients, size);
  // The day's device broadcasts are limited.
  for (let i = 0; i < 6; i++) {
    await q("insert into public.signal_campaigns (title, body, push, status, published_at) values ('Earlier one', 'Already sent.', true, 'sent', now())");
  }
  const pushy = (await service<{ c: { id: string } }>("select public.signal_admin_save_campaign($1, null, $2::jsonb) as c", [admin, JSON.stringify({ title: "Another one", body: "One too many.", push: true, audience: { kind: "staff" } })]))[0].c;
  await assert.rejects(service("select public.signal_admin_campaign_action($1, $2, 'publish', null, null)", [admin, pushy.id]), /platform:rate_limited/);
});

test("a save wakes the account within ten minutes, and a change mid-plan is looked at again", async () => {
  const s = await account({ deliver: true, devices: 1 });
  await q("insert into public.signal_accounts (user_id, next_plan_at) values ($1, now() + interval '2 hours') on conflict (user_id) do update set next_plan_at = excluded.next_plan_at", [s.id]);
  await q("update public.chronicle_state set data = data || '{\"journal\": []}'::jsonb where user_id = $1", [s.id]);
  const woke = await q<{ next_plan_at: Date }>("select next_plan_at from public.signal_accounts where user_id = $1", [s.id]);
  assert.ok(woke[0].next_plan_at.getTime() <= Date.now() + 10 * 60_000 + 1000);
  // Claimed, then saved again while being planned: the plan's own "next" is pulled in.
  await due(s.id);
  await claimAccounts("w-dirty");
  await q("update public.chronicle_state set data = data || '{\"mocks\": []}'::jsonb where user_id = $1", [s.id]);
  await commit("w-dirty", [{ user: s.id, next: new Date(Date.now() + 3 * 3600_000).toISOString(), result: "x", events: [], cancel: [] }]);
  const next = await q<{ next_plan_at: Date }>("select next_plan_at from public.signal_accounts where user_id = $1", [s.id]);
  assert.ok(next[0].next_plan_at.getTime() <= Date.now() + 10 * 60_000 + 1000);
});

test("the earlier dispatcher's pass takes its slot once, however many schedulers ask", async () => {
  const name = `legacy-test-${n++}`;
  const first = await service<{ ok: boolean }>("select public.signal_try_slot($1, 14) as ok", [name]);
  const second = await service<{ ok: boolean }>("select public.signal_try_slot($1, 14) as ok", [name]);
  assert.deepEqual([first[0].ok, second[0].ok], [true, false]);
  await q("update public.signal_heartbeats set last_run_at = now() - interval '15 minutes' where source = $1", [name]);
  assert.equal((await service<{ ok: boolean }>("select public.signal_try_slot($1, 14) as ok", [name]))[0].ok, true);
});

test("deep links: the database and the app keep the same list of destinations", async () => {
  const cases = [
    "/dashboard",
    "/journal?new=1",
    "/wellbeing?sleep=reminder#sleep-card-title",
    "/performance-review?open=Weekly%3A2026-11-23",
    "/settings#notifications",
    "/roadmap/plan/abc",
    "/",
    "//evil.example/x",
    "https://evil.example",
    "/admin",
    "/journal\\evil",
    "/revision x",
    "javascript:alert(1)",
    "/dashboardx",
  ];
  for (const href of cases) {
    const sql = (await q<{ h: string }>("select public.signal_safe_href($1) as h", [href]))[0].h;
    assert.equal(sql, safeHref(href), href);
  }
});

test("the reminder reader carries open Roadmap work near today, never anything written", async () => {
  const s = await account();
  const today = new Date().toISOString().slice(0, 10);
  await q("insert into public.chronicle_state (user_id, data) values ($1, $2)", [
    s.id,
    JSON.stringify({
      plans: [
        {
          id: "p1",
          title: "My secret plan",
          notes: "private",
          items: [
            { id: "a1", kind: "activity", title: "Read Laxmikanth ch. 4", notes: "private", status: "notStarted", targetDate: today },
            { id: "a2", kind: "activity", title: "Far away", status: "notStarted", targetDate: "2031-01-01" },
            { id: "a3", kind: "activity", title: "Carried", status: "notStarted", targetDate: today, carriedTo: { planId: "p2", itemId: "x" } },
            { id: "a4", kind: "activity", title: "Done", status: "completed", targetDate: today, completedOn: today },
            { id: "m1", kind: "milestone", title: "Prelims mock", status: "inProgress", targetDate: today },
          ],
        },
      ],
    }),
  ]);
  const rows = await service<{ data: { plans: { id: string; title?: string; items: Record<string, unknown>[] }[] } }>("select data from public.chronicle_dispatch_snapshots(array[$1]::uuid[])", [s.id]);
  const plan = rows[0].data.plans[0];
  assert.equal(plan.title, undefined);
  assert.deepEqual(plan.items.map((i) => i.id).sort(), ["a1", "a4", "m1"]);
  assert.ok(plan.items.every((i) => !("title" in i) && !("notes" in i)), "no titles, no notes");
  assert.equal(plan.items.find((i) => i.id === "a1")?.targetDate, today);
});

test("clean-up removes only what is past its retention", async () => {
  const s = await account({ devices: 1 });
  await q("insert into public.signal_events (user_id, key, kind, source, category, priority, title, dedupe_key, created_at) values ($1, 'old', 'reminder', 'rules', 'goals', 'normal', 'Old', 'old', now() - interval '61 days'), ($1, 'new', 'reminder', 'rules', 'goals', 'normal', 'New', 'new', now())", [s.id]);
  await q("update public.chronicle_push_subscriptions set retired_at = now() - interval '31 days' where id = $1", [s.devices[0]]);
  const r = (await service<{ r: { events: number; devices: number } }>("select public.signal_cleanup() as r"))[0].r;
  assert.ok(r.events >= 1 && r.devices >= 1);
  assert.deepEqual((await q<{ key: string }>("select key from public.signal_events where user_id = $1", [s.id])).map((e) => e.key), ["new"]);
});

test("the Control Room's figures are aggregates, for roles that may read them", async () => {
  const admin = await staff("admin");
  const mod = await staff("moderator");
  const o = (await service<{ o: Record<string, Record<string, unknown>> }>("select public.signal_admin_overview($1) as o", [admin]))[0].o;
  for (const k of ["accounts", "devices", "events", "deliveries", "heartbeats", "campaigns"]) assert.ok(k in o, k);
  assert.equal(o.relay as unknown as string, "everyone");
  assert.ok(!JSON.stringify(o).includes("@example.com"), "no account in it");
  await assert.rejects(service("select public.signal_admin_overview($1)", [mod]), /platform:forbidden/);
});
