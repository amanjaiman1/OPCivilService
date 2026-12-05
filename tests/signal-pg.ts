import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

/* A throwaway Postgres with every real migration applied, as Supabase's roles
   (anon, authenticated, service_role) see it, and the steps SIGNAL's worker
   takes, for the database tests. */

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
export const sha = (v: string) => createHash("sha256").update(v).digest("hex");

let db: PGlite;
let n = 0;

export async function start(): Promise<void> {
  const shim = /const SUPABASE_SHIM = `([\s\S]*?)`;/.exec(read("scripts/test-db.mjs"))?.[1] ?? "";
  if (!shim.includes("create role anon")) throw new Error("The Supabase shim wasn't found in scripts/test-db.mjs.");
  db = new PGlite();
  await db.exec(shim);
  await db.exec(read("supabase/tests/storage_shim.sql"));
  await db.exec(read("supabase/tests/realtime_shim.sql"));
  await db.exec(read("supabase/schema.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(read(join("supabase/migrations", f)));
  }
  await rollout("everyone");
}

export const stop = async () => db?.close();

/** A fresh id, so each test works on its own accounts. */
export const uid = () => `5b000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
export const next = () => ++n;
export const inAnHour = () => new Date(Date.now() + 3600_000).toISOString();

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}

export async function as<T = Record<string, unknown>>(role: "authenticated" | "service_role" | "anon", user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(user ? { sub: user, role } : { role })]);
    await tx.query(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
export const service = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => as<T>("service_role", null, sql, params);
export const student = <T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) => as<T>("authenticated", user, sql, params);

/** Who SIGNAL serves (Admin → Platform settings → Notifications (SIGNAL)). */
export async function rollout(mode: "off" | "staff" | "everyone") {
  await q("insert into public.platform_settings (key, value) values ('signal_relay', $1::jsonb) on conflict (key) do update set value = excluded.value", [JSON.stringify(mode)]);
}

export interface Account {
  id: string;
  devices: string[];
}

/** An account; with a device, it has device notifications on unless `deliver` says otherwise. */
export async function account(opts: { banned?: boolean; deliver?: boolean; devices?: number; staff?: boolean; notify?: Record<string, unknown> } = {}): Promise<Account> {
  const id = uid();
  await q("insert into auth.users (id, email, banned_until) values ($1, $2, $3)", [id, `${id}@example.com`, opts.banned ? "2999-01-01" : null]);
  const deliver = opts.deliver ?? ((opts.devices ?? 0) > 0 ? true : undefined);
  if (deliver !== undefined || opts.notify) {
    await q("insert into public.chronicle_state (user_id, data) values ($1, $2)", [id, JSON.stringify({ notify: { enabled: true, deliver: deliver ?? false, ...opts.notify } })]);
  }
  if (opts.staff) await q("insert into public.platform_admin_memberships (user_id, role) values ($1, 'admin')", [id]);
  const devices: string[] = [];
  for (let i = 0; i < (opts.devices ?? 0); i++) {
    const rows = await q<{ id: string }>(
      "insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth, platform) values ($1, $2, 'k', 'a', 'android') returning id",
      [id, `https://fcm.googleapis.com/fcm/send/${id}-${i}`],
    );
    devices.push(rows[0].id);
  }
  return { id, devices };
}

/** The student's own settings change, as a save from the app writes it (the database's triggers run). */
export async function save(user: string, notify: Record<string, unknown>) {
  await q("update public.chronicle_state set data = jsonb_set(data, '{notify}', coalesce(data -> 'notify', '{}'::jsonb) || $2::jsonb) where user_id = $1", [user, JSON.stringify(notify)]);
}

/** A reminder as the planner writes it; `push` gives it a delivery per device. */
export function event(key: string, extra: Record<string, unknown> = {}) {
  return {
    key,
    dedupe_key: key.split(":")[0],
    group_key: `rhythm:${key}`,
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
    expires_at: inAnHour(),
    push: true,
    payload: { badge: 2 },
    ...extra,
  };
}

