/* ════════════════════════════════════════════════════════════════
   BUILT-IN TEMPLATES
   Eleven starting points, each an ordinary campaign definition: the same
   renderer, checks and delivery as everything else. The words are a
   first draft to replace, written as DoOrDie speaks. Dates (a countdown,
   a poll's close) are set from the moment the template is used.
   ════════════════════════════════════════════════════════════════ */

import type { DeliveryMode, PopupAudience, PopupDefinition, PopupDelivery, PopupPriority } from "./types";

export interface PopupTemplate {
  key: string;
  name: string;
  description: string;
  priority: PopupPriority;
  mode: DeliveryMode;
  delivery: PopupDelivery;
  audience: PopupAudience;
  /** A fresh definition, dated from `now`. */
  build: (now: Date) => PopupDefinition;
}

const days = (now: Date, n: number, hour = 9, minute = 30) => {
  const d = new Date(now.getTime() + n * 86_400_000);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const base = (over: {
  category: PopupDefinition["content"]["category"];
  headline: string;
  eyebrow?: string | null;
  subtitle?: string | null;
  media?: PopupDefinition["content"]["media"];
  blocks: PopupDefinition["content"]["blocks"];
  footer?: string | null;
  summary?: string | null;
  primary?: PopupDefinition["actions"]["primary"];
  secondary?: PopupDefinition["actions"]["secondary"];
  postVideo?: PopupDefinition["actions"]["postVideo"];
  options?: PopupDefinition["dismissal"]["options"];
  design: Partial<PopupDefinition["design"]>;
}): PopupDefinition => ({
  v: 1,
  content: {
    category: over.category,
    eyebrow: over.eyebrow ?? null,
    headline: over.headline,
    subtitle: over.subtitle ?? null,
    media: over.media ?? null,
    blocks: over.blocks,
    footer: over.footer ?? null,
    attribution: "The DoOrDie team",
    summary: over.summary ?? null,
  },
  actions: { primary: over.primary ?? null, secondary: over.secondary ?? null, postVideo: over.postVideo ?? null },
  dismissal: { options: over.options ?? ["remind_tomorrow", "dismiss_forever"], snoozeHours: 4 },
  design: {
    layout: "standard",
    radius: "lg",
    mediaPlacement: "top",
    align: "start",
    accent: "accent",
    animation: "rise",
    icon: null,
    banner: null,
    ...over.design,
  },
});

const everyone: PopupAudience = { type: "all" };

export const POPUP_TEMPLATES: readonly PopupTemplate[] = [
  {
    key: "feature_reveal",
    name: "Feature reveal",
    description: "Introduce something new, with an illustration or image and a button that opens it.",
    priority: "normal",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "feature",
        eyebrow: "New in DoOrDie",
        headline: "Revision now plans itself around your mocks",
        subtitle: "Topics you got wrong come back sooner.",
        media: { kind: "illustration", icon: "sparkles", tone: "accent" },
        blocks: [
          { id: "b1", type: "paragraph", text: "When you log a mock, the questions you missed now schedule their topics for revision." },
          { id: "b2", type: "list", ordered: false, items: ["Missed topics return within three days", "Strong topics wait longer", "Nothing changes for topics you add by hand"] },
        ],
        primary: { kind: "navigate", label: "Open Revision", target: "revision" },
        secondary: { kind: "remind_later", label: "Later", target: null },
        options: ["dismiss_forever"],
        design: { layout: "large", icon: "sparkles", banner: { text: "New", tone: "accent" } },
      }),
  },
  {
    key: "important_announcement",
    name: "Important announcement",
    description: "A change students should know about, with a link to the full announcement.",
    priority: "high",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "announcement",
        eyebrow: "From the team",
        headline: "A change to how your devices sync",
        blocks: [
          { id: "b1", type: "paragraph", text: "From today, a save that would remove a large part of your data waits for you to confirm it. Nothing you have is affected." },
          { id: "b2", type: "callout", tone: "info", title: "What to do", text: "Nothing. If a device asks you to confirm a save, read what it says before you choose." },
        ],
        primary: { kind: "acknowledge", label: "Got it", target: null },
        options: [],
        design: { icon: "megaphone", accent: "info" },
      }),
  },
  {
    key: "maintenance_notice",
    name: "Maintenance notice",
    description: "Planned downtime, with a countdown to when it starts.",
    priority: "high",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: (now) =>
      base({
        category: "maintenance",
        eyebrow: "Planned maintenance",
        headline: "DoOrDie will be offline for about 30 minutes",
        blocks: [
          { id: "b1", type: "countdown", label: "Maintenance starts in", target: days(now, 2, 23, 0), endedText: "Maintenance is under way." },
          { id: "b2", type: "paragraph", text: "Anything you log meanwhile stays on this device and syncs once we're back." },
        ],
        primary: { kind: "acknowledge", label: "Understood", target: null },
        options: [],
        design: { icon: "wrench", accent: "warning" },
      }),
  },
  {
    key: "welcome",
    name: "Welcome experience",
    description: "For new accounts in their first week: what to do first.",
    priority: "normal",
    mode: "welcome",
    delivery: { minAccountAgeDays: 0, maxAccountAgeDays: 7 },
    audience: everyone,
    build: () =>
      base({
        category: "welcome",
        eyebrow: "Welcome",
        headline: "Your chronicle starts today",
        subtitle: "Three things that make the rest of the app work for you.",
        media: { kind: "illustration", icon: "rocket", tone: "accent" },
        blocks: [
          {
            id: "b1",
            type: "list",
            ordered: true,
            items: ["Log today's study in Daily Capture", "Plan your year in the Roadmap", "Add a mock when you take one"],
          },
        ],
        primary: { kind: "open_capture", label: "Log today", target: null },
        secondary: { kind: "navigate", label: "Plan my year", target: "roadmap" },
        options: [],
        design: { layout: "large", icon: "rocket" },
      }),
  },
  {
    key: "feature_discovery",
    name: "Feature discovery",
    description: "Point students to something that already exists and may help them.",
    priority: "low",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "discovery",
        eyebrow: "Did you know?",
        headline: "Your mocks can show your weakest subjects",
        blocks: [{ id: "b1", type: "paragraph", text: "Mock Analytics compares every test you log, subject by subject, and shows where marks are lost." }],
        primary: { kind: "navigate", label: "Open Mock Analytics", target: "mocks" },
        options: ["remind_tomorrow", "dismiss_forever"],
        design: { layout: "compact", icon: "compass" },
      }),
  },
  {
    key: "student_survey",
    name: "Student survey",
    description: "A rating and one short question, with a clear note about who reads the answers.",
    priority: "low",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "survey",
        eyebrow: "Two quick questions",
        headline: "How is DoOrDie working for you?",
        blocks: [
          { id: "b1", type: "rating", question: "How useful has DoOrDie been this month?", scale: "stars", followUp: { prompt: "What would make it better?", maxLength: 280 } },
          {
            id: "b2",
            type: "poll",
            question: "What do you use most?",
            description: null,
            options: [
              { id: "o1", label: "Daily Journal" },
              { id: "o2", label: "Revision" },
              { id: "o3", label: "Mock Analytics" },
              { id: "o4", label: "Roadmap" },
            ],
            multiple: false,
            maxSelections: 1,
            closesAt: null,
            results: "never",
            allowChange: false,
          },
        ],
        footer: "Your answers are linked to your account, so each person counts once. Only the team reads them.",
        primary: { kind: "submit", label: "Send answers", target: null },
        options: ["remind_tomorrow", "dismiss_forever"],
        design: { icon: "star" },
      }),
  },
  {
    key: "community_poll",
    name: "Community poll",
    description: "Let students vote on what comes next, and show the results after they vote.",
    priority: "normal",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: (now) =>
      base({
        category: "poll",
        eyebrow: "Help decide",
        headline: "What should we build next?",
        blocks: [
          {
            id: "b1",
            type: "poll",
            question: "Pick up to two",
            description: null,
            options: [
              { id: "o1", label: "Answer-writing practice" },
              { id: "o2", label: "Flashcards for revision" },
              { id: "o3", label: "Study groups" },
              { id: "o4", label: "A Hindi interface" },
            ],
            multiple: true,
            maxSelections: 2,
            closesAt: days(now, 14, 23, 59),
            results: "after_vote",
            allowChange: true,
          },
        ],
        primary: { kind: "submit", label: "Vote", target: null },
        options: ["dismiss_forever"],
        design: { icon: "vote" },
      }),
  },
  {
    key: "celebration",
    name: "Celebration",
    description: "A milestone or a special occasion, kept short and warm.",
    priority: "low",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "celebration",
        eyebrow: "A milestone",
        headline: "Together you logged 10,000 hours this month",
        media: { kind: "illustration", icon: "party", tone: "positive" },
        blocks: [{ id: "b1", type: "paragraph", text: "Every one of those hours was someone showing up. Thank you for building DoOrDie with us." }],
        primary: { kind: "acknowledge", label: "Keep going", target: null },
        options: [],
        design: { layout: "celebration", accent: "positive", align: "center", animation: "scale" },
      }),
  },
  {
    key: "exam_reminder",
    name: "Exam reminder",
    description: "A countdown to an exam date, once a day, with a way into Revision.",
    priority: "normal",
    mode: "daily",
    delivery: {},
    audience: everyone,
    build: (now) =>
      base({
        category: "exam",
        eyebrow: "Exam reminder",
        headline: "Prelims is getting close",
        blocks: [
          { id: "b1", type: "countdown", label: "Prelims in", target: days(now, 60, 9, 30), endedText: "It's exam day. All the best." },
          { id: "b2", type: "paragraph", text: "A short revision session every day does more than a long one at the end." },
        ],
        primary: { kind: "navigate", label: "Open Revision", target: "revision" },
        options: ["remind_tomorrow", "dismiss_forever"],
        design: { icon: "calendar", accent: "warning" },
      }),
  },
  {
    key: "video_announcement",
    name: "Video announcement",
    description: "A YouTube video, played only when a student chooses, with a text summary and a button for afterwards.",
    priority: "normal",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "video",
        eyebrow: "Watch",
        headline: "See the new Roadmap in two minutes",
        media: {
          kind: "youtube",
          video: null,
          title: null,
          description: null,
          aspect: "auto",
          poster: "placeholder",
          posterMedia: null,
          fullscreen: true,
          externalLink: true,
          watchLater: true,
        },
        blocks: [],
        summary: "The Roadmap now shows your year, month and week together, and carries unfinished work forward when you ask.",
        primary: { kind: "navigate", label: "Open the Roadmap", target: "roadmap" },
        postVideo: { kind: "navigate", label: "Try it now", target: "roadmap" },
        options: ["watch_later", "dismiss_forever"],
        design: { layout: "video", icon: "video" },
      }),
  },
  {
    key: "minimal_notice",
    name: "Minimal notice",
    description: "One short message and one button.",
    priority: "normal",
    mode: "once",
    delivery: {},
    audience: everyone,
    build: () =>
      base({
        category: "notice",
        headline: "Sync is back to normal",
        blocks: [{ id: "b1", type: "paragraph", text: "Thanks for your patience this morning. Everything you logged is safe." }],
        primary: { kind: "acknowledge", label: "OK", target: null },
        options: [],
        design: { layout: "minimal", icon: null },
      }),
  },
];

