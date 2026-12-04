/* ════════════════════════════════════════════════════════════════
   WHAT A CAMPAIGN'S BUTTONS MAY DO
   A fixed registry: every button is one of these kinds, with a label
   and, for a few, a destination that is checked here, again in the
   database, and once more when the button is drawn. Nothing an
   administrator types is ever run.

   Each kind resolves to a plan (close, go to a page, open an overlay,
   open a link in a new tab, send the answers). The web app and the
   native app each carry out plans their own way; the plan is the
   contract between them (docs/popup-studio/NATIVE_INTEGRATION.md).
   ════════════════════════════════════════════════════════════════ */

import { FEATURES, type FeatureKey } from "@/lib/features";
import { isSafeExternalUrl, normaliseLink } from "./links";
import { ACTION_KINDS, type ActionKind, type PopupAction, type PopupDefinition, type StudentAct } from "./types";

/**
 * Project DISCOVER's workspace (/discover), a page a button may open only
 * where Discover exists (src/lib/discover/mode.ts): in production only
 * once it is set to live. Read inline, so the build replaces it.
 */
const DISCOVER_ON = process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live";

/** A page a button may open that isn't a product feature of its own. */
export type NavExtra = "discover";
export type NavTarget = FeatureKey | NavExtra;

/** The app's pages a button may open, by feature key (and Discover, where it exists). */
export const NAV_TARGETS: Partial<Record<NavTarget, { href: string; label: string }>> = {
  ...(DISCOVER_ON ? { discover: { href: "/discover", label: "What's new (Discover)" } } : {}),
  dashboard: { href: "/dashboard", label: "Home" },
  roadmap: { href: "/roadmap", label: FEATURES.roadmap.label },
  goals: { href: "/goals", label: FEATURES.goals.label },
  habits: { href: "/habits", label: FEATURES.habits.label },
  life: { href: "/wellbeing", label: FEATURES.life.label },
  journal: { href: "/journal", label: FEATURES.journal.label },
  mocks: { href: "/mocks", label: FEATURES.mocks.label },
  mistakes: { href: "/mistakes", label: FEATURES.mistakes.label },
  currentAffairs: { href: "/current-affairs", label: FEATURES.currentAffairs.label },
  revision: { href: "/revision", label: FEATURES.revision.label },
  coach: { href: "/coach", label: FEATURES.coach.label },
  subjects: { href: "/subjects", label: FEATURES.subjects.label },
  library: { href: "/books", label: FEATURES.library.label },
  heatmap: { href: "/heatmap", label: FEATURES.heatmap.label },
  knowledgeGraph: { href: "/knowledge-graph", label: FEATURES.knowledgeGraph.label },
  performanceReview: { href: "/performance-review", label: FEATURES.performanceReview.label },
  diary: { href: "/diary", label: FEATURES.diary.label },
  announcements: { href: "/announcements", label: FEATURES.announcements.label },
  settings: { href: "/settings", label: FEATURES.settings.label },
};

export const isNavTarget = (v: unknown): v is NavTarget => typeof v === "string" && Object.prototype.hasOwnProperty.call(NAV_TARGETS, v);

type TargetKind = "feature" | "announcement" | "changelog" | "url" | null;

export interface ActionMeta {
  label: string;
  /** What it does, in the editor's words. */
  description: string;
  target: TargetKind;
  /** The label a new button of this kind starts with. */
  defaultLabel: string;
  /** Ends the presentation. */
  closes: boolean;
  /** Only for campaigns with a video, or with a question. */
  needs?: "video" | "questions";
}

