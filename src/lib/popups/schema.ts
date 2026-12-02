/* ════════════════════════════════════════════════════════════════
   POPUP STUDIO: CHECKING A CAMPAIGN
   Every campaign the Admin API receives is rebuilt here from known
   fields only: strings cleaned and measured, choices from fixed lists,
   media only as uploaded in Popup Studio, buttons only from the action
   registry, links only https. Anything unknown is dropped. A draft may
   be unfinished (an empty headline, a button without a label yet); it
   may never hold anything unsafe. Publishing needs it complete
   (`campaignProblems`), and the database checks both again.

   Pure, so the editor, the server and the tests share it.
   ════════════════════════════════════════════════════════════════ */

import { isNavTarget, parseAction, actionFitProblem } from "./actions";
import { isYouTubeId, MAX_START_SECONDS } from "./youtube";
import { plainText } from "./text";
import {
  AUDIENCE_TYPES,
  DELIVERY_MODES,
  DISMISS_OPTIONS,
  IMAGE_ASPECTS,
  PLATFORMS,
  POPUP_ANIMATIONS,
  POPUP_CATEGORIES,
  POPUP_ICONS,
  POPUP_LAYOUTS,
  POPUP_RADII,
  POPUP_SCHEMA_VERSION,
  POPUP_TONES,
  PRIORITIES,
  RATING_SCALES,
  type DeliveryMode,
  type DismissOption,
  type PopupAction,
  type PopupAudience,
  type PopupBlock,
  type PopupContent,
  type PopupDefinition,
  type PopupDelivery,
  type PopupDesign,
  type PopupDismissal,
  type PopupMedia,
  type PopupMediaRef,
  type PopupPriority,
  type YouTubeRef,
} from "./types";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const bad = (error: string): Parsed<never> => ({ ok: false, error });

/** How long each thing may be. Generous enough to say something properly, short enough to fit a popup. */
export const LIMITS = {
  name: [3, 120],
  headline: [3, 90],
  eyebrow: 40,
  subtitle: 160,
  footer: 240,
  attribution: 60,
  summary: 600,
  blocks: 12,
  questions: 4,
  heading: 120,
  paragraph: 1500,
  listItems: 8,
  listItem: 200,
  calloutTitle: 80,
  calloutText: 600,
  imageAlt: 200,
  caption: 160,
  pollQuestion: 160,
  pollDescription: 300,
  pollOptions: [2, 8],
  pollOption: 80,
  ratingQuestion: 160,
  followUpPrompt: 120,
  followUpLength: [20, 500],
  countdownLabel: 80,
  endedText: 120,
  banner: 40,
  videoTitle: 100,
  videoDescription: 300,
  snoozeHours: [1, 72],
  /** The stored definition, as JSON. The database's limit is 32,000 bytes. */
  bytes: 30_000,
  accounts: 500,
} as const;

export const MEDIA_PATH = /^campaigns\/[0-9a-f-]{36}\.(webp|png|jpg|gif)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BLOCK_ID = /^[a-z0-9]{1,12}$/;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

type Body = Record<string, unknown>;
const asBody = (v: unknown): Body | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Body) : null);
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback;

/** UTF-8 length without TextEncoder, which not every runtime has. */
export function byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

/** Control characters out, ends trimmed; one line unless `multiline`. */
function clean(v: unknown, multiline = false): string {
  if (typeof v !== "string") return "";
  const t = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\r\n?/g, "\n");
  return (multiline ? t.replace(/\n{3,}/g, "\n\n") : t.replace(/\s*\n\s*/g, " ")).trim();
}

class Problem extends Error {}
function text(v: unknown, max: number, what: string, opts: { multiline?: boolean; min?: number; draft?: boolean } = {}): string {
  const t = clean(v, opts.multiline);
  if (t.length > max) throw new Problem(`Keep ${what} to ${max.toLocaleString("en-IN")} characters.`);
  if (opts.min && !opts.draft && t.length < opts.min) throw new Problem(`Write ${what}${opts.min > 1 ? ` in at least ${opts.min} characters` : ""}.`);
  return t;
}
const optional = (v: unknown, max: number, what: string, multiline = false) => text(v, max, what, { multiline }) || null;

