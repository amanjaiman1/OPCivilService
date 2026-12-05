/* ════════════════════════════════════════════════════════════════
   SIGNAL CORE — the event model
   One shape for everything DoOrDie tells a student: a reminder worked
   out from their records, an acknowledgement, a message from the team,
   a notice about their account, a test, a finished Focus timer.

   Every event has a stable identity (`key`). For a preparation notice it
   is the rules engine's own notice id ("revision-overdue:2026-12-04"),
   so the same notice is recognisable on the server, in a push, in the
   service worker, in the notification centre and on every device of the
   account. Read state keyed on it survives every recomputation.

   Pure: no browser, no server, no clock.
   ════════════════════════════════════════════════════════════════ */

import { CATEGORY_LABEL, type Category, type Notice, type Priority, type RuleId } from "../notifications";

export type SignalKind = "reminder" | "acknowledgement" | "announcement" | "account" | "test" | "timer";
export type SignalSource = "rules" | "admin" | "system" | "focus" | "test" | "echo";
/** The rules engine's categories, plus the team's updates and the account itself. */
export type SignalCategory = Category | "updates" | "account" | "focus" | "test";
/** Where an event reached the student: a push to a device, a banner in the open app, or a notification the open page showed. */
export type Channel = "push" | "banner" | "page";

export const SIGNAL_CATEGORY_LABEL: Record<SignalCategory, string> = {
  ...CATEGORY_LABEL,
  updates: "Updates",
  account: "Account",
  focus: "Focus",
  test: "Test",
};

export interface SignalEvent {
  /** Stable identity, unique per account. */
  key: string;
  kind: SignalKind;
  source: SignalSource;
  category: SignalCategory;
  priority: Priority;
  ruleId?: RuleId;
  title: string;
  body: string;
  /** The words on its button ("Log today"). */
  actionLabel: string;
  /** Somewhere inside the app, always (`safeHref`). */
  href: string;
  /** The rule and its subject, without the day: "have I already interrupted them about this?" */
  dedupeKey: string;
  /** Counts toward the day's interruption budget. Tests, timers, account notices and acknowledgements don't. */
  routine: boolean;
}

/**
 * Where a notification may take someone: the app's own pages, and nowhere
 * else. A push arrives from the network and an admin types a destination,
 * so both are checked against this list rather than trusted. `/dashboard`
 * when anything is off.
 */
export const APP_DESTINATIONS = [
  "/dashboard",
  "/journal",
  "/revision",
  "/mistakes",
  "/goals",
  "/habits",
  "/roadmap",
  "/wellbeing",
  "/mocks",
  "/subjects",
  "/books",
  "/current-affairs",
  "/diary",
  "/performance-review",
  "/coach",
  "/heatmap",
  "/knowledge-graph",
  "/announcements",
  "/discover",
  "/settings",
] as const;

const SAFE_ORIGIN = "https://signal.invalid";

export function safeHref(href: unknown, fallback = "/dashboard"): string {
  if (typeof href !== "string") return fallback;
  const value = href.trim();
  // A path on this site only: `//host` is another origin, and a backslash or a
  // control character is how a parser is talked into thinking otherwise.
  if (!value.startsWith("/") || value.startsWith("//") || value.length > 300) return fallback;
  if (/[\\\u0000-\u001f\u007f\s]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, SAFE_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== SAFE_ORIGIN) return fallback;
  const path = url.pathname;
  if (!APP_DESTINATIONS.some((p) => path === p || path.startsWith(`${p}/`))) return fallback;
  return `${path}${url.search}${url.hash}`;
}

