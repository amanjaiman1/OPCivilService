/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS: ORDERS AND FILTERS (Project PULSE)
   What the Users list can be asked for: an order, and four groups of
   filters (activity, account status, role, when the account joined)
   that each narrow on their own and combine with the others. Shared by
   the page, which offers them, the Admin API, which checks them
   (lib/platform/validate.ts), and the tests. The database checks the
   same lists again in platform_admin_users_page()
   (supabase/migrations/20261229120000_admin_users_activity.sql), where
   all of it applies to every account before a page is cut.

   "Last active" is the last moment the app was known to be on screen,
   by the database's clock (the presence migration). Never the sign-up,
   the last sign-in or the account being enabled.
   ════════════════════════════════════════════════════════════════ */

export const USER_SORTS = ["active", "inactive", "newest", "oldest", "email", "email_desc"] as const;
export type UserSort = (typeof USER_SORTS)[number];
export const USER_SORT_LABEL: Record<UserSort, string> = {
  active: "Last active first",
  inactive: "Least recently active",
  newest: "Newest accounts",
  oldest: "Oldest accounts",
  email: "Email A–Z",
  email_desc: "Email Z–A",
};

export const USER_ACTIVITY = ["all", "online", "24h", "7d", "30d", "inactive_7d", "inactive_30d", "none"] as const;
export type UserActivity = (typeof USER_ACTIVITY)[number];
export const USER_ACTIVITY_LABEL: Record<UserActivity, string> = {
  all: "All users",
  online: "Online now",
  "24h": "Active in the last 24 hours",
  "7d": "Active in the last 7 days",
  "30d": "Active in the last 30 days",
  inactive_7d: "Inactive for 7+ days",
  inactive_30d: "Inactive for 30+ days",
  none: "No recorded activity",
};

export const USER_STATUS = ["all", "enabled", "suspended", "confirmed", "unconfirmed"] as const;
export type UserStatus = (typeof USER_STATUS)[number];
export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  all: "All",
  enabled: "Enabled",
  suspended: "Suspended",
  confirmed: "Email confirmed",
  unconfirmed: "Email unconfirmed",
};

export const USER_ROLE_FILTER = ["all", "student", "staff", "super_admin", "admin", "moderator"] as const;
export type UserRoleFilter = (typeof USER_ROLE_FILTER)[number];
export const USER_ROLE_FILTER_LABEL: Record<UserRoleFilter, string> = {
  all: "All roles",
  student: "Students (no role)",
  staff: "Staff (any role)",
  super_admin: "Super Admin",
  admin: "Admin",
  moderator: "Moderator",
};

export const USER_JOINED = ["any", "7d", "30d", "range"] as const;
export type UserJoined = (typeof USER_JOINED)[number];
export const USER_JOINED_LABEL: Record<UserJoined, string> = {
  any: "Any time",
  "7d": "Joined in the last 7 days",
  "30d": "Joined in the last 30 days",
  range: "Custom date range",
};

/**
 * The previous version's single filter. Links still use it (the Overview's
 * "New accounts" is `?filter=recent`), so it keeps working: each value now
 * stands for one option of one group.
 */
export const LEGACY_USER_FILTERS = ["all", "suspended", "unconfirmed", "staff", "recent"] as const;
export type LegacyUserFilter = (typeof LEGACY_USER_FILTERS)[number];
export const LEGACY_FILTER_MEANS: Record<Exclude<LegacyUserFilter, "all">, Partial<Pick<UserView, "status" | "role" | "joined">>> = {
  suspended: { status: "suspended" },
  unconfirmed: { status: "unconfirmed" },
  staff: { role: "staff" },
  recent: { joined: "30d" },
};

/** What the page shows: the search, the filters (dates as the admin typed them, on this device's calendar) and the order. */
export interface UserView {
  q: string;
  activity: UserActivity;
  status: UserStatus;
  role: UserRoleFilter;
  joined: UserJoined;
  /** "2026-11-01", the first day of a custom range, or "". */
  from: string;
  /** "2026-11-30", the last day of a custom range (included), or "". */
  to: string;
  sort: UserSort;
}

