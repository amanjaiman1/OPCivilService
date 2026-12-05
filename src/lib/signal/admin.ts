/* ════════════════════════════════════════════════════════════════
   SIGNAL CONTROL ROOM — what the Admin Center reads, and how to say it
   The shapes `signal_admin_overview` and the campaign functions return,
   and the few judgements made from them (is a scheduler late, what share
   of pushes was accepted). Every figure comes from the database's own
   records; where there is nothing to count, the answer is "none yet",
   never an estimate. Pure.
   ════════════════════════════════════════════════════════════════ */

import type { SignalAudience } from "../platform/validate";

export interface SignalHeartbeat {
  source: string;
  lastRunAt: string;
  runs: number;
  result: Record<string, unknown>;
}

export interface SignalOverview {
  generatedAt: string;
  relay: "off" | "staff" | "everyone";
  accounts: { eligible: number; withDevices: number; scheduled: number; due: number; oldestDueAt: string | null; focusing: number };
  devices: { active: number; installed: number; byPlatform: Record<string, number>; retired30d: number; failing: number };
  events: { day: number; week: number; byChannel7d: Record<string, number>; read7d: number };
  deliveries: {
    queued: number;
    retrying: number;
    oldestPendingAt: string | null;
    week: { accepted: number; failed: number; expired: number; cancelled: number; displayed: number; opened: number };
    latency: { p50: number | null; p95: number | null; count: number };
    failureClasses: Record<string, number>;
    /** Stopped on purpose before reaching the push service, by why (absent from an older database). */
    stopped7d?: Record<string, number>;
    trend: { day: string; accepted: number; failed: number }[];
  };
  heartbeats: SignalHeartbeat[];
  campaigns: { scheduled: number; sent7d: number };
}

export type CampaignStatus = "draft" | "scheduled" | "sent" | "cancelled";

export interface SignalCampaign {
  id: string;
  title: string;
  body: string;
  actionLabel: string;
  href: string;
  category: "general" | "product_update" | "new_feature" | "maintenance" | "important";
  audience: SignalAudience;
  push: boolean;
  status: CampaignStatus;
  scheduledFor: string | null;
  expiresDays: number;
  recipients: number;
  pushDevices: number;
  publishedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  stats: { events: number; surfaced: number; read: number; accepted: number; failed: number } | null;
}

export interface CampaignEstimate {
  /** Accounts in the audience: it stays in their notifications. */
  users: number;
  /** Of those, the ones SIGNAL serves now, who see it at once. */
  inAppNow?: number;
  /** Of those, the ones that allow device notifications and have a device. */
  pushUsers: number;
  devices: number;
  relay?: SignalOverview["relay"];
}

/** What the estimate means, in a sentence, with the rollout's effect said plainly. */
export function estimateWords(e: CampaignEstimate, push: boolean): string {
  const accounts = (n: number) => `${n} ${n === 1 ? "account" : "accounts"}`;
  const now = e.inAppNow ?? e.users;
  const devices = push ? `; ${e.pushUsers} of them on ${e.devices} ${e.devices === 1 ? "device" : "devices"}` : "";
  if (e.relay === "off") {
    return `In the history of ${accounts(e.users)}. SIGNAL serves nobody yet, so nobody sees it until it does${push ? ", and no device notification goes out" : ""}.`;
  }
  if (e.relay === "staff" && now < e.users) {
    return `In the history of ${accounts(e.users)}. SIGNAL serves staff only, so ${accounts(now)} see it now${devices}.`;
  }
  return `Reaches ${accounts(e.users)} in the app${devices}.`;
}

/** Above this many accounts, sending needs the number typed back (the database's rule too). */
export const CONFIRM_ABOVE = 100;

export const CAMPAIGN_CATEGORY_LABEL: Record<SignalCampaign["category"], string> = {
  general: "General",
  product_update: "Product update",
  new_feature: "New feature",
  maintenance: "Maintenance",
  important: "Important",
};

const PLATFORM_NAME: Record<string, string> = { ios: "iPhone and iPad", android: "Android", macos: "Mac", windows: "Windows", linux: "Linux" };

export function audienceSummary(a: SignalAudience): string {
  switch (a.kind) {
    case "everyone":
      return "Everyone";
    case "staff":
      return "Staff (Admin Center roles)";
    case "selected":
      return a.users.length === 1 ? "1 selected account" : `${a.users.length} selected accounts`;
    case "platform":
      return `Accounts with a device on ${a.platforms.map((p) => PLATFORM_NAME[p] ?? p).join(", ")}`;
    case "active":
      return `Active in the last ${a.days === 1 ? "day" : `${a.days} days`}`;
  }
}

/** Accepted pushes as a share of those that finished (accepted, failed or expired). Null with none. */
export function acceptanceRate(week: SignalOverview["deliveries"]["week"]): number | null {
  const finished = week.accepted + week.failed + week.expired;
  return finished > 0 ? week.accepted / finished : null;
}

export type SchedulerHealth = "ok" | "late" | "stale" | "never";

/** Supabase Cron runs every two minutes; GitHub every fifteen (often later); Vercel daily. */
const EXPECTED_MINUTES: Record<string, number> = { supabase: 2, github: 15, vercel: 24 * 60 };

export function schedulerHealth(h: SignalHeartbeat | undefined, now: number): SchedulerHealth {
  if (!h) return "never";
  const every = EXPECTED_MINUTES[h.source] ?? 15;
  const late = (now - Date.parse(h.lastRunAt)) / 60_000;
  if (late <= every * 2.5 + 2) return "ok";
  if (late <= every * 6 + 10) return "late";
  return "stale";
}

/** The schedulers that should be calling, with the ones that have; manual runs and tests after. */
export function schedulers(heartbeats: readonly SignalHeartbeat[]): { source: string; heartbeat: SignalHeartbeat | undefined }[] {
  const by = new Map(heartbeats.map((h) => [h.source, h]));
  const known = ["supabase", "github", "vercel"].map((source) => ({ source, heartbeat: by.get(source) }));
  const others = heartbeats
    .filter((h) => !["supabase", "github", "vercel", "legacy", "cleanup"].includes(h.source) && !h.source.startsWith("legacy-test"))
    .map((h) => ({ source: h.source, heartbeat: h }));
  return [...known, ...others];
}

export const SCHEDULER_LABEL: Record<string, string> = {
  supabase: "Supabase Cron (every 2 minutes)",
  github: "GitHub Actions (every 15 minutes)",
  vercel: "Vercel Cron (daily)",
  manual: "Run by hand",
};

/** What each failure class means, for the Control Room. */
export const FAILURE_LABEL: Record<string, string> = {
  gone: "Subscription ended (404/410): device retired",
  rate_limited: "Rate limited (429): retried after the wait asked",
  server: "Push service error (5xx): retried",
  network: "Network error or timeout: retried",
  auth: "Signature refused (401/403): check the VAPID keys",
  payload: "Message refused (400/413)",
  expired: "Too late to be useful: not sent",
  unknown: "Other",
};

/** Why a push was stopped before it reached the push service: none of these is a failure. */
export const STOP_LABEL: Record<string, string> = {
  cancelled: "Read, done or put off before it went",
  withdrawn: "Notifications turned off or muted",
  rollout: "No longer in the rollout",
  suspended: "Account suspended",
  reassigned: "Device signed in to another account",
  abandoned: "Test interrupted: never sent later",
  duplicate: "Already sent to that device tonight",
};

export function formatSeconds(s: number | null): string {
  if (s === null || !Number.isFinite(s)) return "none yet";
  if (s < 1) return "under a second";
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  return `${Math.round(s / 3600)} h`;
}
