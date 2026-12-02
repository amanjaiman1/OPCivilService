/* ════════════════════════════════════════════════════════════════
   POPUP STUDIO: THE SHAPES
   One campaign definition (what is shown), its delivery settings (when
   and to whom), and what the database functions return. Shared by the
   Admin Center, the web app and, later, the native app: no DOM, no
   React, no web-only packages (tests/popups-shared.test.ts checks).

   The database stores `PopupDefinition` as jsonb and checks the parts
   that matter to safety again (platform_popup_definition_problem in
   supabase/migrations/20261226120000_popup_studio.sql).
   ════════════════════════════════════════════════════════════════ */

export const POPUP_SCHEMA_VERSION = 1 as const;

export const POPUP_CATEGORIES = [
  "feature",
  "announcement",
  "maintenance",
  "welcome",
  "discovery",
  "survey",
  "poll",
  "celebration",
  "exam",
  "video",
  "notice",
] as const;
export type PopupCategory = (typeof POPUP_CATEGORIES)[number];

export const POPUP_LAYOUTS = ["compact", "standard", "large", "media", "video", "minimal", "celebration", "urgent"] as const;
export type PopupLayout = (typeof POPUP_LAYOUTS)[number];

export const POPUP_RADII = ["md", "lg", "xl"] as const;
export type PopupRadius = (typeof POPUP_RADII)[number];

export const POPUP_TONES = ["accent", "positive", "warning", "danger", "info"] as const;
export type PopupTone = (typeof POPUP_TONES)[number];

export const POPUP_ANIMATIONS = ["rise", "fade", "scale", "none"] as const;
export type PopupAnimation = (typeof POPUP_ANIMATIONS)[number];

/** Icons a campaign may use, by name. Each platform draws its own glyph for the name. */
export const POPUP_ICONS = [
  "sparkles",
  "megaphone",
  "wrench",
  "party",
  "calendar",
  "video",
  "vote",
  "star",
  "rocket",
  "info",
  "alert",
  "graduation",
  "compass",
  "trophy",
  "clock",
] as const;
export type PopupIcon = (typeof POPUP_ICONS)[number];

export interface PopupDesign {
  layout: PopupLayout;
  radius: PopupRadius;
  /** Where the hero media sits: above the text, or beside it on a wide screen (large and media layouts). */
  mediaPlacement: "top" | "side";
  align: "start" | "center";
  accent: PopupTone;
  animation: PopupAnimation;
  icon: PopupIcon | null;
  banner: { text: string; tone: PopupTone } | null;
}

/** An image uploaded in Popup Studio. Only these paths are ever rendered. */
export interface PopupMediaRef {
  id: string;
  path: string;
  mime: "image/webp" | "image/png" | "image/jpeg" | "image/gif";
  width: number | null;
  height: number | null;
}

export const IMAGE_ASPECTS = ["16:9", "4:3", "1:1", "3:4", "auto"] as const;
export type ImageAspect = (typeof IMAGE_ASPECTS)[number];

export interface YouTubeRef {
  /** The 11-character video id. */
  id: string;
  /** Seconds into the video to start, 0 for the beginning. */
  start: number;
  /** The link was a YouTube Short. */
  short: boolean;
}

/** The campaign's one hero media item. A campaign has at most one video. */
export type PopupMedia =
  | { kind: "image" | "gif"; media: PopupMediaRef | null; alt: string; aspect: ImageAspect }
  | { kind: "illustration"; icon: PopupIcon; tone: PopupTone }
  | {
      kind: "youtube";
      video: YouTubeRef | null;
      /** Heading over the video. */
      title: string | null;
      description: string | null;
      /** landscape (16:9), portrait (9:16, Shorts), or auto (portrait for Shorts). */
      aspect: "landscape" | "portrait" | "auto";
      /**
       * What shows before play: a local placeholder (no request to YouTube), the
       * video's YouTube thumbnail (loads an image from YouTube), or an uploaded image.
       */
      poster: "placeholder" | "youtube" | "media";
      posterMedia: PopupMediaRef | null;
      fullscreen: boolean;
      /** "Watch on YouTube" under the player. */
      externalLink: boolean;
      /** "Watch later" among the ways to close. */
      watchLater: boolean;
    };

export const POLL_RESULTS = ["after_vote", "never"] as const;
export const RATING_SCALES = ["stars", "emoji", "yesno"] as const;
export type RatingScale = (typeof RATING_SCALES)[number];

