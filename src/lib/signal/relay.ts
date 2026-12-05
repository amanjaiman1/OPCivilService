/* ════════════════════════════════════════════════════════════════
   SIGNAL RELAY — one tick of the background worker
   Called by every scheduler (Supabase Cron, GitHub Actions, Vercel
   Cron, or a person pressing "Run now"), always through the same
   database functions, so a second scheduler firing at the same moment
   finds nothing left to claim rather than sending twice:

     1. publish any team notification whose scheduled time has come;
     2. plan: claim the accounts that are due (an indexed time, never a
        scan of every account), work out each one (planner.ts), and
        commit the events and per-device deliveries atomically;
     3. deliver: claim the deliveries that are due (the claim checks each
        one may still be sent: the account, the rollout, its settings, the
        device's owner, the event's state), send them a few at a time,
        asking again at most once a second while a batch goes out, and
        record each device's own outcome.

   Claims are leases. A worker that dies mid-tick leaves leases that
   expire, and the next tick takes the work over. Sending is
   at-least-once: a push service can accept a message and then lose the
   answer, so a retry may repeat one. Every push carries the event's
   stable tag and a push-service topic, so a repeat replaces the first
   on screen instead of stacking beside it. Exactly-once delivery is not
   something Web Push can promise, and nothing here claims it.

   The database and the network are passed in (the route supplies the
   real ones), so the whole tick runs against fakes in the tests.
   ════════════════════════════════════════════════════════════════ */

import { mapWithConcurrency, payloadForPlatform, type PushPayload, type Snapshot } from "../push-dispatch";
import { isAllowedPushEndpoint } from "../push-endpoint";
import type { AccountPlan, PlanContext, PlanDevice } from "./planner";
import { planAccount } from "./planner";

export type FailureClass = "gone" | "rate_limited" | "server" | "network" | "auth" | "payload" | "unknown";

export interface ClaimedDelivery {
  delivery_id: string;
  event_id: string;
  user_id: string;
  subscription_id: string;
  endpoint: string;
  key_p256dh: string;
  key_auth: string;
  platform: string | null;
  attempts: number;
  expires_at: string;
  /** A one-off capability for this attempt's acknowledgements; only its hash is stored. */
  ack_token: string;
  event: {
    key: string;
    kind: string;
    category: string;
    priority: string;
    title: string;
    body: string;
    href: string;
    tag: string;
    ruleId: string | null;
    payload?: { badge?: number; bedtime?: { night: string; timezone: string } } | null;
  };
}

export interface DeliveryResult {
  id: string;
  outcome: "accepted" | "retry" | "failed" | "gone" | "expired" | "cancelled";
  status?: number | null;
  class?: FailureClass | "expired" | "cancelled" | "duplicate" | null;
  retryAt?: string | null;
  error?: string | null;
  /** The push service was asked (counted as sent, whatever it answered). */
  attempted?: boolean;
}

/** What the service worker reads: the push, and SIGNAL's identity for it. */
export interface SignalPushPayload extends PushPayload {
  signal: { key: string; delivery: string; ack: string; kind: string };
}

export interface LoadedAccounts {
  snapshots: Map<string, Snapshot>;
  devices: Map<string, PlanDevice[]>;
  context: Map<string, PlanContext>;
}

export interface CommitResult {
  committed: number;
  events: number;
  deliveries: number;
}

export interface BedtimeIssue {
  tokenHash: string;
  subscriptionId: string;
  userId: string;
  night: string;
  timezone: string;
  expiresAt: Date;
}

export interface SignalTickDeps {
  now: () => Date;
  /** Milliseconds since the tick began. */
  elapsed: () => number;
  /** This worker's name on its leases. */
  owner: string;
  random?: () => number;
  publishDueCampaigns: () => Promise<number>;
  claimAccounts: (limit: number, leaseSeconds: number) => Promise<string[] | null>;
  loadAccounts: (userIds: string[]) => Promise<LoadedAccounts | null>;
  commitPlans: (plans: AccountPlan[]) => Promise<CommitResult | null>;
  /** Gives claimed accounts back unplanned (their data couldn't be read), to try again at `nextAt`. */
  releaseAccounts: (userIds: string[], nextAt: Date) => Promise<void>;
  claimDeliveries: (limit: number, leaseSeconds: number) => Promise<ClaimedDelivery[] | null>;
  /**
   * Asks again about claimed deliveries not sent yet; the database stops
   * those that may no longer be sent and names them, with why. Null when
   * it couldn't be asked.
   */
  recheckDeliveries?: (ids: string[]) => Promise<Map<string, string> | null>;
  finishDeliveries: (results: DeliveryResult[]) => Promise<void>;
  send: (d: ClaimedDelivery, payload: SignalPushPayload, options: { TTL: number; urgency: "high" | "normal"; topic: string }) => Promise<void>;
  /** Bedtime's "Sleeping now" credential for one device and night; false when it exists already. */
  issueAction: (action: BedtimeIssue) => Promise<boolean>;
  revokeAction: (tokenHash: string) => Promise<void>;
  token: () => string;
  sha256: (value: string) => string;
  cleanup?: () => Promise<void>;
}