/** Nothing else waiting or due: each test sees only its own work. */
export async function fresh() {
  await q("update public.signal_deliveries set status = 'cancelled', lease_owner = null, lease_until = null where status in ('queued', 'retrying', 'processing')");
  await q("update public.signal_accounts set next_plan_at = now() + interval '1 day', lease_owner = null, lease_until = null");
}

export async function due(user: string) {
  await q(
    "insert into public.signal_accounts (user_id, next_plan_at) values ($1, now() - interval '1 minute') on conflict (user_id) do update set next_plan_at = now() - interval '1 minute', lease_owner = null, lease_until = null",
    [user],
  );
}

export async function claimAccounts(owner: string, limit = 50, audience: "staff" | "everyone" = "everyone"): Promise<string[]> {
  const rows = await service<{ signal_claim_accounts: string }>("select public.signal_claim_accounts($1, $2, 120, $3)", [owner, limit, audience]);
  return rows.map((r) => r.signal_claim_accounts);
}

export interface CommitResult {
  committed: number;
  events: number;
  deliveries: number;
  skipped: number;
}

export async function commit(owner: string, plans: unknown[]): Promise<CommitResult> {
  return (await service<{ r: CommitResult }>("select public.signal_plan_commit($1, $2::jsonb) as r", [owner, JSON.stringify(plans)]))[0].r;
}

/** Plans these events for one account, as one worker would: due, claimed, committed. */
export async function planFor(user: string, events: unknown[], audience: "staff" | "everyone" = "everyone"): Promise<CommitResult> {
  const owner = `w-plan-${next()}`;
  await due(user);
  const claimed = await claimAccounts(owner, 50, audience);
  if (!claimed.includes(user)) throw new Error(`${user} wasn't claimed (got ${claimed.length}).`);
  return commit(owner, [{ user, next: inAnHour(), result: "x", events, cancel: [] }]);
}

export interface Claimed {
  delivery_id: string;
  event_id: string;
  user_id: string;
  subscription_id: string;
  ack_token: string;
  attempts: number;
  event: { key: string; kind: string; tag: string };
}

export async function claimDeliveries(owner: string, limit = 100): Promise<Claimed[]> {
  return service<Claimed>("select * from public.signal_claim_deliveries($1, $2, 120)", [owner, limit]);
}

/** What the worker reports; returns how many the database took. */
export async function finish(owner: string, results: unknown[]): Promise<number> {
  return (await service<{ n: number }>("select public.signal_finish_deliveries($1, $2::jsonb) as n", [owner, JSON.stringify(results)]))[0].n;
}

export async function recheck(owner: string, ids: string[]): Promise<{ delivery_id: string; reason: string }[]> {
  return service<{ delivery_id: string; reason: string }>("select * from public.signal_recheck_deliveries($1, $2::uuid[])", [owner, ids]);
}

export async function ack(token: string, kind: "displayed" | "opened" | "dismissed" | "later"): Promise<string> {
  return (await service<{ r: string }>("select public.signal_ack($1, $2) as r", [sha(token), kind]))[0].r;
}

export interface DeliveryRow {
  id: string;
  key: string;
  status: string;
  failure_class: string | null;
  lease_owner: string | null;
}

/** An account's deliveries, by event key then id. */
export async function deliveriesOf(user: string): Promise<DeliveryRow[]> {
  return q<DeliveryRow>(
    "select d.id, e.key, d.status, d.failure_class, d.lease_owner from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where d.user_id = $1 order by e.key, d.id",
    [user],
  );
}

export async function deliveryById(id: string): Promise<DeliveryRow & { attempts: number; last_status: number | null }> {
  return (
    await q<DeliveryRow & { attempts: number; last_status: number | null }>(
      "select d.id, e.key, d.status, d.failure_class, d.lease_owner, d.attempts, d.last_status from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where d.id = $1",
      [id],
    )
  )[0];
}

export const mine = <T extends { user_id: string }>(rows: T[], user: string) => rows.filter((r) => r.user_id === user);
