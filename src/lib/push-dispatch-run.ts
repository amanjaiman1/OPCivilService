/* ════════════════════════════════════════════════════════════════
   PUSH DISPATCH — the run
   One scheduled pass over every subscribed account: who may be sent to,
   what each is due (`decideForUser`, the browser's own rules), the sends,
   and what is recorded afterwards. The database and the push services are
   passed in, so the tests can run a pass against fakes; the route
   (app/api/push/dispatch) supplies the real ones.

   Accounts go in batches. Each batch reads only its own accounts'
   snapshots and logs, sends with a few accounts in flight, and records
   its deliveries before the next batch starts, so a pass cut short by the
   time limit never forgets what it already sent (which would send it
   again next time). When time runs short the rest wait for a later pass;
   each pass starts at a different batch, so no account is always last.
   ════════════════════════════════════════════════════════════════ */

import type { DeliveryLog } from "./notifications";
import {
  chunk,
  decideForUser,
  groupByUser,
  isGoneForever,
  mapWithConcurrency,
  payloadForPlatform,
  type PushPayload,
  type Snapshot,
  type SubscriptionRow,
} from "./push-dispatch";
import { isAllowedPushEndpoint } from "./push-endpoint";

export interface DispatchRow extends SubscriptionRow {
  user_id: string;
}

export interface BedtimeAction {
  tokenHash: string;
  subscriptionId: string;
  userId: string;
  night: string;
  timezone: string;
  expiresAt: Date;
}

export interface LogRow {
  user_id: string;
  log: DeliveryLog;
  updated_at: string;
}

export interface DispatchDeps {
  now: () => Date;
  /** Milliseconds since the pass began. */
  elapsed: () => number;
  /** Every subscription. Throws when they can't be read. */
  subscriptions: () => Promise<DispatchRow[]>;
  /** The accounts that may be sent to (not suspended or deleted); null when that can't be told. */
  eligible: (userIds: string[]) => Promise<string[] | null>;
  removeExpiredActions: (at: Date) => Promise<void>;
  /** One batch's trimmed snapshots and delivery logs; null when either can't be read. */
  batch: (userIds: string[]) => Promise<{ snapshots: Map<string, Snapshot>; logs: Map<string, Partial<DeliveryLog>> } | null>;
  /** Records a bedtime credential; false when one exists for that device and night, or it can't be stored. */
  issueAction: (action: BedtimeAction) => Promise<boolean>;
  revokeAction: (tokenHash: string) => Promise<void>;
  /** Sends one push. Rejects with `{ statusCode }` when the push service refuses it. */
  send: (row: DispatchRow, payload: PushPayload, options: { TTL: number; urgency: "high" | "normal" }) => Promise<void>;
  saveLogs: (rows: LogRow[]) => Promise<void>;
  removeEndpoints: (endpoints: string[]) => Promise<void>;
  /** A random 64-character hex capability, and its SHA-256. */
  token: () => string;
  sha256: (value: string) => string;
}

export interface DispatchOptions {
  usersPerBatch?: number;
  concurrency?: number;
  /** No new batch starts after this many milliseconds. */
  budgetMs?: number;
  /** Reasons listed in the response at most; the response lands in a public log. */
  maxListed?: number;
}

export type DispatchResult =
  | {
      ok: true;
      users: number;
      sent: number;
      pruned: number;
      /** Accounts left for a later pass because time ran short. */
      remaining: number;
      /** Rows never sent to: not a public push service (stored before endpoints were checked). */
      ignored: number;
      skippedCount: number;
      skipped: { user: string; reason: string }[];
    }
  | { ok: false; status: 503; error: string; users: number; sent: number; pruned: number; remaining: number };

/** Accounts in the response are only ever a short prefix of their id. */
const short = (id: string) => `${id.slice(0, 8)}…`;