export interface TickOptions {
  accountsPerClaim?: number;
  deliveriesPerClaim?: number;
  concurrency?: number;
  leaseSeconds?: number;
  /** No new planning starts after this. */
  planBudgetMs?: number;
  /** Nothing new starts after this. */
  budgetMs?: number;
  /** While a batch is being sent, what isn't sent yet is checked again this often. */
  recheckMs?: number;
}

export interface TickResult {
  ok: boolean;
  campaigns: number;
  planned: number;
  events: number;
  queued: number;
  sent: number;
  accepted: number;
  retrying: number;
  failed: number;
  gone: number;
  expired: number;
  cancelled: number;
  /** Planning or delivery stopped for time with work still due. */
  more: boolean;
  error?: string;
}

/* ── failures ──────────────────────────────────────────────────── */

export const MAX_ATTEMPTS = 6;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 30 * 60_000;
const MAX_RETRY_AFTER_MS = 2 * 3600_000;

function header(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== "object") return null;
  for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
    if (k.toLowerCase() === name) return typeof v === "string" ? v : Array.isArray(v) ? String(v[0]) : null;
  }
  return null;
}

/** "120" or an HTTP date, as milliseconds from `now`. */
export function retryAfterMs(value: string | null, now: number): number | null {
  if (!value) return null;
  const v = value.trim();
  if (/^\d+$/.test(v)) return Number(v) * 1000;
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, t - now) : null;
}

/**
 * What a failed send means.
 *   404, 410   the subscription is gone for good: retire it
 *   429        the push service asks us to slow down: wait as long as it says
 *   5xx        the push service is having trouble: retry later
 *   no status  the network (a timeout, a reset, DNS): retry later
 *   401, 403   our VAPID signature was refused: an operational problem to
 *              fix, never a reason to delete anyone's subscription
 *   400, 413   the message itself was refused: don't send it again
 */
export function classifyPushError(e: unknown, now = Date.now()): { cls: FailureClass; status: number | null; retryAfter: number | null; message: string } {
  const err = (e ?? {}) as { statusCode?: unknown; headers?: unknown; message?: unknown; code?: unknown };
  const status = typeof err.statusCode === "number" ? err.statusCode : null;
  const message = String(err.message ?? err.code ?? "Send failed").slice(0, 200);
  if (status === 404 || status === 410) return { cls: "gone", status, retryAfter: null, message };
  if (status === 429) return { cls: "rate_limited", status, retryAfter: retryAfterMs(header(err.headers, "retry-after"), now), message };
  if (status !== null && status >= 500) return { cls: "server", status, retryAfter: retryAfterMs(header(err.headers, "retry-after"), now), message };
  if (status === 401 || status === 403) return { cls: "auth", status, retryAfter: null, message };
  if (status === 400 || status === 413) return { cls: "payload", status, retryAfter: null, message };
  if (status === null) return { cls: "network", status, retryAfter: null, message };
  return { cls: "unknown", status, retryAfter: null, message };
}

/** 30 s, 1, 2, 4, 8 and 16 minutes (capped at 30), each somewhere in its upper half so retries spread out. */
export function retryDelayMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(BASE_DELAY_MS * 2 ** Math.max(0, attempt - 1), MAX_DELAY_MS);
  return Math.round(base * (0.5 + random() * 0.5));
}

export function outcomeForError(d: Pick<ClaimedDelivery, "delivery_id" | "attempts" | "expires_at">, e: unknown, now: number, random: () => number = Math.random): DeliveryResult {
  const { cls, status, retryAfter, message } = classifyPushError(e, now);
  const base = { id: d.delivery_id, status, class: cls, error: message };
  if (cls === "gone") return { ...base, outcome: "gone" };
  if (cls === "auth" || cls === "payload" || cls === "unknown") return { ...base, outcome: "failed" };
  if (d.attempts >= MAX_ATTEMPTS) return { ...base, outcome: "failed" };
  const wait = retryAfter !== null ? Math.min(Math.max(retryAfter, 1000), MAX_RETRY_AFTER_MS) : retryDelayMs(d.attempts, random);
  const at = now + wait;
  const expires = Date.parse(d.expires_at);
  if (Number.isFinite(expires) && at >= expires) return { ...base, outcome: "expired", class: "expired" };
  return { ...base, outcome: "retry", retryAt: new Date(at).toISOString() };
}

