/* ════════════════════════════════════════════════════════════════
   PUSH DISPATCH — the decision half
   Pure: given a user's synced snapshot, their devices and the server's
   delivery log, work out what (if anything) to send each device.
   No network, no database, no clock of its own — so it is testable.
   ════════════════════════════════════════════════════════════════ */

import type { ChronicleData } from "./types";
import {
  evaluate,
  buildInbox,
  planDelivery,
  recordDelivery,
  withDefaults,
  DIGEST_TAG,
  type DeliveryLog,
  type NotifySettings,
  type NotifyState,
  type Notice,
} from "./notifications";
import { bedtimeNowNight } from "./sleep";
import { isValidTimeZone, pickTimeZone, zonedNow, zonedDayAndHour } from "./zoned-time";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A plan with each completion time re-expressed as the user's wall clock.
 * A completion is a true instant, and the Habit Engine reads its calendar
 * day with local getters: on a UTC server, an activity finished at 1 AM in
 * India would count for the day before. Written without a zone, so it
 * parses back as local time with the user's date and hour.
 */
function withWallClockCompletions(plan: ChronicleData["plans"][number], tz: string): ChronicleData["plans"][number] {
  if (!plan || !Array.isArray(plan.items)) return { ...plan, items: [] };
  return {
    ...plan,
    items: plan.items.map((item) => {
      const at = item?.completedAt ? new Date(item.completedAt) : null;
      if (!at || Number.isNaN(at.getTime())) return item;
      const z = zonedNow(tz, at);
      const completedAt = `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}T${pad(z.getHours())}:${pad(z.getMinutes())}:${pad(z.getSeconds())}`;
      return { ...item, completedAt };
    }),
  };
}

/** A device row, as stored in `chronicle_push_subscriptions`. */
export interface SubscriptionRow {
  id: string;
  endpoint: string;
  key_p256dh: string;
  key_auth: string;
  platform: string | null;
  timezone: string | null;
}

/**
 * The synced snapshot, as far as the dispatcher cares: the app data the rules
 * read, plus the two notification keys that travel with it.
 */
export type Snapshot = Partial<ChronicleData> & {
  notify?: Partial<NotifySettings> | null;
  notifyState?: Partial<NotifyState> | null;
};

/** What the service worker expects to find in `event.data.json()`. */
export interface PushPayload {
  title: string;
  body: string;
  href: string;
  tag: string;
  /** Android renders these as buttons; other platforms ignore them. */
  actions?: { action: string; title: string }[];
  /** Re-alert for a tag that is already on screen. Android only. */
  renotify?: boolean;
  /** Keeps a critical notification on a desktop screen until acknowledged. */
  requireInteraction?: boolean;
  vibrate?: number[];
  /**
   * Unread count for the app badge — the number on the macOS dock icon or the
   * Android launcher icon. Sent with the push so the badge is right even though
   * the app was never opened.
   */
  badgeCount?: number;
  /**
   * The account it is for. The worker files the push under it in the device's
   * record of what it has shown, so the open app doesn't repeat it — and so
   * someone else signing in on a shared computer doesn't inherit the record.
   * The payload is encrypted to the device, so this never travels in the clear.
   */
  account?: string;
  bedtimeToken?: string;
  bedtimeEndpointHash?: string;
}

export type UserDecision =
  | { send: false; reason: string }
  | {
      send: true;
      /** Digest sends one summary; otherwise one notice. */
      digest: boolean;
      bedtime?: { night: string; timezone: string };
      notices: Notice[];
      payload: PushPayload;
      /** Fold this back into `chronicle_push_log` after a successful send. */
      nextLog: DeliveryLog;
    };

/**
 * Fill in the fields whose right value depends on the receiving OS.
 *
 * Android is the only platform here that renders action buttons and honours a
 * vibration pattern, and `requireInteraction` is meaningless on a phone but
 * useful on a desktop, where a critical notice should not slide away unseen.
 * Everything unsupported is simply ignored by the browser, so this is tailoring
 * rather than branching — the same notification arrives either way.
 */
export function payloadForPlatform(
  base: PushPayload,
  platform: string | null,
  priority?: string,
): PushPayload {
  const android = platform === "android";
  const desktop =
    platform === "macos" || platform === "windows" || platform === "linux";

  return {
    ...base,
    actions: android
      ? [
          { action: "open", title: "Open" },
          { action: "later", title: "Later" },
        ]
      : undefined,
    renotify: android ? priority === "critical" : undefined,
    vibrate: android
      ? priority === "critical"
        ? [80, 60, 80]
        : [60]
      : undefined,
    requireInteraction: desktop && priority === "critical" ? true : undefined,
  };
}