function iso(v: unknown, what: string): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || Number.isNaN(Date.parse(v))) throw new Problem(`${what} isn't a date the app can read.`);
  return new Date(v).toISOString();
}

function int(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function parseMediaRef(v: unknown): PopupMediaRef | null {
  const b = asBody(v);
  if (!b) return null;
  if (typeof b.id !== "string" || !UUID.test(b.id) || typeof b.path !== "string" || !MEDIA_PATH.test(b.path)) {
    throw new Problem("Images must be uploaded in Popup Studio.");
  }
  const mime = oneOf(b.mime, ["image/webp", "image/png", "image/jpeg", "image/gif"] as const, "image/webp");
  const dim = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x > 0 && x <= 10_000 ? x : null);
  return { id: b.id, path: b.path, mime, width: dim(b.width), height: dim(b.height) };
}

function parseMedia(v: unknown, draft: boolean): PopupMedia | null {
  const b = asBody(v);
  if (!b) return null;
  if (b.kind === "image" || b.kind === "gif") {
    const media = parseMediaRef(b.media);
    if (!media && !draft) throw new Problem("Upload the image, or choose no media.");
    const alt = text(b.alt, LIMITS.imageAlt, "the image description");
    return { kind: b.kind, media, alt, aspect: oneOf(b.aspect, IMAGE_ASPECTS, "auto") };
  }
  if (b.kind === "illustration") {
    return { kind: "illustration", icon: oneOf(b.icon, POPUP_ICONS, "sparkles"), tone: oneOf(b.tone, POPUP_TONES, "accent") };
  }
  if (b.kind === "youtube") {
    const vb = asBody(b.video);
    let video: YouTubeRef | null = null;
    if (vb) {
      if (!isYouTubeId(vb.id)) throw new Problem("Add a YouTube video link.");
      const start = int(vb.start, 0, 0, MAX_START_SECONDS);
      video = { id: vb.id, start, short: vb.short === true };
    } else if (!draft) {
      throw new Problem("Add a YouTube video link.");
    }
    const poster = oneOf(b.poster, ["placeholder", "youtube", "media"] as const, "placeholder");
    const posterMedia = poster === "media" ? parseMediaRef(b.posterMedia) : null;
    if (poster === "media" && !posterMedia && !draft) throw new Problem("Upload the poster image, or use the placeholder.");
    return {
      kind: "youtube",
      video,
      title: optional(b.title, LIMITS.videoTitle, "the video heading"),
      description: optional(b.description, LIMITS.videoDescription, "the video description", true),
      aspect: oneOf(b.aspect, ["landscape", "portrait", "auto"] as const, "auto"),
      poster,
      posterMedia,
      fullscreen: b.fullscreen !== false,
      externalLink: b.externalLink !== false,
      watchLater: b.watchLater === true,
    };
  }
  throw new Problem("Unknown media.");
}

