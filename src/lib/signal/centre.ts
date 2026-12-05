/* ════════════════════════════════════════════════════════════════
   SIGNAL CENTRE — one list of everything DoOrDie has told the student
   What is true now (the rules engine's notices, worked out from their
   records), what reached them earlier (SIGNAL's record of past
   notifications), and what the team sent (announcements, notifications
   from the Admin Center, answers to feedback), as one list:

     tabs       All · Unread · Preparation · Updates
     sections   Needs your attention · Today · Yesterday · Earlier

   Read state is per account and follows the student between devices:
   a notice's read state lives in the synced records, a past
   notification's on the server, an announcement's with the team's
   records. Pure: everything is passed in.
   ════════════════════════════════════════════════════════════════ */

import type { NoticeView, Priority } from "../notifications";
import type { MyAnnouncement } from "../platform/types";
import { toISODate } from "../utils";
import type { FeedItem } from "./history";
import { answered } from "./history";
import { SIGNAL_CATEGORY_LABEL, safeHref, type SignalCategory } from "./model";

export type CentreTab = "all" | "unread" | "preparation" | "updates";
export type CentreSection = "attention" | "today" | "yesterday" | "earlier";

export const CENTRE_TABS: { id: CentreTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "preparation", label: "Preparation" },
  { id: "updates", label: "Updates" },
];

export const SECTION_LABEL: Record<CentreSection, string> = {
  attention: "Needs your attention",
  today: "Today",
  yesterday: "Yesterday",
  earlier: "Earlier",
};

export interface CentreEntry {
  /** Unique in the list. */
  id: string;
  origin: "notice" | "history" | "announcement" | "team" | "responses";
  kind: "reminder" | "acknowledgement" | "announcement" | "account" | "timer" | "responses";
  category: SignalCategory | string;
  categoryLabel: string;
  priority: Priority;
  title: string;
  body: string;
  href: string;
  actionLabel: string;
  /** Epoch ms: when it reached them, or now for what is simply true now. */
  at: number;
  read: boolean;
  /** Still true now (a notice from the records), as opposed to something past. */
  live: boolean;
  /** The notice itself, for its actions (read, snooze, dismiss). */
  notice?: NoticeView;
  /** SIGNAL's event key, when the server has one. */
  eventKey?: string;
  announcementId?: string;
}

const PREPARATION_KINDS = new Set(["reminder", "acknowledgement", "timer"]);

export function isPreparation(e: CentreEntry): boolean {
  return PREPARATION_KINDS.has(e.kind) && e.category !== "updates" && e.category !== "account";
}