/**
 * Decide what to send one user.
 *
 * Runs exactly the same pipeline the browser runs — `evaluate`, `buildInbox`,
 * `planDelivery` — so a pushed notification and the bell can never disagree. The
 * only difference is *whose* clock: the browser is already in the user's
 * timezone, and the server has to be put there deliberately.
 */
/**
 * The user's zone, not the server's. Without this every scheduling decision
 * would be made in UTC: quiet hours would start at the wrong time of day and
 * "today" would roll over mid-afternoon. The zone chosen in the profile wins;
 * otherwise the one the devices report; null when neither exists (UTC then).
 */
export function accountZone(snapshot: Snapshot, rows: { timezone: string | null }[]): string | null {
  const profileZone = snapshot.profile?.timezone;
  return (isValidTimeZone(profileZone) ? profileZone : null) ?? pickTimeZone(rows.map((row) => row.timezone));
}

/**
 * The engine wants a whole `ChronicleData`. A snapshot is missing whatever the
 * user has never touched, so the gaps are filled rather than trusted — a rule
 * reading `undefined.length` would take down the dispatch for everyone.
 */
export function snapshotData(snapshot: Snapshot, tz: string): ChronicleData {
  return {
    profile: snapshot.profile as ChronicleData["profile"],
    accomplished: snapshot.accomplished ?? [],
    subjects: snapshot.subjects ?? [],
    journal: snapshot.journal ?? [],
    mocks: snapshot.mocks ?? [],
    revisions: snapshot.revisions ?? [],
    currentAffairs: snapshot.currentAffairs ?? [],
    mistakes: snapshot.mistakes ?? [],
    habits: snapshot.habits ?? [],
    sleep: snapshot.sleep ?? [],
    exercise: snapshot.exercise ?? [],
    lifeLog: snapshot.lifeLog ?? [],
    goals: snapshot.goals ?? [],
    books: snapshot.books ?? [],
    milestones: snapshot.milestones ?? [],
    reflections: snapshot.reflections ?? [],
    reviews: snapshot.reviews ?? [],
    topicLinks: snapshot.topicLinks ?? [],
    selection: snapshot.selection ?? [],
    files: [],
    // Ids, dates and states of the Roadmap's work, without titles or notes:
    // what habits counting Roadmap work and the Roadmap reminders read. A
    // reader older than that leaves plans out, and then those habits are
    // skipped rather than guessed (`roadmapKnown`).
    plans: Array.isArray(snapshot.plans) ? snapshot.plans.map((p) => withWallClockCompletions(p, tz)) : [],
    coach: { decisions: [], briefings: [] },
  };
}

/**
 * "Ready to call it a day?" after 9 pm in a known zone, unless the night's
 * bedtime is already recorded, or the student muted it. Never in the browser:
 * it's the one notice only a push can usefully send, with its "Sleeping now"
 * action (see `chronicle_record_push_bedtime`).
 */
export function bedtimeNotice(data: ChronicleData, settings: NotifySettings, now: Date, knownZone: string | null): Notice | null {
  const night = knownZone && now.getHours() >= 21 ? bedtimeNowNight(now) : null;
  if (!night) return null;
  if (settings.mutedCategories.includes("life") || settings.mutedRules.includes("bedtime-reminder")) return null;
  if (data.lifeLog.some((entry) => entry.date === night && (entry.bedtime || entry.wakeTime))) return null;
  if (data.journal.some((entry) => entry.date === night && (entry.sleepTime || entry.wakeTime))) return null;
  return {
    id: `bedtime-reminder:${night}`,
    dedupeKey: "bedtime-reminder",
    ruleId: "bedtime-reminder",
    category: "life",
    priority: "normal",
    title: "Ready to call it a day?",
    body: "Record your bedtime before you rest.",
    href: "/wellbeing?sleep=reminder#sleep-card-title",
    cta: "Open sleep",
  };
}