/** Identity format: what an event key may contain. The same check runs in SQL. */
export const EVENT_KEY = /^[A-Za-z0-9][A-Za-z0-9:._@+#/-]{0,199}$/;

export const isEventKey = (v: unknown): v is string => typeof v === "string" && EVENT_KEY.test(v);

/** A notice from the rules engine, as an event. */
export function fromNotice(notice: Notice): SignalEvent {
  const acknowledgement = notice.kind === "acknowledgement";
  return {
    key: notice.id,
    kind: acknowledgement ? "acknowledgement" : "reminder",
    source: "rules",
    category: notice.category,
    priority: notice.priority,
    ruleId: notice.ruleId,
    title: notice.title,
    body: notice.body,
    actionLabel: notice.cta,
    href: safeHref(notice.href),
    dedupeKey: notice.dedupeKey,
    routine: !acknowledgement,
  };
}

/** Categories whose details never go on a lock screen, whatever the setting: health and the diary. */
const ALWAYS_DISCREET = new Set<SignalCategory>(["life"]);
const ALWAYS_DISCREET_RULES = new Set<RuleId>(["reflection-gap", "sleep-debt"]);

/**
 * What a device shows on a lock screen, where anyone nearby may read it.
 *
 * By default it says what kind of thing is waiting and, where a count is
 * all it is, how many: never a goal's or a habit's name, nothing from the
 * diary, and no health figures. With details switched on (Settings →
 * Notifications) it shows the notice's own words, except for health and the
 * diary, which stay discreet always. The app shows everything once opened.
 */
export function lockScreenText(notice: Pick<Notice, "ruleId" | "category" | "title" | "body" | "count">, details: boolean): { title: string; body: string } {
  if (details && !ALWAYS_DISCREET.has(notice.category) && !ALWAYS_DISCREET_RULES.has(notice.ruleId)) {
    return { title: notice.title, body: notice.body };
  }
  const n = typeof notice.count === "number" && Number.isFinite(notice.count) ? notice.count : null;
  const many = (one: string, several: string) => (n === null || n === 1 ? one : several.replace("#", String(n)));
  switch (notice.ruleId) {
    case "revision-overdue":
      return { title: "Revision", body: many("A revision is past its date.", "# revisions are past their date.") };
    case "revision-due-today":
      return { title: "Revision", body: many("A revision is due today.", "# revisions are due today.") };
    case "mistakes-due":
      return { title: "Mistake Tracker", body: many("A mistake is ready for a recall check.", "# mistakes are ready for a recall check.") };
    case "first-study-entry":
      return { title: "Daily Journal", body: "Log your first study session when you're ready." };
    case "journal-unlogged":
      return { title: "Daily Journal", body: "Today isn't logged yet." };
    case "journal-streak-risk":
      return { title: "Daily Journal", body: "Log any study today to keep your streak going." };
    case "habits-pending":
      return { title: "My Habits", body: many("A habit is still open today.", "# habits are still open today.") };
    case "habit-reminder":
      return { title: "My Habits", body: "A habit reminder you set is due now." };
    case "goal-deadline":
      return { title: "Short Term Goals", body: "A goal's deadline is close." };
    case "goal-at-risk":
      return { title: "Short Term Goals", body: "A goal could use some attention." };
    case "goal-ready":
      return { title: "Short Term Goals", body: "A goal has met its target and can be closed." };
    case "roadmap-due-today":
      return { title: "Roadmap", body: many("An activity is planned for today.", "# activities are planned for today.") };
    case "roadmap-overdue":
      return { title: "Roadmap", body: many("An activity is past its date.", "# activities are past their date.") };
    case "roadmap-milestone":
      return { title: "Roadmap", body: "A milestone is coming up." };
    case "mock-drought":
      return { title: "Mock Analytics", body: "It has been a while since your last mock." };
    case "review-unwritten":
      return { title: "Performance Review", body: "A review of your last week or month is waiting." };
    case "bedtime-reminder":
      return { title: "Ready to call it a day?", body: "Record your bedtime before you rest." };
    case "sleep-debt":
      return { title: "My Health", body: "A wellbeing check-in is waiting." };
    case "exam-countdown":
      return { title: "Exam countdown", body: n === null ? "A countdown milestone." : `${n} ${n === 1 ? "day" : "days"} to go.` };
    default:
      return { title: SIGNAL_CATEGORY_LABEL[notice.category as SignalCategory] ?? "DoOrDie", body: "Something is waiting for you in DoOrDie." };
  }
}