export const ACTIONS: Record<ActionKind, ActionMeta> = {
  acknowledge: { label: "Got it", description: "Records that the student read it, and closes.", target: null, defaultLabel: "Got it", closes: true },
  close: { label: "Close", description: "Closes it. It comes back only if its delivery mode brings it back.", target: null, defaultLabel: "Close", closes: true },
  navigate: { label: "Open a page of the app", description: "Closes it and opens the page.", target: "feature", defaultLabel: "Take a look", closes: true },
  open_appearance: { label: "Open Appearance", description: "Closes it and opens Appearance (themes and transparency).", target: null, defaultLabel: "Open Appearance", closes: true },
  open_capture: { label: "Open Daily Capture", description: "Closes it and opens Daily Capture.", target: null, defaultLabel: "Log today", closes: true },
  open_help: { label: "Open Help & feedback", description: "Closes it and opens Help & feedback.", target: null, defaultLabel: "Tell us", closes: true },
  open_announcement: { label: "Open an announcement", description: "Closes it and opens the announcement on the Announcements page.", target: "announcement", defaultLabel: "Read more", closes: true },
  open_changelog: { label: "Open a changelog entry", description: "Opens the entry on the public changelog in a new tab.", target: "changelog", defaultLabel: "What changed", closes: true },
  external: { label: "Open a website", description: "Opens an https:// address in a new tab.", target: "url", defaultLabel: "Learn more", closes: true },
  youtube: { label: "Watch on YouTube", description: "Opens the campaign's video on YouTube in a new tab.", target: null, defaultLabel: "Watch on YouTube", closes: false, needs: "video" },
  submit: { label: "Send the answers", description: "Sends the answers to the campaign's poll and questions.", target: null, defaultLabel: "Send", closes: false, needs: "questions" },
  remind_later: { label: "Remind me later", description: "Shows it again after the campaign's snooze time.", target: null, defaultLabel: "Remind me later", closes: true },
  remind_tomorrow: { label: "Remind me tomorrow", description: "Shows it again on the student's next day.", target: null, defaultLabel: "Remind me tomorrow", closes: true },
  watch_later: { label: "Watch later", description: "Shows the video campaign again tomorrow.", target: null, defaultLabel: "Watch later", closes: true, needs: "video" },
  dismiss_forever: { label: "Don't show again", description: "Never shows this campaign to the student again.", target: null, defaultLabel: "Don't show again", closes: true },
};

export const isActionKind = (v: unknown): v is ActionKind => typeof v === "string" && (ACTION_KINDS as readonly string[]).includes(v);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export type ActionParse = { ok: true; value: PopupAction } | { ok: false; error: string };

/**
 * A button as the Admin API accepts it. A draft may leave the label or the
 * destination empty for now; a campaign being published may not. A
 * destination is never accepted in a form that could be unsafe.
 */
export function parseAction(input: unknown, opts: { draft?: boolean } = {}): ActionParse {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Unreadable button." };
  const b = input as Record<string, unknown>;
  if (!isActionKind(b.kind)) return { ok: false, error: "Unknown button action." };
  const meta = ACTIONS[b.kind];
  const label = typeof b.label === "string" ? b.label.replace(/\s+/g, " ").trim() : "";
  if (label.length > 32) return { ok: false, error: "Keep button labels to 32 characters." };
  if (!label && !opts.draft) return { ok: false, error: `Give the "${meta.label}" button a label.` };
  let target: string | null = null;
  const raw = typeof b.target === "string" ? b.target.trim() : "";
  if (meta.target && raw) {
    if (meta.target === "feature" && !isNavTarget(raw)) return { ok: false, error: "Choose the page it opens." };
    if (meta.target === "announcement" && !UUID.test(raw)) return { ok: false, error: "Choose the announcement it opens." };
    if (meta.target === "changelog" && !SLUG.test(raw)) return { ok: false, error: "Choose the changelog entry it opens." };
    if (meta.target === "url") {
      const url = normaliseLink(raw);
      if (!isSafeExternalUrl(url)) return { ok: false, error: "Links must be https:// addresses, like https://example.com/page." };
      target = url;
    } else {
      target = raw;
    }
  }
  if (meta.target && !target && !opts.draft) {
    return { ok: false, error: meta.target === "url" ? "Add the address the button opens." : `Choose what "${label || meta.label}" opens.` };
  }
  return { ok: true, value: { kind: b.kind, label, target } };
}