export function decideForUser(
  snapshot: Snapshot | null | undefined,
  rows: SubscriptionRow[],
  log: Partial<DeliveryLog> | null | undefined,
  at: Date = new Date(),
): UserDecision {
  if (!snapshot) return { send: false, reason: "No synced snapshot." };
  if (rows.length === 0) return { send: false, reason: "No devices." };

  const settings = withDefaults(snapshot.notify);
  if (!settings.enabled) return { send: false, reason: "Notifications are off." };
  if (!settings.deliver) return { send: false, reason: "Delivery is off." };

  const knownZone = accountZone(snapshot, rows);
  const tz = knownZone ?? "UTC";
  const now = zonedNow(tz, at);
  const { date: today } = zonedDayAndHour(tz, at);

  const data = snapshotData(snapshot, tz);
  if (!data.profile) return { send: false, reason: "Snapshot has no profile." };

  const notices = evaluate(data, { now, settings, roadmapKnown: Array.isArray(snapshot.plans) });
  const inbox = buildInbox(notices, snapshot.notifyState, today);
  // `now` for the calendar, `at` for the minimum gap, which is a duration.
  const ordinary = planDelivery(inbox, settings, log, now, at);
  const bedtime = bedtimeNotice(data, settings, now, knownZone);
  const night = bedtime ? bedtime.id.slice("bedtime-reminder:".length) : null;
  // Keep critical notifications ahead of the bedtime shortcut.
  const nightly = bedtime && !(ordinary.kind !== "none" && ordinary.notices[0]?.priority === "critical")
    ? planDelivery(buildInbox([bedtime], snapshot.notifyState, today), { ...settings, digest: false }, log, now, at)
    : null;
  const sendBedtime = nightly?.kind === "individual" && night !== null;
  const plan = sendBedtime ? nightly : ordinary;

  if (plan.kind === "none") return { send: false, reason: plan.reason };

  const digest = plan.kind === "digest";
  const lead = plan.notices[0];
  const base: PushPayload = {
    title: digest ? plan.title : lead.title,
    body: digest ? plan.body : lead.body,
    /**
     * A digest links home rather than to any one page — sending it to the top
     * notice's destination would quietly drop everything else it mentions.
     */
    href: digest ? "/dashboard" : lead.href,
    tag: digest ? DIGEST_TAG : lead.dedupeKey,
    // Everything still unread, not just what is being sent — the badge is a
    // count of what is waiting, and one push may stand for several notices.
    badgeCount: inbox.unread,
  };

  return {
    send: true,
    digest,
    ...(sendBedtime ? { bedtime: { night, timezone: tz } } : {}),
    notices: plan.notices,
    payload: base,
    nextLog: foldLog(log, plan.notices, at, today, digest),
  };
}

/**
 * Record a delivery.
 *
 * Two clocks, on purpose, and mixing them up is how the per-subject cooldown
 * broke: `lastSentAt` is the **true instant**, because the minimum-gap check is a
 * duration; every date field is the **user's local day**, because those are
 * compared against the user's calendar. Using UTC for the dates — as this
 * originally did — meant that whenever the server and the user disagreed about
 * what day it was, the daily gates silently stopped applying and the same notice
 * could be pushed twice.
 */
export function foldLog(
  log: Partial<DeliveryLog> | null | undefined,
  notices: { dedupeKey: string }[],
  at: Date,
  today: string,
  digest: boolean,
): DeliveryLog {
  // The same fold the browser uses, given the user's day rather than the
  // server's. `at` is a true instant, so `lastSentAt` stays one.
  return recordDelivery(log, notices, at, digest, today);
}

/** Splits a list into runs of at most `size`, in order. */
export function chunk<T>(list: readonly T[], size: number): T[][] {
  const n = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

/**
 * Runs `fn` over every item with at most `limit` in flight, and returns the
 * results in the items' order. A push service answers in a few hundred
 * milliseconds; one at a time, a few hundred devices would outlast the
 * function's time limit, and doing them all at once would open hundreds of
 * connections. `fn` is expected to handle its own errors.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, Math.floor(limit)), items.length) }, worker));
  return results;
}

/** Group flat subscription rows by their owner. */
export function groupByUser<T extends { user_id: string }>(
  rows: T[],
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const list = out.get(row.user_id);
    if (list) list.push(row);
    else out.set(row.user_id, [row]);
  }
  return out;
}

/**
 * Whether a failed send means the device is gone for good.
 *
 * 404 and 410 are the push service saying the endpoint no longer exists — the
 * app was uninstalled, or the browser rotated it. Anything else (a timeout, a
 * 429, a 500) is transient and the row must be kept, or one bad afternoon would
 * quietly unsubscribe everybody.
 */
export function isGoneForever(statusCode: number | undefined): boolean {
  return statusCode === 404 || statusCode === 410;
}