const label = (category: string) => SIGNAL_CATEGORY_LABEL[category as SignalCategory] ?? "DoOrDie";
const plain = (text: string) => text.replace(/[#>*_`]+/g, " ").replace(/\s+/g, " ").trim();

export interface CentreInput {
  notices: readonly NoticeView[];
  feed: readonly FeedItem[];
  announcements: readonly MyAnnouncement[];
  unseenResponses: number;
  now: Date;
}

/** Every entry, newest first, with the notices that are true now on top. */
export function centreEntries(i: CentreInput): CentreEntry[] {
  const now = i.now.getTime();
  const firstSeen = new Map<string, number>();
  const serverRead = new Set<string>();
  for (const e of i.feed) {
    if (e.surfacedAt) firstSeen.set(e.key, Math.min(firstSeen.get(e.key) ?? Infinity, Date.parse(e.surfacedAt)));
    if (answered(e)) serverRead.add(e.key);
  }
  const out: CentreEntry[] = [];
  const live = new Set<string>();

  for (const n of i.notices) {
    live.add(n.id);
    out.push({
      id: `notice:${n.id}`,
      origin: "notice",
      kind: n.kind === "acknowledgement" ? "acknowledgement" : "reminder",
      category: n.category,
      categoryLabel: label(n.category),
      priority: n.priority,
      title: n.title,
      body: n.body,
      href: safeHref(n.href),
      actionLabel: n.cta,
      at: firstSeen.get(n.id) ?? now,
      read: n.read || serverRead.has(n.id),
      live: true,
      notice: n,
      eventKey: n.id,
    });
  }

  // Past notifications, and the team's (one entry per key: its rounds are the same notification).
  const byKey = new Map<string, FeedItem>();
  for (const e of i.feed) {
    if (live.has(e.key) || e.kind === "test") continue;
    if (e.kind === "reminder" && !e.surfacedAt) continue;
    if (e.expiresAt && e.kind === "announcement" && Date.parse(e.expiresAt) <= now && !e.surfacedAt) continue;
    const prior = byKey.get(e.key);
    if (!prior || Date.parse(e.surfacedAt ?? e.createdAt) > Date.parse(prior.surfacedAt ?? prior.createdAt)) byKey.set(e.key, e);
  }
  for (const e of byKey.values()) {
    const kind = e.kind === "announcement" || e.kind === "account" || e.kind === "timer" || e.kind === "acknowledgement" ? e.kind : "reminder";
    out.push({
      id: `event:${e.key}`,
      origin: kind === "announcement" ? "team" : "history",
      kind,
      category: e.category,
      categoryLabel: kind === "announcement" ? "From the team" : label(e.category),
      priority: e.priority,
      title: e.title,
      body: e.body,
      href: safeHref(e.href),
      actionLabel: e.actionLabel ?? "Open",
      at: Date.parse(e.surfacedAt ?? e.createdAt),
      // A past reminder is no longer true: nothing is waiting on it. The team's stay unread until read.
      read: kind === "announcement" ? serverRead.has(e.key) : true,
      live: false,
      eventKey: e.key,
    });
  }

  for (const a of i.announcements) {
    if (a.dismissedAt || !a.active) continue;
    out.push({
      id: `announcement:${a.id}`,
      origin: "announcement",
      kind: "announcement",
      category: "updates",
      categoryLabel: "From the team",
      priority: a.category === "important" ? "high" : "normal",
      title: a.title,
      body: plain(a.body),
      href: `/announcements#${a.id}`,
      actionLabel: "Read",
      at: Date.parse(a.startsAt) || now,
      read: Boolean(a.readAt),
      live: false,
      announcementId: a.id,
    });
  }

  if (i.unseenResponses > 0) {
    out.push({
      id: "responses",
      origin: "responses",
      kind: "responses",
      category: "updates",
      categoryLabel: "Help & feedback",
      priority: "normal",
      title: i.unseenResponses === 1 ? "The team answered your feedback" : `The team answered ${i.unseenResponses} of your messages`,
      body: "Read it in Help & feedback.",
      href: "/dashboard",
      actionLabel: "Read",
      at: now,
      read: false,
      live: false,
    });
  }

  return out.sort((a, b) => Number(b.live) - Number(a.live) || b.at - a.at);
}

export function inTab(e: CentreEntry, tab: CentreTab): boolean {
  if (tab === "unread") return !e.read;
  if (tab === "preparation") return isPreparation(e);
  if (tab === "updates") return !isPreparation(e);
  return true;
}

export function sectionOf(e: CentreEntry, now: Date): CentreSection {
  if (!e.read && e.live && (e.priority === "critical" || e.priority === "high")) return "attention";
  if (!e.read && e.kind === "announcement" && e.priority === "high") return "attention";
  const today = toISODate(now);
  const day = toISODate(new Date(e.at));
  if (e.live || day >= today) return "today";
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  return day === toISODate(y) ? "yesterday" : "earlier";
}

export interface CentreView {
  sections: { id: CentreSection; label: string; entries: CentreEntry[] }[];
  counts: Record<CentreTab, number>;
  unread: number;
}

const ORDER: CentreSection[] = ["attention", "today", "yesterday", "earlier"];

export function centreView(entries: readonly CentreEntry[], tab: CentreTab, now: Date): CentreView {
  const counts = { all: 0, unread: 0, preparation: 0, updates: 0 } as Record<CentreTab, number>;
  for (const e of entries) {
    counts.all++;
    if (!e.read) counts.unread++;
    if (isPreparation(e)) counts.preparation++;
    else counts.updates++;
  }
  const grouped = new Map<CentreSection, CentreEntry[]>();
  for (const e of entries) {
    if (!inTab(e, tab)) continue;
    const s = sectionOf(e, now);
    const list = grouped.get(s);
    if (list) list.push(e);
    else grouped.set(s, [e]);
  }
  return {
    sections: ORDER.filter((s) => grouped.has(s)).map((s) => ({ id: s, label: SECTION_LABEL[s], entries: grouped.get(s)! })),
    counts,
    unread: counts.unread,
  };
}

/** What the bell counts: unread notices, unread notifications from the team, and new answers. Past reminders don't. */
export function bellCount(entries: readonly CentreEntry[]): number {
  return entries.filter((e) => !e.read && (e.live || e.origin === "team" || e.origin === "announcement" || e.origin === "responses")).length;
}