function parseBlock(v: unknown, draft: boolean): PopupBlock {
  const b = asBody(v);
  if (!b) throw new Problem("Unreadable block.");
  const id = typeof b.id === "string" && BLOCK_ID.test(b.id) ? b.id : null;
  if (!id) throw new Problem("Every block needs an id of its own.");
  switch (b.type) {
    case "heading":
      return { id, type: "heading", text: text(b.text, LIMITS.heading, "a heading", { min: 1, draft }) };
    case "paragraph":
      return { id, type: "paragraph", text: text(b.text, LIMITS.paragraph, "a paragraph", { multiline: true, min: 1, draft }) };
    case "list": {
      const items = (Array.isArray(b.items) ? b.items : []).map((x) => text(x, LIMITS.listItem, "a list item")).filter(Boolean);
      if (items.length > LIMITS.listItems) throw new Problem(`A list holds up to ${LIMITS.listItems} items.`);
      if (!items.length && !draft) throw new Problem("Add the list's items, or remove the list.");
      return { id, type: "list", items, ordered: b.ordered === true };
    }
    case "callout":
      return {
        id,
        type: "callout",
        tone: oneOf(b.tone, POPUP_TONES, "info"),
        title: optional(b.title, LIMITS.calloutTitle, "the callout title"),
        text: text(b.text, LIMITS.calloutText, "the callout", { multiline: true, min: 1, draft }),
      };
    case "divider":
      return { id, type: "divider" };
    case "image": {
      const media = parseMediaRef(b.media);
      if (!media && !draft) throw new Problem("Upload the image, or remove the image block.");
      return {
        id,
        type: "image",
        media,
        alt: text(b.alt, LIMITS.imageAlt, "the image description"),
        aspect: oneOf(b.aspect, IMAGE_ASPECTS, "auto"),
        caption: optional(b.caption, LIMITS.caption, "the caption"),
      };
    }
    case "poll": {
      const raw = Array.isArray(b.options) ? b.options : [];
      if (raw.length > LIMITS.pollOptions[1]) throw new Problem(`A poll has up to ${LIMITS.pollOptions[1]} answers.`);
      const seen = new Set<string>();
      const options = raw.map((o) => {
        const ob = asBody(o);
        const oid = ob && typeof ob.id === "string" && BLOCK_ID.test(ob.id) ? ob.id : null;
        if (!oid || seen.has(oid)) throw new Problem("Each poll answer needs an id of its own.");
        seen.add(oid);
        return { id: oid, label: text(ob?.label, LIMITS.pollOption, "a poll answer", { min: 1, draft }) };
      });
      if (options.length < LIMITS.pollOptions[0] && !draft) throw new Problem("A poll needs at least 2 answers.");
      const multiple = b.multiple === true;
      return {
        id,
        type: "poll",
        question: text(b.question, LIMITS.pollQuestion, "the poll question", { min: 3, draft }),
        description: optional(b.description, LIMITS.pollDescription, "the poll description", true),
        options,
        multiple,
        maxSelections: multiple ? int(b.maxSelections, 2, 1, Math.max(1, options.length)) : 1,
        closesAt: iso(b.closesAt, "The poll's closing time"),
        results: oneOf(b.results, ["after_vote", "never"] as const, "after_vote"),
        allowChange: b.allowChange === true,
      };
    }
    case "rating": {
      const f = asBody(b.followUp);
      return {
        id,
        type: "rating",
        question: text(b.question, LIMITS.ratingQuestion, "the question", { min: 3, draft }),
        scale: oneOf(b.scale, RATING_SCALES, "stars"),
        followUp: f
          ? {
              prompt: text(f.prompt, LIMITS.followUpPrompt, "the follow-up question", { min: 3, draft }),
              maxLength: int(f.maxLength, 280, LIMITS.followUpLength[0], LIMITS.followUpLength[1]),
            }
          : null,
      };
    }
    case "countdown": {
      const target = iso(b.target, "The countdown's date");
      if (!target && !draft) throw new Problem("Set the date the countdown counts to.");
      return {
        id,
        type: "countdown",
        label: text(b.label, LIMITS.countdownLabel, "the countdown label", { min: 1, draft }),
        target: target ?? "",
        endedText: text(b.endedText, LIMITS.endedText, "what it says afterwards") || "It's here.",
      };
    }
    case "button": {
      const a = parseAction(b.action, { draft });
      if (!a.ok) throw new Problem(a.error);
      return { id, type: "button", action: a.value };
    }
    default:
      throw new Problem("Unknown block.");
  }
}

function parseButton(v: unknown, draft: boolean): PopupAction | null {
  if (v === null || v === undefined) return null;
  const a = parseAction(v, { draft });
  if (!a.ok) throw new Problem(a.error);
  return a.value;
}

function parseDismissal(v: unknown): PopupDismissal {
  const b = asBody(v) ?? {};
  const options = [...new Set((Array.isArray(b.options) ? b.options : []).filter((o): o is DismissOption =>
    typeof o === "string" && (DISMISS_OPTIONS as readonly string[]).includes(o)))];
  return { options, snoozeHours: int(b.snoozeHours, 4, LIMITS.snoozeHours[0], LIMITS.snoozeHours[1]) };
}

