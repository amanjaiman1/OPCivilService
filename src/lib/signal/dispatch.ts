/* ════════════════════════════════════════════════════════════════
   SIGNAL DISPATCH — which sender runs on a scheduler's call
   Two senders share /api/push/dispatch and must never serve the same
   account: SIGNAL serves who the rollout (`signal_relay`) names, the
   earlier dispatcher everyone else. So the first thing a call does is
   read the rollout, and how that read fails decides what may run:

     the function doesn't exist   the SIGNAL migration isn't applied: the
                                  earlier dispatcher serves everyone, as it
                                  did before SIGNAL
     any other failure            nobody can tell whose notifications are
                                  whose: nothing is sent, the call answers
                                  503 and says why, and the next call tries
                                  again
     off / staff / everyone       SIGNAL for those it serves, the earlier
                                  dispatcher for the rest

   The same care for the earlier dispatcher's own guards: without the staff
   list (in 'staff') or its once-in-14-minutes slot, it doesn't run.

   Pure: the database, SIGNAL's tick and the earlier dispatcher are passed
   in (the route supplies the real ones).
   ════════════════════════════════════════════════════════════════ */

import type { DispatchResult } from "../push-dispatch-run";
import type { TickResult } from "./relay";

export type RelayMode = "off" | "staff" | "everyone";

/** What reading the rollout found. */
export type ModeRead = { kind: "mode"; mode: RelayMode } | { kind: "missing" } | { kind: "error"; message: string };

export interface RpcError {
  code?: string | null;
  message?: string | null;
}

/**
 * Whether an RPC failed because the function called doesn't exist (its
 * migration isn't applied), rather than for any other reason. PostgREST
 * answers PGRST202 for a function it doesn't know; Postgres answers 42883
 * naming the function. A timeout, a lost connection, a permission, a
 * failure inside the function, or another function it calls being
 * missing: all errors.
 */
export function classifyRpcError(error: RpcError | null | undefined, fn: string): "missing" | "error" {
  if (!error) return "error";
  const message = String(error.message ?? "");
  if (error.code === "PGRST202") return "missing";
  const name = fn.replace(/[^a-z0-9_]/gi, "");
  if (new RegExp(`could not find the function (public\\.)?${name}\\b`, "i").test(message)) return "missing";
  if (error.code === "42883" && new RegExp(`function (public\\.)?${name}\\(\\) does not exist`, "i").test(message)) return "missing";
  return "error";
}

/** The rollout from `signal_relay_mode`'s answer. */
export function modeFromRpc(data: unknown, error: RpcError | null | undefined): ModeRead {
  if (error) {
    return classifyRpcError(error, "signal_relay_mode") === "missing"
      ? { kind: "missing" }
      : { kind: "error", message: String(error.message || error.code || "Unknown error").slice(0, 200) };
  }
  if (data === "off" || data === "staff" || data === "everyone") return { kind: "mode", mode: data };
  return { kind: "error", message: `Unexpected answer from signal_relay_mode: ${String(JSON.stringify(data)).slice(0, 40)}` };
}

export interface PassDeps {
  readMode: () => Promise<ModeRead>;
  runSignal: (mode: "staff" | "everyone") => Promise<TickResult>;
  /** The earlier dispatcher's turn: true for one caller in 14 minutes, false for the rest, null when it couldn't be asked. */
  legacySlot: () => Promise<boolean | null>;
  /** The accounts SIGNAL serves in 'staff' mode; null when they couldn't be read. */
  staffIds: () => Promise<Set<string> | null>;
  runLegacy: (exclude: Set<string> | null) => Promise<DispatchResult>;
  /** The run, for the Control Room's heartbeat. */
  recordRun: (result: Record<string, unknown>) => Promise<void>;
  log: (message: string) => void;
  elapsed: () => number;
}

export interface PassResult {
  status: number;
  body: Record<string, unknown>;
}

/** What a run says about itself in the heartbeat and the scheduler's log: counts, never accounts. */
export function tickSummary(r: TickResult): Record<string, unknown> {
  const { ok, campaigns, planned, events, queued, sent, accepted, retrying, failed, gone, expired, cancelled, more, error } = r;
  return { ok, campaigns, planned, events, queued, sent, accepted, retrying, failed, gone, expired, cancelled, more, ...(error ? { error } : {}) };
}