/* ── the tick ──────────────────────────────────────────────────── */

const URGENT = new Set(["critical"]);
const URGENT_KINDS = new Set(["test", "timer"]);

/** The push itself, for one device. */
export function pushPayloadFor(d: ClaimedDelivery): SignalPushPayload {
  const e = d.event;
  const base: PushPayload = {
    title: e.title,
    body: e.body,
    href: e.href,
    tag: e.tag,
    badgeCount: typeof e.payload?.badge === "number" ? e.payload.badge : undefined,
    account: d.user_id,
  };
  const tailored = payloadForPlatform(base, d.platform, e.priority);
  return { ...tailored, signal: { key: e.key, delivery: d.delivery_id, ack: d.ack_token, kind: e.kind } };
}

export async function runSignalTick(deps: SignalTickDeps, options: TickOptions = {}): Promise<TickResult> {
  const {
    accountsPerClaim = 50,
    deliveriesPerClaim = 100,
    // 32 pushes in flight: measured at about 170 a second against about 100 at 16 (docs/signal/BENCHMARK.md).
    concurrency = 32,
    leaseSeconds = 120,
    planBudgetMs = 20_000,
    budgetMs = 40_000,
    recheckMs = 1000,
  } = options;
  const random = deps.random ?? Math.random;
  const r: TickResult = { ok: true, campaigns: 0, planned: 0, events: 0, queued: 0, sent: 0, accepted: 0, retrying: 0, failed: 0, gone: 0, expired: 0, cancelled: 0, more: false };

  r.campaigns = await deps.publishDueCampaigns().catch(() => 0);

  /* plan */
  while (deps.elapsed() < planBudgetMs) {
    const ids = await deps.claimAccounts(accountsPerClaim, leaseSeconds);
    if (ids === null) {
      r.ok = false;
      r.error = "Accounts couldn't be claimed.";
      break;
    }
    if (ids.length === 0) break;
    const loaded = await deps.loadAccounts(ids);
    const at = deps.now();
    if (!loaded) {
      // Their data couldn't be read: give them back for a few minutes, plan the rest later.
      await deps.releaseAccounts(ids, new Date(at.getTime() + 5 * 60_000));
      r.ok = false;
      r.error = "Notification data unavailable.";
      break;
    }
    const plans: AccountPlan[] = ids.map((id) => {
      try {
        return planAccount(id, loaded.snapshots.get(id), loaded.devices.get(id) ?? [], loaded.context.get(id) ?? { events: [] }, at);
      } catch {
        // One account's unexpected data must not stop everyone else's reminders.
        return { user: id, next: new Date(at.getTime() + 30 * 60_000).toISOString(), result: "Couldn't be planned.", events: [], cancel: [] };
      }
    });
    const committed = await deps.commitPlans(plans);
    if (!committed) {
      r.ok = false;
      r.error = "Plans couldn't be saved.";
      break;
    }
    r.planned += committed.committed;
    r.events += committed.events;
    r.queued += committed.deliveries;
    if (ids.length < accountsPerClaim) break;
    if (deps.elapsed() >= planBudgetMs) r.more = true;
  }

  /* deliver */
  while (deps.elapsed() < budgetMs) {
    const batch = await deps.claimDeliveries(deliveriesPerClaim, leaseSeconds);
    if (batch === null) {
      r.ok = false;
      r.error = r.error ?? "Deliveries couldn't be claimed.";
      break;
    }
    if (batch.length === 0) break;
    const { results, stopped, unchecked } = await sendBatch(deps, batch, concurrency, recheckMs, random);
    // Those stopped on the second look are already recorded; those that couldn't be checked go back when their lease runs out.
    await deps.finishDeliveries(results);
    for (const x of results) {
      if (x.outcome === "accepted") r.accepted++;
      else if (x.outcome === "retry") r.retrying++;
      else if (x.outcome === "gone") r.gone++;
      else if (x.outcome === "expired") r.expired++;
      else if (x.outcome === "cancelled") r.cancelled++;
      else r.failed++;
      if (x.attempted) r.sent++;
    }
    r.cancelled += stopped;
    if (unchecked > 0) {
      r.ok = false;
      r.error = r.error ?? "Deliveries couldn't be checked again before sending.";
      break;
    }
    // Until a claim comes back empty: a claim that stopped many on the way may return fewer than asked with more still due.
    if (deps.elapsed() >= budgetMs) r.more = batch.length >= deliveriesPerClaim;
  }

  if (deps.cleanup) await deps.cleanup().catch(() => undefined);
  return r;
}