export type PopupBlock =
  | { id: string; type: "heading"; text: string }
  /** Light formatting: **bold**, *italic*, lines starting with - or 1., [a link](https://…). */
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "list"; items: string[]; ordered: boolean }
  | { id: string; type: "callout"; tone: PopupTone; title: string | null; text: string }
  | { id: string; type: "divider" }
  | { id: string; type: "image"; media: PopupMediaRef | null; alt: string; aspect: ImageAspect; caption: string | null }
  | {
      id: string;
      type: "poll";
      question: string;
      description: string | null;
      options: { id: string; label: string }[];
      multiple: boolean;
      maxSelections: number;
      closesAt: string | null;
      /** Show the counts once the student has voted, or never. */
      results: (typeof POLL_RESULTS)[number];
      allowChange: boolean;
    }
  | {
      id: string;
      type: "rating";
      question: string;
      scale: RatingScale;
      followUp: { prompt: string; maxLength: number } | null;
    }
  | { id: string; type: "countdown"; label: string; target: string; endedText: string }
  | { id: string; type: "button"; action: PopupAction };

export type PopupBlockType = PopupBlock["type"];

/** What a button does. The registry and its rules are in actions.ts. */
export const ACTION_KINDS = [
  "acknowledge",
  "close",
  "navigate",
  "open_appearance",
  "open_capture",
  "open_help",
  "open_announcement",
  "open_changelog",
  "external",
  "youtube",
  "submit",
  "remind_later",
  "remind_tomorrow",
  "watch_later",
  "dismiss_forever",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export interface PopupAction {
  kind: ActionKind;
  label: string;
  /** navigate: a feature key; open_announcement: its id; open_changelog: its slug; external: an https address. */
  target: string | null;
}

/** The extra ways to close, besides the always-there close button and Escape. */
export const DISMISS_OPTIONS = ["got_it", "remind_later", "remind_tomorrow", "watch_later", "dismiss_forever"] as const;
export type DismissOption = (typeof DISMISS_OPTIONS)[number];

export interface PopupDismissal {
  options: DismissOption[];
  /** How long "Remind me later" waits, in hours (1 to 72). */
  snoozeHours: number;
}

export interface PopupContent {
  category: PopupCategory;
  eyebrow: string | null;
  headline: string;
  subtitle: string | null;
  media: PopupMedia | null;
  blocks: PopupBlock[];
  footer: string | null;
  /** "The DoOrDie team". */
  attribution: string | null;
  /** What a video says, in a few sentences, for anyone who doesn't play it. */
  summary: string | null;
}

export interface PopupDefinition {
  v: typeof POPUP_SCHEMA_VERSION;
  content: PopupContent;
  actions: { primary: PopupAction | null; secondary: PopupAction | null; postVideo: PopupAction | null };
  dismissal: PopupDismissal;
  design: PopupDesign;
}

/* ── delivery ─────────────────────────────────────────────────── */

export const PRIORITIES = ["low", "normal", "high", "critical"] as const;
export type PopupPriority = (typeof PRIORITIES)[number];

export const DELIVERY_MODES = ["once", "daily", "until_ack", "welcome", "window", "contextual", "test"] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export type InterruptPolicy = "next_opening" | "safe_moment";

/** Sections a contextual campaign may open in: feature keys from lib/features.ts. */
export interface PopupDelivery {
  interrupt?: InterruptPolicy;
  /** until_ack */
  reofferHours?: number;
  maxShows?: number;
  /** welcome */
  minAccountAgeDays?: number;
  maxAccountAgeDays?: number;
  /** window: local times "HH:MM", and the days of the week (0 = Sunday), none for every day */
  window?: { from: string; to: string; days: number[] };
  /** contextual */
  sections?: string[];
  repeat?: "once" | "daily";
}

export const AUDIENCE_TYPES = ["all", "new", "active", "inactive", "accounts", "test_accounts"] as const;
export type AudienceType = (typeof AUDIENCE_TYPES)[number];

export const PLATFORMS = ["web", "pwa", "android", "ios"] as const;
export type PopupPlatform = (typeof PLATFORMS)[number];

export interface PopupAudience {
  type: AudienceType;
  /** new: accounts created within this many days */
  withinDays?: number;
  /** active: seen within this many days before this visit; inactive: away at least this many days */
  days?: number;
  /** accounts: account ids */
  accounts?: string[];
  /** Only these platforms (none for all). What the app says it is. */
  platforms?: PopupPlatform[];
  /** Only these exam years ("2027"), read from the profile. */
  examYears?: string[];
}

export type CampaignStatus = "draft" | "published" | "paused" | "ended" | "archived";
export type CampaignState = "draft" | "scheduled" | "live" | "paused" | "ended" | "expired" | "archived";

/* ── what the student functions return ─────────────────────────── */

/** One entry of platform_my_popups: something this account may be shown now, without its content. */
export interface PopupCandidate {
  id: string;
  deliveryVersion: number;
  revision: number;
  priority: PopupPriority;
  mode: DeliveryMode;
  interrupt: InterruptPolicy;
  sections: string[] | null;
  endsAt: string | null;
}

/** A campaign as a student's app receives it with a claim, or with a test. */
export interface StudentCampaign {
  id: string;
  deliveryVersion: number;
  revision: number;
  priority: PopupPriority;
  mode: DeliveryMode;
  interrupt: InterruptPolicy;
  definition: PopupDefinition;
  linkedAnnouncementId: string | null;
  linkedChangelogSlug: string | null;
  receipt: { shownCount: number; snoozeCount: number } | null;
  /** The account's own answers, by block id. */
  responses: Record<string, PopupAnswer>;
  /** Poll counts, for polls that show them and that this account answered. */
  results: Record<string, PollResults>;
  /** A test send: never counted, answers not kept. */
  test?: boolean;
}

export interface PopupTest {
  testId: string;
  campaignId: string;
  revision: number;
  campaign: StudentCampaign;
  expiresAt: string;
}

export interface MyPopups {
  now: string;
  zone: string;
  paused: boolean;
  items: PopupCandidate[];
  tests: PopupTest[];
  /** Every running campaign's id: one on screen that isn't here was paused or ended. */
  live: string[];
  nextChangeAt?: string | null;
}

export type ClaimResult =
  | { ok: true; campaign: StudentCampaign; leaseUntil: string; now: string }
  | { ok: false; reason: string };

export type PopupAnswer = { choices: string[] } | { value: number | "yes" | "no"; text?: string };

export interface PollResults {
  total: number;
  counts: Record<string, number>;
}

/** What the student did. Sent to platform_popup_act. */
export const STUDENT_ACTS = [
  "close",
  "acknowledge",
  "dismiss_forever",
  "remind_later",
  "remind_tomorrow",
  "watch_later",
  "primary",
  "secondary",
  "post_video",
  "completed",
  "video_requested",
  "video_started",
  "video_ended",
  "video_failed",
  "video_external",
] as const;
export type StudentAct = (typeof STUDENT_ACTS)[number];

/* ── what the Admin Center reads ───────────────────────────────── */

export interface PopupFigures {
  reached: number;
  impressions: number;
  acknowledged: number;
  primary: number;
  secondary: number;
  postVideo: number;
  completed: number;
  dismissed: number;
  snoozedAccounts: number;
  snoozes: number;
  watchLater: number;
  responded: number;
  videoRequested: number;
  videoStarted: number;
  videoEnded: number;
  videoFailed: number;
  videoExternal: number;
}

export interface CampaignBrief {
  id: string;
  name: string;
  headline: string | null;
  category: PopupCategory | null;
  mediaKind: PopupMedia["kind"] | null;
  layout: PopupLayout | null;
  status: CampaignStatus;
  state: CampaignState;
  priority: PopupPriority;
  mode: DeliveryMode;
  audienceType: AudienceType;
  startsAt: string | null;
  endsAt: string | null;
  revision: number;
  deliveryVersion: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  templateKey: string | null;
  figures: Pick<PopupFigures, "reached" | "impressions" | "acknowledged" | "primary" | "dismissed"> | null;
}

export interface PopupConfig {
  paused: boolean;
  pauseReason: string | null;
  pausedAt: string | null;
  pausedByEmail: string | null;
  dailyCapNormal: number;
  dailyCapHigh: number;
  dailyCapCritical: number;
  minGapMinutes: number;
  updatedAt: string | null;
}

export interface AttentionItem {
  kind: "paused_all" | "critical_live" | "video_failing" | "ending_soon" | "paused_long";
  id?: string;
  name?: string;
  at?: string | null;
  reason?: string | null;
  count?: number;
}

export interface PopupActivity {
  id: number;
  action: string;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actorRole: string | null;
  actorEmail: string | null;
}

export interface PopupStudioList {
  generatedAt: string;
  config: PopupConfig;
  counts: Partial<Record<CampaignState, number>>;
  summary: {
    campaigns: number;
    reached: number;
    reached30: number;
    shown7: number;
    clicked7: number;
    dismissed7: number;
    responses7: number;
  };
  total: number;
  limit: number;
  offset: number;
  items: CampaignBrief[];
  upcoming: { id: string; name: string; priority: PopupPriority; startsAt: string; endsAt: string | null }[];
  attention: AttentionItem[];
  activity: PopupActivity[];
}

export interface AudienceEstimate {
  estimate: number | null;
  basis: string;
  notes: string[];
}

export interface AdminCampaign {
  id: string;
  name: string;
  status: CampaignStatus;
  state: CampaignState;
  priority: PopupPriority;
  mode: DeliveryMode;
  definition: PopupDefinition;
  audience: PopupAudience;
  delivery: PopupDelivery;
  startsAt: string | null;
  endsAt: string | null;
  revision: number;
  deliveryVersion: number;
  publishedRevision: number | null;
  templateKey: string | null;
  linkedAnnouncementId: string | null;
  linkedChangelogId: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  pausedAt: string | null;
  endedAt: string | null;
  archivedAt: string | null;
  compactedAt: string | null;
  createdByEmail: string | null;
  updatedByEmail: string | null;
  /** Why it can't be published yet, or null. */
  problem: string | null;
  estimate?: AudienceEstimate;
}

export interface AdminCampaignDetail extends AdminCampaign {
  estimate: AudienceEstimate;
  history: {
    id: number;
    action: string;
    reason: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
    actorRole: "super_admin" | "admin" | "moderator" | null;
    actorEmail: string | null;
  }[];
  revisions: { id: number; revision: number; deliveryVersion: number; reason: string; createdAt: string; actorEmail: string | null }[];
  tests: { userId: string; email: string; revision: number; sentAt: string; expiresAt: string; shownAt: string | null }[];
  testAccounts: TestAccount[];
  accounts: { userId: string; email: string }[];
  linkable: { announcements: { id: string; title: string }[]; changelog: { id: string; slug: string; title: string }[] };
  overlaps: { id: string; name: string; priority: PopupPriority; mode: DeliveryMode; state: CampaignState; startsAt: string; endsAt: string | null }[];
}

export interface TestAccount {
  userId: string;
  email: string;
  label: string | null;
  role: "super_admin" | "admin" | "moderator" | null;
  addedAt?: string;
  addedByEmail?: string | null;
}

export interface BlockFigures {
  id: string;
  type: "poll" | "rating";
  question: string | null;
  scale: RatingScale | null;
  options: { id: string; label: string }[] | null;
  multiple: boolean | null;
  total: number;
  counts: Record<string, number>;
  average: number | null;
  texts: number;
}

export interface PopupAnalytics {
  campaign: CampaignBrief;
  generatedAt: string;
  compacted: boolean;
  compactedAt?: string | null;
  test: boolean;
  estimate: AudienceEstimate | null;
  totals: PopupFigures;
  versions: { version: number; reached: number; impressions: number }[];
  platforms: Record<string, number>;
  videoErrors: Record<string, number>;
  series: { day: string; reached: number; dismissed: number; responded: number }[];
  blocks: BlockFigures[];
}

export interface PopupTemplateRecord {
  id: string;
  name: string;
  description: string | null;
  base: string | null;
  priority: PopupPriority;
  mode: DeliveryMode;
  definition: PopupDefinition;
  delivery: PopupDelivery;
  createdAt: string;
  updatedAt: string;
  updatedByEmail?: string | null;
}

export interface UploadedMedia {
  id: string;
  path: string;
  mime: PopupMediaRef["mime"];
  bytes: number;
  width: number | null;
  height: number | null;
}

export interface YouTubeCheck {
  /** ok: YouTube describes it; unavailable: removed, private or never existed; not_embeddable: its owner stops it playing elsewhere; unknown: YouTube didn't say. */
  status: "ok" | "unavailable" | "not_embeddable" | "unknown";
  title: string | null;
  author: string | null;
  thumbnailUrl: string | null;
}