const failedTick = (error: string): TickResult => ({
  ok: false,
  campaigns: 0,
  planned: 0,
  events: 0,
  queued: 0,
  sent: 0,
  accepted: 0,
  retrying: 0,
  failed: 0,
  gone: 0,
  expired: 0,
  cancelled: 0,
  more: false,
  error,
});

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const ROLLOUT_UNREADABLE =
  "Couldn't read who SIGNAL serves (signal_relay_mode), so nothing was sent: sending without knowing could reach an account twice. The next call tries again; if this keeps happening, check the database.";

export async function dispatchPass(deps: PassDeps): Promise<PassResult> {
  const read: ModeRead = await deps.readMode().catch((e: unknown) => ({ kind: "error" as const, message: reason(e) }));

  if (read.kind === "error") {
    deps.log(`[signal] rollout unreadable, nothing sent: ${read.message}`);
    // Best effort: the database that couldn't answer may not take this either.
    await deps.recordRun({ ok: false, mode: "unknown", ms: deps.elapsed(), error: "Rollout unreadable: nothing sent." }).catch(() => undefined);
    return { status: 503, body: { ok: false, relay: "unknown", error: ROLLOUT_UNREADABLE } };
  }

  const mode = read.kind === "mode" ? read.mode : null;
  const problems: string[] = [];

  let signal: TickResult | null = null;
  if (mode === "staff" || mode === "everyone") {
    try {
      signal = await deps.runSignal(mode);
    } catch (e) {
      deps.log(`[signal] tick failed: ${reason(e)}`);
      signal = failedTick("The tick failed.");
    }
  }

  let legacy: DispatchResult | null = null;
  let legacySkipped: string | null = null;
  if (mode === "everyone") {
    legacySkipped = "SIGNAL serves every account.";
  } else if (mode === null) {
    // Before the SIGNAL migration: the earlier dispatcher alone, on every call, as it always ran.
    legacy = await runLegacy(deps, null);
  } else {
    // The staff list first: it costs nothing, while the slot, once taken, is gone for 14 minutes.
    const exclude = mode === "staff" ? await deps.staffIds().catch(() => null) : null;
    if (mode === "staff" && exclude === null) {
      legacySkipped = "Staff list unavailable: the earlier dispatcher didn't run, so no staff account is sent to twice.";
      problems.push(legacySkipped);
    } else {
      const slot = await deps.legacySlot().catch(() => null);
      if (slot === null) {
        legacySkipped = "Couldn't take the earlier dispatcher's turn: it didn't run, so it can't run twice at once.";
        problems.push(legacySkipped);
      } else if (!slot) {
        legacySkipped = "Ran less than 14 minutes ago.";
      } else {
        legacy = await runLegacy(deps, exclude);
      }
    }
  }

  const ok = (signal?.ok ?? true) && (legacy?.ok ?? true) && problems.length === 0;
  if (mode !== null) {
    await deps
      .recordRun({
        ok,
        mode,
        ms: deps.elapsed(),
        ...(signal ? { signal: tickSummary(signal) } : {}),
        legacy: legacy ? { ok: legacy.ok, users: legacy.users, sent: legacy.sent, pruned: legacy.pruned, remaining: legacy.remaining } : { skipped: legacySkipped },
        ...(problems.length ? { error: problems.join(" ") } : {}),
      })
      .catch(() => undefined);
  }
  // The earlier dispatcher's response shape, at the top level, as its scheduler logs expect; SIGNAL's beside it.
  const body: Record<string, unknown> = {
    ...(legacy ?? { ok: true, skipped: legacySkipped }),
    ok,
    relay: mode ?? "not installed",
    ...(signal ? { signal: tickSummary(signal) } : {}),
    ...(problems.length ? { error: problems.join(" ") } : {}),
  };
  return { status: ok ? 200 : legacy && !legacy.ok ? legacy.status : 503, body };
}

async function runLegacy(deps: PassDeps, exclude: Set<string> | null): Promise<DispatchResult> {
  try {
    return await deps.runLegacy(exclude);
  } catch (e) {
    deps.log(`[push] dispatch failed: ${reason(e)}`);
    return { ok: false, status: 503, error: "Subscriptions unavailable.", users: 0, sent: 0, pruned: 0, remaining: 0 };
  }
}