/**
 * Sends one claimed batch, `concurrency` at a time. While it is being sent,
 * what isn't sent yet is checked again (one call for all of it) at most
 * every `recheckMs`: a student who turns notifications off, or reads the
 * reminder on another device, a moment after the claim stops whatever
 * hasn't reached the push service yet. What a push service has accepted
 * can't be called back: Web Push has no way to. If the check can't be
 * made, nothing more of the batch is sent; its leases run out and the next
 * claim checks it again.
 */
export async function sendBatch(
  deps: Pick<SignalTickDeps, "elapsed" | "recheckDeliveries" | "now" | "send" | "issueAction" | "revokeAction" | "token" | "sha256">,
  batch: readonly ClaimedDelivery[],
  concurrency: number,
  recheckMs: number,
  random: () => number,
): Promise<{ results: DeliveryResult[]; stopped: number; unchecked: number }> {
  const recheck = deps.recheckDeliveries;
  const started = new Set<string>();
  const stopped = new Map<string, string>();
  let checkedAt = deps.elapsed();
  let checking: Promise<boolean> | null = null;
  let blind = false;

  const check = (): Promise<boolean> => {
    if (!checking) {
      const waiting = batch.filter((d) => !started.has(d.delivery_id) && !stopped.has(d.delivery_id)).map((d) => d.delivery_id);
      checking = (async () => {
        const answer = waiting.length && recheck ? await recheck(waiting).catch(() => null) : new Map<string, string>();
        checkedAt = deps.elapsed();
        if (!answer) return false;
        for (const [id, why] of answer) stopped.set(id, why);
        return true;
      })().finally(() => {
        checking = null;
      });
    }
    return checking;
  };

  const outcomes = await mapWithConcurrency(batch, concurrency, async (d): Promise<DeliveryResult | null> => {
    if (recheck && !blind && (checking || deps.elapsed() - checkedAt >= recheckMs)) {
      if (!(await check())) blind = true;
    }
    if (blind || stopped.has(d.delivery_id)) return null;
    started.add(d.delivery_id);
    return deliverOne(deps, d, random);
  });
  const results = outcomes.filter((x): x is DeliveryResult => x !== null);
  const halted = batch.filter((d) => stopped.has(d.delivery_id)).length;
  return { results, stopped: halted, unchecked: outcomes.length - results.length - halted };
}

async function deliverOne(
  deps: Pick<SignalTickDeps, "now" | "send" | "issueAction" | "revokeAction" | "token" | "sha256">,
  d: ClaimedDelivery,
  random: () => number,
): Promise<DeliveryResult> {
  const nowMs = deps.now().getTime();
  const expires = Date.parse(d.expires_at);
  if (Number.isFinite(expires) && expires <= nowMs) return { id: d.delivery_id, outcome: "expired", class: "expired" };
  // Only ever a public push service (a row stored before addresses were checked is retired, never sent to).
  if (!isAllowedPushEndpoint(d.endpoint)) return { id: d.delivery_id, outcome: "gone", class: "gone", error: "Not a public push service." };
  const payload = pushPayloadFor(d);
  let tokenHash: string | undefined;
  const bedtime = d.event.ruleId === "bedtime-reminder" ? d.event.payload?.bedtime : null;
  if (bedtime) {
    const token = deps.token();
    tokenHash = deps.sha256(token);
    const issued = await deps.issueAction({
      tokenHash,
      subscriptionId: d.subscription_id,
      userId: d.user_id,
      night: bedtime.night,
      timezone: bedtime.timezone,
      expiresAt: new Date(nowMs + 7 * 3600_000),
    });
    // This device already has tonight's: sending another would ask twice.
    if (!issued) return { id: d.delivery_id, outcome: "cancelled", class: "duplicate" };
    payload.bedtimeToken = token;
    payload.bedtimeEndpointHash = deps.sha256(d.endpoint);
    payload.actions = [
      { action: "sleep-now", title: "Sleeping now" },
      { action: "later", title: "Later" },
    ];
  }
  const ttl = Number.isFinite(expires) ? Math.round((expires - nowMs) / 1000) : 3600;
  try {
    await deps.send(d, payload, {
      TTL: Math.max(60, Math.min(ttl, 4 * 3600)),
      urgency: URGENT.has(d.event.priority) || URGENT_KINDS.has(d.event.kind) || bedtime ? "high" : "normal",
      // A repeat of the same event replaces the first while both wait at the push service.
      topic: deps.sha256(`signal:${d.event.tag}`).slice(0, 32),
    });
    return { id: d.delivery_id, outcome: "accepted", status: 201, attempted: true };
  } catch (e) {
    if (tokenHash) await deps.revokeAction(tokenHash).catch(() => undefined);
    return { ...outcomeForError(d, e, deps.now().getTime(), random), attempted: true };
  }
}
