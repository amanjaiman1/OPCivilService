/* ════════════════════════════════════════════════════════════════
   SIGNAL — this device's own record, for one account
   What this device showed (banners, and notifications from the page),
   what it hasn't told the server yet, "Later" chosen here, when it last
   invited the student to turn on device notifications or to try Smart
   mode, and whether this device was disconnected here on purpose.

   Kept per account under `upsc-chronicle-signal:<account>` (one of the
   account's keys, lib/account/scope.ts), so signing out removes it and
   nobody signing in on the same browser inherits it. Never anything a
   student wrote: identities, times and counts.

   The functions are pure; `readLocal` and `writeLocal` are the storage.
   ════════════════════════════════════════════════════════════════ */

import { readKey, writeKey } from "../account/scope";
import { isEventKey } from "./model";
import type { Surfaced } from "./policy";

export const LOCAL_PREFIX = "upsc-chronicle-signal";
const KEEP_MS = 8 * 86_400_000;
const MAX_SURFACED = 150;
const MAX_UNREPORTED = 40;

/** A banner or page notification the server should hear about (`signal_record_surfaced`). */
export interface SurfacedReport {
  key: string;
  round: number;
  channel: "banner" | "page";
  kind: "reminder" | "acknowledgement" | "timer";
  source?: "rules" | "focus";
  title: string;
  body: string;
  actionLabel?: string;
  href: string;
  category: string;
  priority: string;
  ruleId?: string;
  dedupeKey: string;
  groupKey?: string;
  windowId?: string | null;
  localDay?: string;
  routine: boolean;
}

export interface InviteState {
  /** When this device last showed the invitation (epoch ms). */
  shownAt: number | null;
  /** How many times "Maybe later" was chosen here. */
  later: number;
  /** Not again on this device before this (epoch ms). */
  until: number | null;
}

export interface LocalSignal {
  v: 1;
  surfaced: Surfaced[];
  unreported: SurfacedReport[];
  /** "Later" chosen on this device: key → epoch ms. */
  snoozes: Record<string, number>;
  /** The invitation to turn on device notifications, and the dashboard's card (they share "Not now"). */
  invite: InviteState;
  /** The invitation to Smart mode (upgrade.ts). */
  upgrade: InviteState;
  /** When this device was disconnected here on purpose (Settings): the card doesn't ask to reconnect it. */
  disconnectedAt: number | null;
}

const NEVER: InviteState = Object.freeze({ shownAt: null, later: 0, until: null }) as InviteState;

export const EMPTY_LOCAL: LocalSignal = Object.freeze({
  v: 1,
  surfaced: [],
  unreported: [],
  snoozes: {},
  invite: NEVER,
  upgrade: NEVER,
  disconnectedAt: null,
}) as LocalSignal;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Whatever was stored, made safe: unknown shapes are dropped, old records pruned. */
export function parseLocal(raw: string | null, now: number): LocalSignal {
  let value: Partial<LocalSignal> = {};
  try {
    value = raw ? (JSON.parse(raw) as Partial<LocalSignal>) : {};
  } catch {
    value = {};
  }
  const surfaced = (Array.isArray(value.surfaced) ? value.surfaced : []).filter(
    (r): r is Surfaced =>
      !!r && isEventKey(r.key) && typeof r.dedupeKey === "string" && typeof r.group === "string" && num(r.at) !== null && typeof r.day === "string",
  );
  const unreported = (Array.isArray(value.unreported) ? value.unreported : []).filter((r): r is SurfacedReport => !!r && isEventKey(r.key));
  const snoozes: Record<string, number> = {};
  for (const [k, v] of Object.entries(value.snoozes && typeof value.snoozes === "object" ? value.snoozes : {})) {
    if (isEventKey(k) && num(v) !== null) snoozes[k] = v as number;
  }
  return prune({
    v: 1,
    surfaced,
    unreported,
    snoozes,
    invite: inviteOf(value.invite),
    upgrade: inviteOf(value.upgrade),
    disconnectedAt: num(value.disconnectedAt),
  }, now);
}

function inviteOf(raw: unknown): InviteState {
  const i = (raw && typeof raw === "object" ? raw : {}) as Partial<InviteState>;
  return { shownAt: num(i.shownAt), later: Math.max(0, Math.floor(num(i.later) ?? 0)), until: num(i.until) };
}

export function prune(local: LocalSignal, now: number): LocalSignal {
  const snoozes: Record<string, number> = {};
  for (const [k, v] of Object.entries(local.snoozes)) if (v > now) snoozes[k] = v;
  return {
    ...local,
    surfaced: local.surfaced.filter((r) => now - r.at <= KEEP_MS).slice(-MAX_SURFACED),
    unreported: local.unreported.slice(-MAX_UNREPORTED),
    snoozes,
  };
}

export function withSurfaced(local: LocalSignal, records: readonly Surfaced[], reports: readonly SurfacedReport[], now: number): LocalSignal {
  return prune({ ...local, surfaced: [...local.surfaced, ...records], unreported: [...local.unreported, ...reports] }, now);
}

/** The server has these now. */
export function withReported(local: LocalSignal, reported: readonly SurfacedReport[]): LocalSignal {
  const done = new Set(reported.map((r) => `${r.key}#${r.round}`));
  return { ...local, unreported: local.unreported.filter((r) => !done.has(`${r.key}#${r.round}`)) };
}

export function withSnooze(local: LocalSignal, keys: readonly string[], until: number): LocalSignal {
  const snoozes = { ...local.snoozes };
  for (const k of keys) snoozes[k] = Math.max(snoozes[k] ?? 0, until);
  // The history notes it too: "Later" is an answer, not silence (policy.ts).
  const surfaced = local.surfaced.map((r) => (keys.includes(r.key) ? { ...r, snoozedUntil: until } : r));
  return { ...local, snoozes, surfaced };
}

/** Handled here (opened from a banner): never counted as ignored. */
export function withHandled(local: LocalSignal, keys: readonly string[]): LocalSignal {
  return { ...local, surfaced: local.surfaced.map((r) => (keys.includes(r.key) ? { ...r, handled: true } : r)) };
}

export function readLocal(accountId: string, now = Date.now()): LocalSignal {
  return parseLocal(readKey(`${LOCAL_PREFIX}:${accountId}`), now);
}

export function writeLocal(accountId: string, local: LocalSignal): void {
  writeKey(`${LOCAL_PREFIX}:${accountId}`, JSON.stringify(local));
}
