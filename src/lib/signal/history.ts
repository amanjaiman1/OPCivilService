/* ════════════════════════════════════════════════════════════════
   SIGNAL — what has already reached the student, as the open app sees it
   The server's record of the account's events (`signal_my_feed`), and
   what this device showed that the server hasn't heard about yet (a
   banner a moment ago, or while offline). Together they are the same
   history the server's planner reads, so a banner here and a push from
   the server share one budget.

   Pure: the feed and the device's record are passed in.
   ════════════════════════════════════════════════════════════════ */

import type { Priority, RuleId } from "../notifications";
import { toISODate } from "../utils";
import type { Channel, SignalCategory, SignalKind, SignalSource } from "./model";
import type { WindowId } from "./personality";
import { MAX_ROUNDS, type Surfaced } from "./policy";

/** One event, as `signal_my_feed` returns it. */
export interface FeedItem {
  key: string;
  round: number;
  kind: SignalKind;
  source: SignalSource;
  category: SignalCategory | string;
  priority: Priority;
  ruleId: RuleId | null;
  title: string;
  body: string;
  actionLabel: string | null;
  href: string;
  dedupeKey: string;
  groupKey: string | null;
  windowId: WindowId | null;
  localDay: string | null;
  routine: boolean;
  channel: Channel | null;
  deliveryState: "none" | "pending" | "accepted" | "failed";
  campaignId: string | null;
  createdAt: string;
  surfacedAt: string | null;
  readAt: string | null;
  openedAt: string | null;
  dismissedAt: string | null;
  snoozedUntil: string | null;
  expiresAt: string | null;
  confirmedAt: string | null;
}

const KINDS = new Set(["reminder", "acknowledgement", "announcement", "account", "test", "timer"]);
const PRIORITIES = new Set(["critical", "high", "normal", "low"]);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const time = (v: unknown): string | null => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null);

/** The server's answer, read strictly: anything malformed is left out rather than trusted. */
export function parseFeed(raw: unknown): { now: string | null; items: FeedItem[]; more: boolean } {
  const r = (raw && typeof raw === "object" ? raw : {}) as { now?: unknown; items?: unknown; more?: unknown };
  const items: FeedItem[] = [];
  for (const x of Array.isArray(r.items) ? r.items : []) {
    if (!x || typeof x !== "object") continue;
    const i = x as Record<string, unknown>;
    const key = str(i.key);
    const createdAt = time(i.createdAt);
    if (!key || !createdAt || !KINDS.has(String(i.kind)) || !PRIORITIES.has(String(i.priority))) continue;
    items.push({
      key,
      round: typeof i.round === "number" && i.round >= 1 && i.round <= MAX_ROUNDS ? i.round : 1,
      kind: i.kind as SignalKind,
      source: (str(i.source) ?? "rules") as SignalSource,
      category: str(i.category) ?? "updates",
      priority: i.priority as Priority,
      ruleId: (str(i.ruleId) as RuleId | null) ?? null,
      title: str(i.title) ?? "",
      body: str(i.body) ?? "",
      actionLabel: str(i.actionLabel),
      href: str(i.href) ?? "/dashboard",
      dedupeKey: str(i.dedupeKey) ?? key,
      groupKey: str(i.groupKey),
      windowId: (str(i.windowId) as WindowId | null) ?? null,
      localDay: str(i.localDay),
      routine: i.routine !== false,
      channel: i.channel === "push" || i.channel === "banner" || i.channel === "page" ? i.channel : null,
      deliveryState: i.deliveryState === "pending" || i.deliveryState === "accepted" || i.deliveryState === "failed" ? i.deliveryState : "none",
      campaignId: str(i.campaignId),
      createdAt,
      surfacedAt: time(i.surfacedAt),
      readAt: time(i.readAt),
      openedAt: time(i.openedAt),
      dismissedAt: time(i.dismissedAt),
      snoozedUntil: time(i.snoozedUntil),
      expiresAt: time(i.expiresAt),
      confirmedAt: time(i.confirmedAt),
    });
  }
  return { now: time(r.now), items, more: r.more === true };
}

/** Read, opened or dismissed on any device, or from a notification. */
export const answered = (i: Pick<FeedItem, "readAt" | "openedAt" | "dismissedAt">) => Boolean(i.readAt || i.openedAt || i.dismissedAt);

/**
 * The history the policy reads: the server's reminders that reached the
 * student (or are on their way), and this device's own records the server
 * doesn't have yet. One record per notice and round; the server's wins.
 */
export function historyOf(feed: readonly FeedItem[], local: readonly Surfaced[]): Surfaced[] {
  const out: Surfaced[] = [];
  const seen = new Set<string>();
  for (const e of feed) {
    if (e.kind !== "reminder" && e.kind !== "acknowledgement") continue;
    const reached = e.surfacedAt !== null || e.deliveryState === "pending" || e.deliveryState === "accepted";
    if (!reached) continue;
    const at = Date.parse(e.surfacedAt ?? e.createdAt);
    const snoozed = e.snoozedUntil ? Date.parse(e.snoozedUntil) : NaN;
    seen.add(`${e.key}#${e.round}`);
    out.push({
      key: e.key,
      dedupeKey: e.dedupeKey,
      group: e.groupKey ?? (e.kind === "acknowledgement" ? `ack:${e.key}` : e.key),
      at,
      day: e.localDay ?? toISODate(new Date(at)),
      window: e.windowId,
      channel: e.channel ?? "push",
      routine: e.routine,
      handled: answered(e),
      ...(Number.isFinite(snoozed) ? { snoozedUntil: snoozed } : {}),
      round: e.round,
    });
  }
  for (const r of local) {
    if (seen.has(`${r.key}#${r.round ?? 1}`)) continue;
    out.push(r);
  }
  return out;
}

/** Keys answered on the server: the open app treats them as read even before the synced records say so. */
export function answeredKeys(feed: readonly FeedItem[]): Set<string> {
  return new Set(feed.filter(answered).map((e) => e.key));
}

/** "Later", wherever it was chosen: key → epoch ms. */
export function snoozesOf(feed: readonly FeedItem[], local: Readonly<Record<string, number>>, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of feed) {
    const until = e.snoozedUntil ? Date.parse(e.snoozedUntil) : NaN;
    if (Number.isFinite(until) && until > now) out[e.key] = Math.max(out[e.key] ?? 0, until);
  }
  for (const [key, until] of Object.entries(local)) if (until > now) out[key] = Math.max(out[key] ?? 0, until);
  return out;
}

/**
 * Which round a banner for this notice is. A round the server already has
 * but nobody has seen (a push still on its way) is that round: showing it
 * here stops the push. Otherwise the next one; null once three are used.
 */
export function roundFor(key: string, feed: readonly FeedItem[], local: readonly Surfaced[]): number | null {
  const rows = feed.filter((e) => e.key === key);
  const waiting = rows.find((e) => e.surfacedAt === null);
  if (waiting) return waiting.round;
  const highest = Math.max(0, ...rows.map((e) => e.round), ...local.filter((r) => r.key === key).map((r) => r.round ?? 1));
  return highest + 1 <= MAX_ROUNDS ? highest + 1 : null;
}
