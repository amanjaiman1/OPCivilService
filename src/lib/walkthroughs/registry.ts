import {
  AudioLines,
  BarChart3,
  BookLock,
  BookOpen,
  CalendarCheck,
  HeartPulse,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageCircleQuestion,
  Moon,
  Network,
  Newspaper,
  NotebookPen,
  PenSquare,
  Repeat,
  Route,
  Sparkles,
  Star,
  Target,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { FeatureKey } from "../features";
import type { WalkthroughId } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the registry
   Every lesson the app has, with what the always-loaded parts need to
   know about it: which pages and forms it belongs to, its version, where
   the Learning Centre lists it, how long it honestly takes, and what its
   last step offers. The lessons themselves (lessons/*.ts) and their
   introductions (lumen.ts) load only when one opens.

   The ids are the interactive walkthroughs' ids, so every account's
   progress carries over. `version` changes only when the workflow a lesson
   teaches changes in a way that matters (a new required field, a different
   save). Project LUMEN redesigned how lessons look and play, not the
   workflows they teach, so no version moved with it: a person who finished
   a walkthrough has finished its lesson.
   ════════════════════════════════════════════════════════════════ */

/** Accounts set up before this day had the app before walkthroughs existed. */
export const WALKTHROUGHS_RELEASED = "2026-12-01";

/** What the last step's main button does. */
export type WalkthroughCta =
  /** Go to a real page, often one that opens the real form (`?new=1`). */
  | { kind: "href"; label: string; href: string }
  /** Open Daily Capture, or return to it when that's where it was started. */
  | { kind: "capture"; label: string }
  /** Close, go to the lesson's page, and put focus on a real control there (`data-walkthrough-target`). */
  | { kind: "focus"; label: string; target: string }
  /** Close and open a real workspace: Echo or Focus Mode. Nothing starts by itself there. */
  | { kind: "open"; label: string; target: "echo" | "focus" }
  /** Close and return to where it was opened. */
  | { kind: "close"; label: string };

export interface WalkthroughRoute {
  path: string;
  /** Offers its lesson by itself on the first visit to this page. */
  auto: boolean;
}

/** The Learning Centre's groups, in order. */
export type LearningGroup = "start" | "intelligent" | "direction" | "study" | "personal" | "help";

export const LEARNING_GROUPS: readonly { id: LearningGroup; title: string; line: string }[] = [
  { id: "start", title: "Getting started", line: "Find your way, and record your first day." },
  { id: "intelligent", title: "Intelligent preparation", line: "Let DoOrDie do the busywork." },
  { id: "direction", title: "Direction and discipline", line: "Plans, goals and habits that hold." },
  { id: "study", title: "Study and improve", line: "Your syllabus, revision and tests." },
  { id: "personal", title: "Your personal space", line: "Health, sleep and a private diary." },
  { id: "help", title: "Help and community", line: "Talk to the team, on your terms." },
];

export interface WalkthroughMeta {
  id: WalkthroughId;
  version: number;
  title: string;
  /** One plain line: what the feature is for. */
  purpose: string;
  icon: LucideIcon;
  /** The feature it belongs to, for access; null for help surfaces. */
  feature: FeatureKey | null;
  /** Where the Learning Centre lists it. */
  group: LearningGroup;
  /** Pages whose Show me how button opens it. */
  routes: WalkthroughRoute[];
  /** Forms that offer it by themselves on first use (they register as hosts). */
  forms: string[];
  /**
   * How long Show me plays at normal speed, in seconds, with a moment at each
   * pause. Held to the lesson's own timeline by tests/lumen.test.ts.
   */
  seconds: number;
  /** The real page has a Guide me coach (guide.ts). */
  guide: boolean;
  cta: WalkthroughCta;
  /** Other lessons worth taking next. */
  related?: WalkthroughId[];
}

export const WALKTHROUGHS: readonly WalkthroughMeta[] = [
  {
    // Project GENESIS: Home never offers its lesson by itself, so a first visit isn't met by a lesson.
    id: "home",
    version: 1,
    title: "Home",
    purpose: "See where you stand, what matters today, and the one thing to do next.",
    icon: LayoutDashboard,
    feature: "dashboard",
    group: "start",
    routes: [{ path: "/dashboard", auto: false }],
    forms: [],
    seconds: 38,
    guide: true,
    cta: { kind: "close", label: "Back to Home" },
    related: ["daily-capture", "habits", "goals"],
  },
  {
    id: "daily-capture",
    version: 1,
    title: "Daily Capture",
    purpose: "Record your day in one place. Fill only what you did; the rest of DoOrDie updates itself.",
    icon: PenSquare,
    feature: "journal",
    group: "start",
    // Opened from Daily Capture's own Show me how, and offered inside it on first use.
    routes: [],
    forms: ["daily-capture"],
    seconds: 43,
    guide: false,
    cta: { kind: "capture", label: "Start my entry" },
    related: ["echo", "journal", "habits"],
  },
  {
    id: "focus",
    version: 2,
    title: "Focus Mode",
    purpose: "Choose how to study, focus on one thing, then decide whether the minutes go to your journal.",
    icon: Timer,
    feature: "focus",
    group: "intelligent",
    routes: [],
    forms: [],
    seconds: 50,
    guide: false,
    cta: { kind: "open", label: "Start focusing", target: "focus" },
    related: ["daily-capture", "journal"],
  },
  {
    id: "echo",
    version: 2,
    title: "Echo",
    purpose: "Tell Echo what you did in a sentence. Check every change, then confirm once.",
    icon: AudioLines,
    feature: "echo",
    group: "intelligent",
    routes: [],
    forms: [],
    seconds: 50,
    guide: false,
    cta: { kind: "open", label: "Try Echo myself", target: "echo" },
    related: ["daily-capture", "journal", "life"],
  },
  {
    id: "journal",
    version: 1,
    title: "Daily Journal",
    purpose: "Every day you've studied, in one place. Find a day, and fix it if you need to.",
    icon: NotebookPen,
    feature: "journal",
    group: "start",
    routes: [{ path: "/journal", auto: true }],
    forms: [],
    seconds: 35,
    guide: true,
    cta: { kind: "capture", label: "Record today" },
    related: ["daily-capture", "subjects"],
  },
  {
    id: "goals",
    // 3: Project ASCEND (the Goal Studio, Finish, focus, progress, achievements, shared Roadmap targets).
    version: 3,
    title: "Short Term Goals",
    purpose: "Say what you want to achieve in one sentence. DoOrDie works out how to track it.",
    icon: Target,
    feature: "goals",
    group: "direction",
    routes: [{ path: "/goals", auto: true }],
    forms: [],
    seconds: 47,
    guide: true,
    cta: { kind: "href", label: "Create my goal", href: "/goals?new=1" },
    related: ["daily-capture", "roadmap"],
  },
  {
    id: "habits",
    version: 3,
    title: "My Habits",
    purpose: "Build a habit from one sentence, and see your rhythm honestly. Rest days never count against you.",
    icon: ListChecks,
    feature: "habits",
    group: "direction",
    routes: [{ path: "/habits", auto: true }],
    forms: [],
    seconds: 44,
    guide: true,
    cta: { kind: "href", label: "Create my habit", href: "/habits?new=1" },
    related: ["daily-capture", "life"],
  },
  {
    id: "roadmap",
    version: 2,
    title: "Roadmap",
    purpose: "Turn a big ambition into a plan: a period, an aim, and the work you'll actually do.",
    icon: Route,
    feature: "roadmap",
    group: "direction",
    routes: [{ path: "/roadmap", auto: true }],
    forms: [],
    seconds: 48,
    guide: true,
    cta: { kind: "href", label: "Start planning", href: "/roadmap?new=week" },
    related: ["daily-capture", "goals", "performance-review"],
  },
  {
    id: "subjects",
    version: 1,
    title: "Subject Progress",
    purpose: "Build your syllabus topic by topic, and see where each one stands.",
    icon: Layers,
    feature: "subjects",
    group: "study",
    routes: [{ path: "/subjects", auto: true }],
    forms: [],
    seconds: 24,
    guide: true,
    cta: { kind: "focus", label: "Open my syllabus", target: "subjects.new" },
    related: ["revision", "daily-capture"],
  },
  {
    id: "revision",
    version: 1,
    title: "Revision",
    purpose: "Revise what's due, say how much you remembered, and the next date sets itself.",
    icon: Repeat,
    feature: "revision",
    group: "study",
    routes: [{ path: "/revision", auto: true }],
    forms: [],
    seconds: 25,
    guide: true,
    cta: { kind: "focus", label: "Go to my queue", target: "revision.add" },
    related: ["subjects", "habits"],
  },
  {
    id: "life",
    version: 1,
    title: "My Health",
    purpose: "Record the readings you have, leave the rest blank, and read honest trends.",
    icon: HeartPulse,
    feature: "life",
    group: "personal",
    routes: [{ path: "/wellbeing", auto: true }],
    forms: [],
    seconds: 27,
    guide: true,
    cta: { kind: "focus", label: "Log today", target: "life.log" },
    related: ["sleep", "habits"],
  },
  {
    id: "sleep",
    version: 1,
    title: "Sleep",
    purpose: "Record your night with two times. DoOrDie works out the rest, even past midnight.",
    icon: Moon,
    feature: "life",
    group: "personal",
    routes: [{ path: "/wellbeing/sleep", auto: true }],
    forms: [],
    seconds: 27,
    guide: true,
    cta: { kind: "focus", label: "Record my night", target: "sleep.record" },
    related: ["life", "habits"],
  },
  {
    id: "mocks",
    version: 1,
    title: "Mock Analytics",
    purpose: "Record a test, and see what your score and negative marking really say.",
    icon: BarChart3,
    feature: "mocks",
    group: "study",
    routes: [{ path: "/mocks", auto: true }],
    forms: [],
    seconds: 26,
    guide: true,
    cta: { kind: "focus", label: "Log my mock", target: "mocks.log" },
    related: ["mistakes", "goals"],
  },
  {
    id: "current-affairs",
    version: 1,
    title: "Current Affairs",
    purpose: "Keep the news that matters for your exam, and find it again in seconds.",
    icon: Newspaper,
    feature: "currentAffairs",
    group: "study",
    routes: [{ path: "/current-affairs", auto: true }],
    forms: [],
    seconds: 24,
    guide: true,
    cta: { kind: "focus", label: "Add my note", target: "current-affairs.add" },
  },
  {
    id: "library",
    version: 1,
    title: "Library",
    purpose: "Add the books you read, and move the page as you go.",
    icon: BookOpen,
    feature: "library",
    group: "study",
    routes: [{ path: "/books", auto: true }],
    forms: [],
    seconds: 21,
    guide: true,
    cta: { kind: "focus", label: "Add my book", target: "library.add" },
  },
  {
    id: "mistakes",
    version: 1,
    title: "Mistake Tracker",
    purpose: "Write down a wrong answer and the right one. It comes back until it sticks.",
    icon: TriangleAlert,
    feature: "mistakes",
    group: "study",
    routes: [{ path: "/mistakes", auto: true }],
    forms: [],
    seconds: 28,
    guide: true,
    cta: { kind: "focus", label: "Log my mistake", target: "mistakes.log" },
    related: ["mocks"],
  },
  {
    id: "diary",
    version: 2,
    title: "Personal Diary",
    purpose: "A quiet page just for you. It saves itself, and nothing else in DoOrDie reads it.",
    icon: BookLock,
    feature: "diary",
    group: "personal",
    routes: [{ path: "/diary", auto: true }],
    forms: [],
    seconds: 27,
    guide: true,
    cta: { kind: "focus", label: "Start writing", target: "diary.new" },
  },
  {
    id: "performance-review",
    version: 1,
    title: "Performance Review",
    purpose: "Look back at a week with figures gathered for you, and choose one thing to improve.",
    icon: CalendarCheck,
    feature: "performanceReview",
    group: "study",
    routes: [{ path: "/performance-review", auto: true }],
    forms: [],
    seconds: 23,
    guide: true,
    cta: { kind: "focus", label: "Review my week", target: "performance-review.open" },
    related: ["roadmap"],
  },
  {
    id: "coach",
    version: 1,
    title: "Study Coach",
    purpose: "Suggestions you can check: each shows its evidence, and nothing changes until you confirm.",
    icon: Sparkles,
    feature: "coach",
    group: "intelligent",
    routes: [{ path: "/coach", auto: true }],
    forms: [],
    seconds: 21,
    guide: true,
    cta: { kind: "close", label: "See my suggestions" },
    related: ["roadmap", "revision"],
  },
  {
    id: "knowledge-graph",
    version: 1,
    title: "Knowledge Graph",
    purpose: "See how topics connect across subjects, and link the ones that belong together.",
    icon: Network,
    feature: "knowledgeGraph",
    group: "study",
    routes: [{ path: "/knowledge-graph", auto: true }],
    forms: [],
    seconds: 27,
    guide: true,
    cta: { kind: "close", label: "Explore my graph" },
    related: ["subjects"],
  },
  {
    id: "feedback",
    version: 1,
    title: "Help & feedback",
    purpose: "Tell the team about a problem or an idea, in a few words.",
    icon: MessageCircleQuestion,
    feature: null,
    group: "help",
    routes: [],
    forms: [],
    seconds: 13,
    guide: false,
    cta: { kind: "close", label: "Write my message" },
  },
  {
    id: "product-review",
    version: 1,
    title: "Review DoOrDie",
    purpose: "Share your experience if you'd like to, and choose exactly what may be shared.",
    icon: Star,
    feature: null,
    group: "help",
    routes: [],
    forms: [],
    seconds: 13,
    guide: false,
    cta: { kind: "close", label: "Write my review" },
  },
];

const BY_ID = new Map(WALKTHROUGHS.map((w) => [w.id, w] as const));

export function walkthroughMeta(id: WalkthroughId): WalkthroughMeta {
  const meta = BY_ID.get(id);
  if (!meta) throw new Error(`Unknown walkthrough: ${id}`);
  return meta;
}

export function isWalkthroughId(value: unknown): value is WalkthroughId {
  return typeof value === "string" && BY_ID.has(value as WalkthroughId);
}

/**
 * The lesson a page belongs to, and whether it is offered by itself there.
 * The longest matching route wins, so /wellbeing/sleep is Sleep while every
 * other /wellbeing page is My Health. Pages without a lesson have none.
 * `auto` holds only on the page itself, never on a page under it: a journal
 * day or a health metric is somewhere the person is already working.
 */
export function walkthroughForPath(pathname: string): { meta: WalkthroughMeta; auto: boolean } | null {
  let best: { meta: WalkthroughMeta; auto: boolean; length: number } | null = null;
  for (const meta of WALKTHROUGHS) {
    for (const route of meta.routes) {
      const exact = pathname === route.path;
      const hit = exact || pathname.startsWith(`${route.path}/`);
      if (hit && (!best || route.path.length > best.length)) best = { meta, auto: route.auto && exact, length: route.path.length };
    }
  }
  return best ? { meta: best.meta, auto: best.auto } : null;
}

/** The lesson a form offers, by the host name the form registers with. */
export function walkthroughForForm(form: string): WalkthroughMeta | null {
  return WALKTHROUGHS.find((w) => w.forms.includes(form)) ?? null;
}

/** "About 40 seconds", "About 1 minute": honest, rounded, never precise to the second. */
export function durationLabel(seconds: number): string {
  if (seconds < 55) return `About ${Math.max(10, Math.round(seconds / 5) * 5)} seconds`;
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `About ${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** The short form, for a chip: "40 sec", "1 min". */
export function durationShort(seconds: number): string {
  if (seconds < 55) return `${Math.max(10, Math.round(seconds / 5) * 5)} sec`;
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}