function parseDesign(v: unknown): PopupDesign {
  const b = asBody(v) ?? {};
  const banner = asBody(b.banner);
  const bannerText = banner ? text(banner.text, LIMITS.banner, "the banner") : "";
  return {
    layout: oneOf(b.layout, POPUP_LAYOUTS, "standard"),
    radius: oneOf(b.radius, POPUP_RADII, "lg"),
    mediaPlacement: oneOf(b.mediaPlacement, ["top", "side"] as const, "top"),
    align: oneOf(b.align, ["start", "center"] as const, "start"),
    accent: oneOf(b.accent, POPUP_TONES, "accent"),
    animation: oneOf(b.animation, POPUP_ANIMATIONS, "rise"),
    icon: b.icon === null || b.icon === undefined ? null : oneOf(b.icon, POPUP_ICONS, "sparkles"),
    banner: bannerText ? { text: bannerText, tone: oneOf(banner?.tone, POPUP_TONES, "accent") } : null,
  };
}

/** A campaign's definition, rebuilt from known fields. */
export function parseDefinition(input: unknown, opts: { draft?: boolean } = {}): Parsed<PopupDefinition> {
  const draft = opts.draft === true;
  const b = asBody(input);
  if (!b) return bad("The campaign has no content.");
  try {
    const c = asBody(b.content) ?? {};
    const rawBlocks = Array.isArray(c.blocks) ? c.blocks : [];
    if (rawBlocks.length > LIMITS.blocks) throw new Problem(`A campaign holds up to ${LIMITS.blocks} blocks.`);
    const blocks = rawBlocks.map((x) => parseBlock(x, draft));
    const ids = new Set<string>();
    for (const x of blocks) {
      if (ids.has(x.id)) throw new Problem("Every block needs an id of its own.");
      ids.add(x.id);
    }
    if (blocks.filter((x) => x.type === "poll" || x.type === "rating").length > LIMITS.questions) {
      throw new Problem(`A campaign asks up to ${LIMITS.questions} questions.`);
    }
    if (blocks.filter((x) => x.type === "image").length > 2) throw new Problem("Up to 2 images in the text, besides the main media.");
    const content: PopupContent = {
      category: oneOf(c.category, POPUP_CATEGORIES, "announcement"),
      eyebrow: optional(c.eyebrow, LIMITS.eyebrow, "the eyebrow"),
      headline: text(c.headline, LIMITS.headline[1], "the headline", { min: LIMITS.headline[0], draft }),
      subtitle: optional(c.subtitle, LIMITS.subtitle, "the subtitle"),
      media: parseMedia(c.media, draft),
      blocks,
      footer: optional(c.footer, LIMITS.footer, "the footer", true),
      attribution: optional(c.attribution, LIMITS.attribution, "the attribution"),
      summary: optional(c.summary, LIMITS.summary, "the summary", true),
    };
    const a = asBody(b.actions) ?? {};
    const def: PopupDefinition = {
      v: POPUP_SCHEMA_VERSION,
      content,
      actions: { primary: parseButton(a.primary, draft), secondary: parseButton(a.secondary, draft), postVideo: parseButton(a.postVideo, draft) },
      dismissal: parseDismissal(b.dismissal),
      design: parseDesign(b.design),
    };
    if (byteLength(JSON.stringify(def)) > LIMITS.bytes) throw new Problem("The campaign is too long. Shorten the text or use fewer blocks.");
    return ok(def);
  } catch (e) {
    if (e instanceof Problem) return bad(e.message);
    throw e;
  }
}

export function parseAudience(input: unknown): Parsed<PopupAudience> {
  const b = asBody(input) ?? { type: "all" };
  const type = typeof b.type === "string" && (AUDIENCE_TYPES as readonly string[]).includes(b.type) ? (b.type as PopupAudience["type"]) : null;
  if (!type) return bad("Choose who sees it.");
  const out: PopupAudience = { type };
  if (type === "new") out.withinDays = int(b.withinDays, 14, 1, 90);
  if (type === "active") out.days = int(b.days, 7, 1, 365);
  if (type === "inactive") out.days = int(b.days, 14, 1, 365);
  if (type === "accounts") {
    const raw = Array.isArray(b.accounts) ? b.accounts : [];
    const accounts = [...new Set(raw.filter((x): x is string => typeof x === "string" && UUID.test(x.toLowerCase())).map((x) => x.toLowerCase()))];
    if (accounts.length > LIMITS.accounts) return bad(`Choose up to ${LIMITS.accounts} accounts.`);
    out.accounts = accounts;
  }
  const platforms = [...new Set((Array.isArray(b.platforms) ? b.platforms : []).filter((p) => (PLATFORMS as readonly unknown[]).includes(p)))];
  if (platforms.length) out.platforms = platforms as PopupAudience["platforms"];
  const years = [...new Set((Array.isArray(b.examYears) ? b.examYears : []).map(String).filter((y) => /^20\d{2}$/.test(y)))].slice(0, 6);
  if (years.length) out.examYears = years;
  return ok(out);
}