/**
 * A release's announcement (Project DISCOVER). Not one of the starting points
 * above: Release Studio makes it from a published release (and links the two),
 * so the app can tell it apart and never show it to a student who has already
 * explored the release, or one who joined after it (lib/discover/summary.ts).
 * The campaign is then a draft in Popup Studio like any other, reviewed and
 * published there. The eyebrow is the release's own title.
 */
export const RELEASE_ANNOUNCEMENT_TEMPLATE: PopupTemplate & { key: "discover_release" } = {
  key: "discover_release",
  name: "What's new release",
  description: "Invites students to explore a published release in Discover, once, at the start of a visit.",
  priority: "normal",
  mode: "once",
  delivery: { interrupt: "next_opening" },
  audience: everyone,
  build: () => releaseAnnouncement("The Next Chapter"),
};

/** The words and look Release Studio may set for a release's announcement (Discover ONE). */
export interface ReleaseInvitationWords {
  eyebrow?: string;
  headline?: string;
  message?: string;
  action?: string;
  appearance?: "spotlight" | "calm" | "celebration";
}

/** The three approved looks: Popup Studio's own icons, tones and layouts, nothing else. */
export const RELEASE_APPEARANCES = Object.freeze({
  spotlight: { label: "Spotlight", icon: "sparkles", tone: "accent", layout: "large" },
  calm: { label: "Calm", icon: "compass", tone: "info", layout: "standard" },
  celebration: { label: "Celebration", icon: "party", tone: "positive", layout: "celebration" },
} as const satisfies Record<string, { label: string; icon: PopupDefinition["design"]["icon"]; tone: PopupDefinition["design"]["accent"]; layout: PopupDefinition["design"]["layout"] }>);

