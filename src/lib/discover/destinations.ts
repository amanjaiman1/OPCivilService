import type { FeatureKey } from "../features";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — where a "Use it yourself" button may go
   Every place a release can send someone is listed here, by id. A
   manifest names the id; it never holds a URL. So a release can't
   link off the site, to a page that doesn't exist, or to a page the
   viewer can't open: tests/discover-manifest.test.ts checks that each
   path below is a real page in src/app and that each query or anchor
   is one the page actually reads.

   `app` destinations are pages of the signed-in app (or the demo,
   which is the same app on the sample account). `public` ones are
   pages of the public website, the only ones /whats-new may link to.
   ════════════════════════════════════════════════════════════════ */

export interface Destination {
  /** Same-site path, with an optional query or anchor the page reads. */
  href: string;
  audience: "app" | "public";
  /** The product feature the page belongs to, for access (lib/features.ts). */
  feature?: FeatureKey;
  /** What the button leads to, for its accessible description. */
  describes: string;
}

export const DESTINATIONS = {
  home: { href: "/dashboard", audience: "app", feature: "dashboard", describes: "Home" },
  journal: { href: "/journal", audience: "app", feature: "journal", describes: "Daily Journal" },
  goals: { href: "/goals", audience: "app", feature: "goals", describes: "Short Term Goals" },
  "goals-new": { href: "/goals?new=1", audience: "app", feature: "goals", describes: "a new goal in Short Term Goals" },
  habits: { href: "/habits", audience: "app", feature: "habits", describes: "My Habits" },
  "habits-new": { href: "/habits?new=1", audience: "app", feature: "habits", describes: "a new habit in My Habits" },
  health: { href: "/wellbeing", audience: "app", feature: "life", describes: "My Health" },
  roadmap: { href: "/roadmap", audience: "app", feature: "roadmap", describes: "Roadmap" },
  revision: { href: "/revision", audience: "app", feature: "revision", describes: "Revision" },
  mocks: { href: "/mocks", audience: "app", feature: "mocks", describes: "Mock Analytics" },
  mistakes: { href: "/mistakes", audience: "app", feature: "mistakes", describes: "Mistake Tracker" },
  "current-affairs": { href: "/current-affairs", audience: "app", feature: "currentAffairs", describes: "Current Affairs" },
  diary: { href: "/diary", audience: "app", feature: "diary", describes: "Personal Diary" },
  "diary-new": { href: "/diary?new=1", audience: "app", feature: "diary", describes: "a new entry in your Personal Diary" },
  announcements: { href: "/announcements", audience: "app", feature: "announcements", describes: "Announcements" },
  settings: { href: "/settings", audience: "app", feature: "settings", describes: "Settings" },
  "settings-appearance": { href: "/settings#appearance", audience: "app", feature: "settings", describes: "Appearance in Settings" },
  "settings-walkthroughs": { href: "/settings#walkthroughs", audience: "app", feature: "settings", describes: "the walkthrough library in Settings" },
  "public-home": { href: "/", audience: "public", describes: "the DoOrDie home page" },
  "negative-marking-calculator": { href: "/resources/upsc-negative-marking-calculator", audience: "public", describes: "the UPSC negative marking calculator" },
  "mock-test-tracker": { href: "/upsc-mock-test-tracker", audience: "public", describes: "the UPSC mock test tracker page" },
  "mistake-notebook-guide": { href: "/blog/upsc-mistake-notebook", audience: "public", describes: "the mistake notebook guide" },
  "public-resources": { href: "/resources", audience: "public", describes: "the free preparation tools" },
  creator: { href: "/creator", audience: "public", describes: "the creator page" },
  "privacy-analytics": { href: "/privacy-policy#analytics", audience: "public", describes: "how analytics consent works" },
  demo: { href: "/demo", audience: "public", describes: "the interactive demo" },
} as const satisfies Record<string, Destination>;

export type DestinationId = keyof typeof DESTINATIONS;

export function isDestinationId(value: unknown): value is DestinationId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(DESTINATIONS, value);
}

export function destination(id: DestinationId): Destination {
  return DESTINATIONS[id];
}

/**
 * Whether an href is a same-site path and nothing else: one leading
 * slash, no scheme, no host, no backslash, no control characters. A
 * second guard behind the allowlist, for anything that renders an href.
 */
export function isSameSitePath(href: string): boolean {
  return /^\/(?![/\\])[^\s\\<>"'`]*$/.test(href) && !/[\u0000-\u001f\u007f]/.test(href) && href.length <= 200;
}