export function parseDelivery(input: unknown, mode: DeliveryMode): Parsed<PopupDelivery> {
  const b = asBody(input) ?? {};
  const out: PopupDelivery = {};
  if (b.interrupt === "next_opening" || b.interrupt === "safe_moment") out.interrupt = b.interrupt;
  if (mode === "until_ack") {
    out.reofferHours = int(b.reofferHours, 20, 4, 168);
    out.maxShows = int(b.maxShows, 5, 2, 10);
  }
  if (mode === "welcome") {
    out.minAccountAgeDays = int(b.minAccountAgeDays, 0, 0, 59);
    out.maxAccountAgeDays = int(b.maxAccountAgeDays, 7, 1, 60);
    if (out.maxAccountAgeDays <= out.minAccountAgeDays) return bad("The newest age has to be younger than the oldest.");
  }
  if (mode === "window") {
    const w = asBody(b.window) ?? {};
    const from = typeof w.from === "string" && TIME.test(w.from) ? w.from : "";
    const to = typeof w.to === "string" && TIME.test(w.to) ? w.to : "";
    const days = [...new Set((Array.isArray(w.days) ? w.days : []).filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort();
    out.window = { from, to, days };
  }
  if (mode === "contextual") {
    const sections = [...new Set((Array.isArray(b.sections) ? b.sections : []).filter(isNavTarget))].slice(0, 5);
    out.sections = sections;
    out.repeat = b.repeat === "daily" ? "daily" : "once";
  }
  return ok(out);
}

export interface CampaignFields {
  name: string;
  priority: PopupPriority;
  mode: DeliveryMode;
  definition: PopupDefinition;
  audience: PopupAudience;
  delivery: PopupDelivery;
  templateKey: string | null;
  linkedAnnouncementId: string | null;
  linkedChangelogId: string | null;
  startsAt: string | null;
  endsAt: string | null;
}

/** A save from the editor. Lenient where a draft may be unfinished; the database insists on more for a live campaign. */
export function parseCampaignFields(input: unknown): Parsed<CampaignFields> {
  const b = asBody(input);
  if (!b) return bad("Expected JSON.");
  const name = clean(b.name);
  if (name.length < LIMITS.name[0] || name.length > LIMITS.name[1]) return bad("Name the campaign in 3 to 120 characters. Students never see the name.");
  const mode = oneOf(b.mode, DELIVERY_MODES, "once");
  const def = parseDefinition(b.definition, { draft: true });
  if (!def.ok) return def;
  const audience = parseAudience(b.audience);
  if (!audience.ok) return audience;
  const delivery = parseDelivery(b.delivery, mode);
  if (!delivery.ok) return delivery;
  let startsAt: string | null;
  let endsAt: string | null;
  try {
    startsAt = iso(b.startsAt, "The start");
    endsAt = iso(b.endsAt, "The end");
  } catch (e) {
    return bad((e as Error).message);
  }
  if (startsAt && endsAt && endsAt <= startsAt) return bad("The end has to come after the start.");
  const key = (v: unknown) => (typeof v === "string" && UUID.test(v.toLowerCase()) ? v.toLowerCase() : null);
  return ok({
    name,
    priority: oneOf(b.priority, PRIORITIES, "normal"),
    mode,
    definition: def.value,
    audience: mode === "test" ? { type: "test_accounts" } : audience.value,
    delivery: delivery.value,
    templateKey: typeof b.templateKey === "string" && /^[a-z][a-z0-9_]{1,40}$/.test(b.templateKey) ? b.templateKey : null,
    linkedAnnouncementId: key(b.linkedAnnouncementId),
    linkedChangelogId: key(b.linkedChangelogId),
    startsAt,
    endsAt,
  });
}

export interface Checklist {
  /** Must be fixed before publishing. */
  errors: string[];
  /** Worth a look; publishing still works. */
  warnings: string[];
}

/** What stands between a campaign and publishing, and what's worth a second look. */
export function campaignProblems(f: Pick<CampaignFields, "definition" | "mode" | "audience" | "delivery" | "priority" | "endsAt">): Checklist {
  const errors: string[] = [];
  const warnings: string[] = [];
  const full = parseDefinition(f.definition, { draft: false });
  if (!full.ok) errors.push(full.error);
  const d = f.definition;
  for (const a of [d.actions.primary, d.actions.secondary, d.actions.postVideo, ...d.content.blocks.flatMap((b) => (b.type === "button" ? [b.action] : []))]) {
    if (!a) continue;
    const p = actionFitProblem(a, d);
    if (p) errors.push(p);
  }
  if (d.actions.postVideo && d.content.media?.kind !== "youtube") errors.push("The after-video button needs a YouTube video.");
  if (d.dismissal.options.includes("watch_later") && d.content.media?.kind !== "youtube") {
    warnings.push("Watch later appears only with a video, so students won't see it here.");
  }
  const media = d.content.media;
  if ((media?.kind === "image" || media?.kind === "gif") && media.alt.trim().length < 5) {
    errors.push("Describe the image for students who can't see it.");
  }
  for (const b of d.content.blocks) {
    if (b.type === "image" && b.alt.trim().length < 5) errors.push("Describe every image for students who can't see it.");
    if (b.type === "poll" && b.closesAt && Date.parse(b.closesAt) < Date.now()) warnings.push(`The poll "${b.question}" has already closed.`);
    if (b.type === "paragraph" && plainText(b.text).length > 700) warnings.push("A long paragraph is hard to read in a popup. Link to an announcement for the detail.");
  }
  if (media?.kind === "youtube") {
    if (!d.content.summary || d.content.summary.length < 20) warnings.push("Add a short text summary of the video, so its message reaches students who don't play it.");
    if (media.poster === "youtube") warnings.push("The YouTube thumbnail loads from YouTube's servers before a student chooses to play.");
  }
  if (f.mode === "contextual" && !(f.delivery.sections ?? []).length) errors.push("Choose at least one section of the app it opens in.");
  if (f.mode === "window") {
    const w = f.delivery.window;
    if (!w || !TIME.test(w.from) || !TIME.test(w.to) || w.from === w.to) errors.push("Set the reminder's daily time window.");
  }
  if (f.audience.type === "accounts" && !(f.audience.accounts ?? []).length) errors.push("Choose at least one account.");
  if (f.priority === "critical") warnings.push("Critical campaigns can appear while the app is open and beyond the daily limit. Keep them for real disruptions.");
  if (f.mode === "until_ack") warnings.push("It comes back on later openings until each student acknowledges it. Offer a Got it button.");
  if (f.mode === "until_ack" && !d.dismissal.options.includes("got_it") && ![d.actions.primary, d.actions.secondary].some((a) => a?.kind === "acknowledge")) {
    errors.push("Until acknowledged needs a Got it button or the Got it option.");
  }
  if (!f.endsAt && (f.mode === "daily" || f.mode === "window")) warnings.push("It has no end date, so it repeats until you end it.");
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

/** A block id: short, lowercase, unique within the campaign. */
export function newBlockId(taken: Iterable<string>): string {
  const used = new Set(taken);
  for (;;) {
    const id = `b${Math.random().toString(36).slice(2, 9)}`;
    if (!used.has(id)) return id;
  }
}

/** The blocks that ask something. */
export const questionBlocks = (def: PopupDefinition) =>
  def.content.blocks.filter((b): b is Extract<PopupBlock, { type: "poll" | "rating" }> => b.type === "poll" || b.type === "rating");