/** The announcement's content for a release with this title, in its own words where it has them. */
export function releaseAnnouncement(title: string, words: ReleaseInvitationWords = {}): PopupDefinition {
  const look = RELEASE_APPEARANCES[words.appearance ?? "spotlight"] ?? RELEASE_APPEARANCES.spotlight;
  const def = base({
    category: "feature",
    eyebrow: (words.eyebrow ?? title.toUpperCase()).slice(0, 40),
    headline: words.headline ?? "A lot has changed.",
    subtitle: words.message ?? "Discover the improvements we have been building around your preparation.",
    media: { kind: "illustration", icon: look.icon, tone: look.tone },
    blocks: [],
    // The primary button always opens Discover: a release's announcement never sends anyone anywhere else.
    primary: { kind: "navigate", label: words.action ?? "Explore what's new", target: "discover" },
    secondary: { kind: "remind_later", label: "Maybe later", target: null },
    options: [],
    design: { layout: look.layout, icon: look.icon, accent: look.tone },
  });
  // "Maybe later" asks again on another day, never within the same few hours.
  return { ...def, dismissal: { ...def.dismissal, snoozeHours: 24 } };
}

export const templateByKey = (key: string | null | undefined) => POPUP_TEMPLATES.find((t) => t.key === key) ?? (key === RELEASE_ANNOUNCEMENT_TEMPLATE.key ? RELEASE_ANNOUNCEMENT_TEMPLATE : null);

/** A blank campaign: what "Start from scratch" opens. */
export function blankDefinition(): PopupDefinition {
  return base({
    category: "announcement",
    headline: "",
    blocks: [{ id: "b1", type: "paragraph", text: "" }],
    primary: { kind: "acknowledge", label: "Got it", target: null },
    options: [],
    design: {},
  });
}