/** What opening Users shows: everyone, last active first. */
export const DEFAULT_VIEW: UserView = { q: "", activity: "all", status: "all", role: "all", joined: "any", from: "", to: "", sort: "active" };

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A "yyyy-mm-dd" that is a real day, or null. */
export function validDay(v: unknown): string | null {
  const m = typeof v === "string" ? DAY.exec(v) : null;
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? (v as string) : null;
}

/** The moment a day begins on this device's calendar, `days` later, as an ISO instant. */
export function dayStart(day: string, days = 0): string {
  const m = DAY.exec(day);
  if (!m) throw new Error(`Not a day: ${day}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days).toISOString();
}

/** Why a custom range can't be used yet, or null when it can. */
export function rangeProblem(view: Pick<UserView, "joined" | "from" | "to">): string | null {
  if (view.joined !== "range") return null;
  if (!view.from && !view.to) return "Choose a first day, a last day or both.";
  if ((view.from && !validDay(view.from)) || (view.to && !validDay(view.to))) return "Enter real dates.";
  if (view.from && view.to && view.from > view.to) return "The first day has to come before the last.";
  return null;
}

/**
 * A page address (`/admin/users?activity=online`) as the view it stands for.
 * Lenient: anything it doesn't recognise is left at the default, so an old or
 * mistyped link still opens Users. The legacy `filter` sets its own group.
 */
export function viewFromParams(params: URLSearchParams): UserView {
  const view: UserView = { ...DEFAULT_VIEW };
  const legacy = params.get("filter");
  if (isOneOf(LEGACY_USER_FILTERS, legacy) && legacy !== "all") Object.assign(view, LEGACY_FILTER_MEANS[legacy]);
  const q = params.get("q");
  if (q) view.q = q.trim().slice(0, 200);
  const activity = params.get("activity");
  if (isOneOf(USER_ACTIVITY, activity)) view.activity = activity;
  const status = params.get("status");
  if (isOneOf(USER_STATUS, status)) view.status = status;
  const role = params.get("role");
  if (isOneOf(USER_ROLE_FILTER, role)) view.role = role;
  const joined = params.get("joined");
  if (isOneOf(USER_JOINED, joined)) view.joined = joined;
  if (view.joined === "range") {
    view.from = validDay(params.get("from")) ?? "";
    view.to = validDay(params.get("to")) ?? "";
    if (rangeProblem(view)) Object.assign(view, { joined: "any", from: "", to: "" });
  }
  const sort = params.get("sort");
  if (isOneOf(USER_SORTS, sort)) view.sort = sort;
  return view;
}

/** The view as the page's own address: only what differs from opening Users. */
export function viewToParams(view: UserView): URLSearchParams {
  const p = new URLSearchParams();
  if (view.q) p.set("q", view.q);
  if (view.activity !== "all") p.set("activity", view.activity);
  if (view.status !== "all") p.set("status", view.status);
  if (view.role !== "all") p.set("role", view.role);
  if (view.joined !== "any" && !rangeProblem(view)) {
    p.set("joined", view.joined);
    if (view.joined === "range") {
      if (view.from) p.set("from", view.from);
      if (view.to) p.set("to", view.to);
    }
  }
  if (view.sort !== "active") p.set("sort", view.sort);
  return p;
}

/**
 * The Admin API address for one page of the view: `users?activity=online&limit=25&offset=0`.
 * A custom range goes as the instants its days begin and end on this device's calendar,
 * the last day included. A range not ready yet (no dates, or the wrong way round) is left out.
 */
export function usersApiPath(view: UserView, offset: number, limit: number): string {
  const p = new URLSearchParams();
  if (view.q) p.set("q", view.q);
  if (view.activity !== "all") p.set("activity", view.activity);
  if (view.status !== "all") p.set("status", view.status);
  if (view.role !== "all") p.set("role", view.role);
  if (view.joined !== "any" && !rangeProblem(view)) {
    p.set("joined", view.joined);
    if (view.joined === "range") {
      if (view.from) p.set("joinedAfter", dayStart(view.from));
      if (view.to) p.set("joinedBefore", dayStart(view.to, 1));
    }
  }
  if (view.sort !== "active") p.set("sort", view.sort);
  p.set("limit", String(limit));
  p.set("offset", String(offset));
  return `users?${p}`;
}

export type FilterGroup = "activity" | "status" | "role" | "joined";

const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const fullDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "1 Nov – 30 Nov 2026", "From 1 Nov 2026", "Until 30 Nov 2026". */
export function rangeLabel(from: string, to: string): string {
  const d = (day: string) => new Date(dayStart(day));
  if (from && to) {
    const a = d(from);
    const b = d(to);
    return `${(a.getFullYear() === b.getFullYear() ? shortDay : fullDay).format(a)} – ${fullDay.format(b)}`;
  }
  return from ? `From ${fullDay.format(d(from))}` : `Until ${fullDay.format(d(to))}`;
}

/** The filters in use, one chip each, in the panel's order. The search and the order aren't filters. */
export function activeFilters(view: UserView): { group: FilterGroup; label: string }[] {
  const out: { group: FilterGroup; label: string }[] = [];
  if (view.activity !== "all") out.push({ group: "activity", label: USER_ACTIVITY_LABEL[view.activity] });
  if (view.status !== "all") out.push({ group: "status", label: USER_STATUS_LABEL[view.status] });
  if (view.role !== "all") out.push({ group: "role", label: `Role: ${USER_ROLE_FILTER_LABEL[view.role]}` });
  if (view.joined !== "any" && !rangeProblem(view)) {
    out.push({ group: "joined", label: view.joined === "range" ? `Joined ${rangeLabel(view.from, view.to)}` : USER_JOINED_LABEL[view.joined] });
  }
  return out;
}

/** What the previous version's list can filter by, for the fallback: everything else needs the activity migration. */
export const FALLBACK_FILTERS: Record<FilterGroup, readonly string[]> = {
  activity: ["all"],
  status: ["all", "suspended", "unconfirmed"],
  role: ["all", "staff"],
  joined: ["any", "30d"],
};

/** The view with one group changed. In the fallback, the others go back to "all": one filter at a time. */
export function pickFilter(view: UserView, group: FilterGroup, value: string, fallback: boolean): UserView {
  const base: UserView = fallback ? { ...DEFAULT_VIEW, q: view.q, sort: view.sort } : view;
  if (group === "joined") return { ...base, joined: value as UserJoined, from: value === "range" ? view.from : "", to: value === "range" ? view.to : "" };
  return { ...base, [group]: value };
}

/** The view with one group back at "all". */
export function withoutFilter(view: UserView, group: FilterGroup): UserView {
  if (group === "joined") return { ...view, joined: "any", from: "", to: "" };
  return { ...view, [group]: "all" };
}

export const isDefaultView = (view: UserView) => viewToParams(view).toString() === "";

/* ── when, in words ───────────────────────────────────────────── */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const dayDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const yearDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Whole calendar days from `a` to `b` on this device's calendar. */
function calendarDays(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((end - start) / (24 * HOUR));
}

/**
 * How long ago, as a person would say it: "Just now", "4 minutes ago",
 * "2 hours ago", "Yesterday", "3 days ago", then the date ("12 Nov",
 * "12 Nov 2025"). `now` is the database's time as this device reckons it,
 * so a fast or slow clock here doesn't age anyone.
 */
export function agoLabel(at: string | number, now: number): string {
  const t = typeof at === "number" ? at : Date.parse(at);
  if (!Number.isFinite(t)) return "";
  const diff = Math.max(0, now - t);
  if (diff < 45_000) return "Just now";
  if (diff < HOUR) {
    const m = Math.max(1, Math.round(diff / MINUTE));
    return m === 60 ? "1 hour ago" : `${m} ${m === 1 ? "minute" : "minutes"} ago`;
  }
  const then = new Date(t);
  const today = new Date(now);
  const days = calendarDays(then, today);
  if (diff < 6 * HOUR || days === 0) {
    const h = Math.max(1, Math.floor(diff / HOUR));
    return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  }
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return (then.getFullYear() === today.getFullYear() ? dayDate : yearDate).format(then);
}
