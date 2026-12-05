/* ════════════════════════════════════════════════════════════════
   SIGNAL RELAY — the real database and the real push services
   The worker tick (relay.ts) is pure; this gives it Supabase (service
   role) and web-push. Server only: the dispatch route and the test route
   use it, never a browser.

   Every call goes through the migration's functions (signal_*), which
   claim with leases and check them again on every write, so any number of
   schedulers can run this at once without sending anything twice.
   ════════════════════════════════════════════════════════════════ */

import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";
import type { Snapshot } from "../push-dispatch";
import { modeFromRpc, type ModeRead } from "./dispatch";
import type { ContextEvent, PlanContext, PlanDevice } from "./planner";
import type { ClaimedDelivery, DeliveryResult, SignalPushPayload, SignalTickDeps } from "./relay";

export type { RelayMode } from "./dispatch";

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Who the worker serves. 'missing' only when the function itself doesn't
 * exist (the SIGNAL migration isn't applied: the earlier dispatcher does
 * everything); any other failure is an error, and then nothing is sent.
 */
export async function readRelayMode(admin: SupabaseClient): Promise<ModeRead> {
  try {
    const { data, error } = await admin.rpc("signal_relay_mode");
    return modeFromRpc(data, error);
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

/** One caller in `minutes` gets the slot; the rest are told no. Null when it couldn't be asked. */
export async function trySlot(admin: SupabaseClient, name: string, minutes: number): Promise<boolean | null> {
  const { data, error } = await admin.rpc("signal_try_slot", { p_name: name, p_minutes: minutes });
  return error ? null : data === true;
}

/** A scheduler's run, for the Control Room's heartbeat. Counts only. */
export async function recordRun(admin: SupabaseClient, source: string, result: Record<string, unknown>): Promise<void> {
  const { error } = await admin.rpc("signal_record_run", { p_source: source, p_result: result });
  if (error) console.error(`[signal] run not recorded: ${error.message}`);
}

/** This worker's name on its leases: where it was called from, and a random part. */
export const workerName = (source: string) => `${source}:${randomBytes(6).toString("hex")}`;

interface ContextRow {
  user_id: string;
  devices: PlanDevice[] | null;
  events: ContextEvent[] | null;
  legacy: PlanContext["legacyLog"];
  focus_until: string | null;
  present: boolean | null;
}

export async function sendPush(d: Pick<ClaimedDelivery, "endpoint" | "key_p256dh" | "key_auth">, payload: SignalPushPayload, options: { TTL: number; urgency: "high" | "normal"; topic?: string }) {
  await webpush.sendNotification(
    { endpoint: d.endpoint, keys: { p256dh: d.key_p256dh, auth: d.key_auth } },
    JSON.stringify(payload),
    { ...options, timeout: 10_000 },
  );
}

export async function finishDeliveries(admin: SupabaseClient, owner: string, results: DeliveryResult[]): Promise<void> {
  if (results.length === 0) return;
  const { error } = await admin.rpc("signal_finish_deliveries", { p_owner: owner, p_results: results });
  // Unrecorded, the leases run out and the next tick sends again: at least once, never lost.
  if (error) console.error(`[signal] outcomes not recorded: ${error.message}`);
}

export function signalDeps(admin: SupabaseClient, opts: { started: number; owner: string; audience: "staff" | "everyone" }): SignalTickDeps {
  const { started, owner, audience } = opts;
  return {
    now: () => new Date(),
    elapsed: () => Date.now() - started,
    owner,
    async publishDueCampaigns() {
      const { data, error } = await admin.rpc("signal_publish_due_campaigns");
      return error || typeof data !== "number" ? 0 : data;
    },
    async claimAccounts(limit, leaseSeconds) {
      const { data, error } = await admin.rpc("signal_claim_accounts", { p_owner: owner, p_limit: limit, p_lease_seconds: leaseSeconds, p_audience: audience });
      if (error || !Array.isArray(data)) return null;
      return (data as unknown[]).map((v) => (typeof v === "string" ? v : String((v as { signal_claim_accounts?: string }).signal_claim_accounts ?? ""))).filter(Boolean);
    },
    async loadAccounts(userIds) {
      /**
       * The snapshots come trimmed, from the same privacy projection the
       * earlier dispatcher reads: no journal prose, no diary, no titles of
       * Roadmap work. Suspended accounts are given no devices, so nothing is
       * planned for them.
       */
      const [trimmed, context, eligible] = await Promise.all([
        admin.rpc("chronicle_dispatch_snapshots", { p_user_ids: userIds }),
        admin.rpc("signal_plan_context", { p_users: userIds }),
        admin.rpc("platform_push_eligible_users", { p_users: userIds }),
      ]);
      if (trimmed.error || context.error || eligible.error || !Array.isArray(eligible.data)) return null;
      const allowed = new Set(eligible.data as string[]);
      const snapshots = new Map<string, Snapshot>();
      for (const row of (trimmed.data ?? []) as { user_id: string; data: unknown }[]) snapshots.set(row.user_id, (row.data ?? {}) as Snapshot);
      const devices = new Map<string, PlanDevice[]>();
      const contexts = new Map<string, PlanContext>();
      for (const row of (context.data ?? []) as ContextRow[]) {
        devices.set(row.user_id, allowed.has(row.user_id) ? (row.devices ?? []) : []);
        contexts.set(row.user_id, {
          events: row.events ?? [],
          legacyLog: row.legacy ?? null,
          focusUntil: row.focus_until,
          present: row.present === true,
        });
      }
      return { snapshots, devices, context: contexts };
    },
    async commitPlans(plans) {
      const { data, error } = await admin.rpc("signal_plan_commit", { p_owner: owner, p_plans: plans });
      if (error || !data || typeof data !== "object") {
        if (error) console.error(`[signal] plans not saved: ${error.message}`);
        return null;
      }
      const r = data as { committed?: number; events?: number; deliveries?: number };
      return { committed: r.committed ?? 0, events: r.events ?? 0, deliveries: r.deliveries ?? 0 };
    },
    async releaseAccounts(userIds, nextAt) {
      await admin.rpc("signal_release_accounts", { p_owner: owner, p_users: userIds, p_next: nextAt.toISOString() });
    },
    async claimDeliveries(limit, leaseSeconds) {
      const { data, error } = await admin.rpc("signal_claim_deliveries", { p_owner: owner, p_limit: limit, p_lease_seconds: leaseSeconds });
      if (error || !Array.isArray(data)) {
        if (error) console.error(`[signal] deliveries not claimed: ${error.message}`);
        return null;
      }
      return data as ClaimedDelivery[];
    },
    async recheckDeliveries(ids) {
      const { data, error } = await admin.rpc("signal_recheck_deliveries", { p_owner: owner, p_ids: ids });
      if (error || !Array.isArray(data)) {
        if (error) console.error(`[signal] deliveries not checked again: ${error.message}`);
        return null;
      }
      return new Map((data as { delivery_id: string; reason: string }[]).map((x) => [x.delivery_id, x.reason]));
    },
    finishDeliveries: (results) => finishDeliveries(admin, owner, results),
    send: (d, payload, options) => sendPush(d, payload, options),
    async issueAction(a) {
      const issued = await admin
        .from("chronicle_sleep_push_actions")
        .upsert(
          {
            token_hash: a.tokenHash,
            subscription_id: a.subscriptionId,
            user_id: a.userId,
            night: a.night,
            timezone: a.timezone,
            expires_at: a.expiresAt.toISOString(),
          },
          { onConflict: "subscription_id,night", ignoreDuplicates: true },
        )
        .select("token_hash");
      return !issued.error && Boolean(issued.data?.length);
    },
    async revokeAction(tokenHash) {
      await admin.from("chronicle_sleep_push_actions").delete().eq("token_hash", tokenHash);
    },
    token: () => randomBytes(32).toString("hex"),
    sha256,
    async cleanup() {
      // Bounded, and at most once an hour however many schedulers call.
      if (await trySlot(admin, "cleanup", 60)) await admin.rpc("signal_cleanup");
    },
  };
}