/** Why a button can't work in this campaign, or null. */
export function actionFitProblem(action: PopupAction, def: Pick<PopupDefinition, "content">): string | null {
  const meta = ACTIONS[action.kind];
  if (meta.needs === "video" && def.content.media?.kind !== "youtube") return `"${action.label || meta.label}" needs a YouTube video in the campaign.`;
  if (meta.needs === "questions" && !def.content.blocks.some((b) => b.type === "poll" || b.type === "rating")) {
    return `"${action.label || meta.label}" needs a poll or a question to send.`;
  }
  return null;
}

/** What pressing a button means, on any platform. */
export type ActionPlan =
  | { type: "close"; act: StudentAct }
  | { type: "route"; href: string; feature: NavTarget | null }
  | { type: "overlay"; overlay: "appearance" | "capture" | "help" }
  | { type: "link"; href: string; act: StudentAct | null }
  | { type: "submit" }
  | { type: "unavailable" };

export interface PlanContext {
  /** The campaign's video, for "Watch on YouTube". */
  videoUrl: string | null;
  /** Whether the account may open a feature (lib/features.ts). */
  canOpen: (feature: FeatureKey) => boolean;
  /** Whether Help & feedback is offered here. */
  helpAvailable: boolean;
  captureAvailable: boolean;
  /** Whether a published release is there to explore (/discover). Off unless the app says so. */
  discoverAvailable?: boolean;
}

/** Turns a button into a plan, or "unavailable" when it can't work here (it isn't drawn then). */
export function planAction(action: PopupAction, ctx: PlanContext): ActionPlan {
  switch (action.kind) {
    case "acknowledge":
      return { type: "close", act: "acknowledge" };
    case "close":
      return { type: "close", act: "close" };
    case "remind_later":
    case "remind_tomorrow":
    case "watch_later":
    case "dismiss_forever":
      return { type: "close", act: action.kind };
    case "navigate": {
      if (!isNavTarget(action.target)) return { type: "unavailable" };
      const t = NAV_TARGETS[action.target];
      if (action.target === "discover") return t && ctx.discoverAvailable ? { type: "route", href: t.href, feature: "discover" } : { type: "unavailable" };
      return t && ctx.canOpen(action.target) ? { type: "route", href: t.href, feature: action.target } : { type: "unavailable" };
    }
    case "open_announcement":
      return action.target && UUID.test(action.target) && ctx.canOpen("announcements")
        ? { type: "route", href: `/announcements#${action.target}`, feature: "announcements" }
        : { type: "unavailable" };
    case "open_appearance":
      return { type: "overlay", overlay: "appearance" };
    case "open_capture":
      return ctx.captureAvailable ? { type: "overlay", overlay: "capture" } : { type: "unavailable" };
    case "open_help":
      return ctx.helpAvailable ? { type: "overlay", overlay: "help" } : { type: "unavailable" };
    case "open_changelog":
      return action.target && SLUG.test(action.target) ? { type: "link", href: `/changelog/${action.target}`, act: null } : { type: "unavailable" };
    case "external":
      return action.target && isSafeExternalUrl(action.target) ? { type: "link", href: action.target, act: null } : { type: "unavailable" };
    case "youtube":
      return ctx.videoUrl ? { type: "link", href: ctx.videoUrl, act: "video_external" } : { type: "unavailable" };
    case "submit":
      return { type: "submit" };
  }
}

/** The dismissal options as the actions they are. */
export const DISMISS_ACTION = {
  got_it: "acknowledge",
  remind_later: "remind_later",
  remind_tomorrow: "remind_tomorrow",
  watch_later: "watch_later",
  dismiss_forever: "dismiss_forever",
} as const satisfies Record<string, ActionKind>;