export async function runDispatch(deps: DispatchDeps, options: DispatchOptions = {}): Promise<DispatchResult> {
  const { usersPerBatch = 100, concurrency = 8, budgetMs = 40_000, maxListed = 100 } = options;
  const rows = await deps.subscriptions();
  const usable = rows.filter((row) => typeof row.endpoint === "string" && isAllowedPushEndpoint(row.endpoint));
  const ignored = rows.length - usable.length;
  const byUser = groupByUser<DispatchRow>(usable);
  const empty = { ok: true as const, users: 0, sent: 0, pruned: 0, remaining: 0, ignored, skippedCount: 0, skipped: [] };
  if (!byUser.size) return empty;

  const allowed = await deps.eligible([...byUser.keys()]);
  if (!allowed) return { ok: false, status: 503, error: "Account eligibility unavailable.", users: 0, sent: 0, pruned: 0, remaining: byUser.size };
  const eligible = new Set(allowed);
  for (const userId of [...byUser.keys()]) if (!eligible.has(userId)) byUser.delete(userId);
  if (!byUser.size) return empty;

  const at = deps.now();
  // Only expired credentials are removed; active ones deduplicate dispatches.
  await deps.removeExpiredActions(at);

  let sent = 0;
  let pruned = 0;
  let processed = 0;
  let skippedCount = 0;
  const skipped: { user: string; reason: string }[] = [];
  const skip = (userId: string, reason: string) => {
    skippedCount++;
    if (skipped.length < maxListed) skipped.push({ user: short(userId), reason });
  };

  /** One account: decide, send to each device, and say what to record. */
  async function deliver(userId: string, devices: DispatchRow[], snapshot: Snapshot | undefined, log: Partial<DeliveryLog> | undefined) {
    const decision = decideForUser(snapshot, devices, log, at);
    if (!decision.send) {
      skip(userId, decision.reason);
      return { log: null as LogRow | null, dead: [] as string[] };
    }
    const priority = decision.notices[0]?.priority;
    let delivered = false;
    const dead: string[] = [];
    for (const device of devices) {
      const payload = payloadForPlatform({ ...decision.payload, account: userId }, device.platform, priority);
      let tokenHash: string | undefined;
      if (decision.bedtime) {
        const token = deps.token();
        tokenHash = deps.sha256(token);
        const issued = await deps.issueAction({
          tokenHash,
          subscriptionId: device.id,
          userId,
          night: decision.bedtime.night,
          timezone: decision.bedtime.timezone,
          expiresAt: new Date(at.getTime() + 7 * 3600_000),
        });
        // Already issued for this device and night, or the store is unavailable:
        // never send a payload that can't be deduplicated or recorded safely.
        if (!issued) continue;
        payload.bedtimeToken = token;
        payload.bedtimeEndpointHash = deps.sha256(device.endpoint);
        payload.actions = [{ action: "sleep-now", title: "Sleeping now" }, { action: "later", title: "Later" }];
      }
      try {
        // Held at the push service for an hour if the device is offline: a
        // revision reminder is still worth having an hour later.
        await deps.send(device, payload, { TTL: 3600, urgency: priority === "critical" ? "high" : "normal" });
        delivered = true;
        sent++;
      } catch (e) {
        if (tokenHash) await deps.revokeAction(tokenHash);
        const status = (e as { statusCode?: unknown } | null)?.statusCode;
        // 404 and 410 mean the endpoint is gone for good. Anything else is
        // transient, and the row stays: one bad afternoon must not quietly
        // unsubscribe everybody.
        if (isGoneForever(typeof status === "number" ? status : undefined)) dead.push(device.endpoint);
      }
    }
    // The log only advances when something arrived: recording a send that
    // failed everywhere would burn the day's cap on a notice nobody saw.
    if (!delivered) {
      skip(userId, "Every device failed.");
      return { log: null, dead };
    }
    return { log: { user_id: userId, log: decision.nextLog, updated_at: at.toISOString() }, dead };
  }

  const batches = chunk([...byUser.keys()], usersPerBatch);
  const first = batches.length > 1 ? Math.floor(at.getTime() / 900_000) % batches.length : 0;
  const ordered = [...batches.slice(first), ...batches.slice(0, first)];
  let remaining = byUser.size;
  for (const ids of ordered) {
    if (deps.elapsed() > budgetMs) break;
    const loaded = await deps.batch(ids);
    // An unavailable privacy projection pauses dispatch; what was sent is already recorded.
    if (!loaded) return { ok: false, status: 503, error: "Notification data unavailable.", users: processed, sent, pruned, remaining };
    const results = await mapWithConcurrency(ids, concurrency, (userId) =>
      deliver(userId, byUser.get(userId) ?? [], loaded.snapshots.get(userId), loaded.logs.get(userId)),
    );
    const logs = results.flatMap((r) => (r.log ? [r.log] : []));
    const dead = results.flatMap((r) => r.dead);
    await Promise.all([logs.length ? deps.saveLogs(logs) : undefined, dead.length ? deps.removeEndpoints(dead) : undefined]);
    pruned += dead.length;
    processed += ids.length;
    remaining -= ids.length;
  }
  return { ok: true, users: processed, sent, pruned, remaining, ignored, skippedCount, skipped };
}
