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
   INTERACTIVE WALKTHROUGHS — the registry
   Every walkthrough the app has, with what the always-loaded parts need
   to know about it: which pages and forms it belongs to, its version,
   and what its last step offers. The demonstrations themselves are in
   components/walkthrough/definitions and load only when one plays.

   `version` changes only when the workflow a walkthrough teaches changes
   in a way that matters (a new required field, a different save). A
   reworded caption or a new colour is not a reason: a person who has
   finished a walkthrough is offered it again only for a new version.
   ════════════════════════════════════════════════════════════════ */

/** Accounts set up before this day had the app before walkthroughs existed. */
export const WALKTHROUGHS_RELEASED = "2026-12-01";

/** What the last step's main button does. */
export type WalkthroughCta =
  /** Go to a real page, often one that opens the real form (`?new=1`). */
  | { kind: "href"; label: string; href: string }
  /** Open Daily Capture, or return to it when that's where it was started. */
  | { kind: "capture"; label: string }
  /** Close and put focus on a real control on the page (`data-walkthrough-target`). */
  | { kind: "focus"; label: string; target: string }
  /** Close and return to the form the walkthrough was opened over. */
  | { kind: "close"; label: string };

export interface WalkthroughRoute {
  path: string;
  /** Plays by itself on the first visit to this page. */
  auto: boolean;
}

export interface WalkthroughMeta {
  id: WalkthroughId;
  version: number;
  title: string;
  /** One line: what it teaches. */
  purpose: string;
  icon: LucideIcon;
  /** The feature it belongs to, for access; null for help surfaces. */
  feature: FeatureKey | null;
  /** Pages whose How to fill button opens it. */
  routes: WalkthroughRoute[];
  /** Forms that open it by themselves on first use (they register as hosts). */
  forms: string[];
  /** Roughly how long it plays at normal speed, in minutes. */
  minutes: number;
  cta: WalkthroughCta;
  /** Other walkthroughs worth watching next. */
  related?: WalkthroughId[];
}

export const WALKTHROUGHS: readonly WalkthroughMeta[] = [
  {
    // Project GENESIS: Home's own walkthrough. Like Daily Capture's before it, it never opens by
    // itself on Home, so a first visit isn't met by a tutorial (and two never follow each other).
    id: "home",
    version: 1,
    title: "Home",
    purpose: "See where you are, what matters today and what to do next, then record the day in Daily Capture.",
    icon: LayoutDashboard,
    feature: "dashboard",
    routes: [{ path: "/dashboard", auto: false }],
    forms: [],
    minutes: 2,
    cta: { kind: "close", label: "Back to Home" },
    related: ["daily-capture", "habits", "goals"],
  },
  {
    id: "daily-capture",
    version: 1,
    title: "Daily Capture",
    purpose: "Record a whole day in one place: study, life, goals and habits, saved together.",
    icon: PenSquare,
    feature: "journal",
    // Opened from Daily Capture's own How to fill, and by itself on the form's first use.
    routes: [],
    forms: ["daily-capture"],
    minutes: 3,
    cta: { kind: "capture", label: "Start my entry" },
    related: ["journal", "habits", "revision"],
  },
  {
    id: "focus",
    version: 2,
    title: "Focus Mode",
    purpose: "Choose how to study, focus with a clock you can trust, then decide whether the minutes go to your journal.",
    icon: Timer,
    feature: "focus",
    routes: [],
    forms: [],
    minutes: 2,
    cta: { kind: "close", label: "Start focusing" },
    related: ["daily-capture", "journal"],
  },
  {
    id: "echo",
    version: 2,
    title: "Echo",
    purpose: "Tell Echo about your study day, answer what it asks, review each change, and confirm once.",
    icon: AudioLines,
    feature: "echo",
    routes: [],
    forms: [],
    minutes: 2,
    cta: { kind: "close", label: "Try it myself" },
    related: ["daily-capture", "journal", "life"],
  },
  {
    id: "journal",
    version: 1,
    title: "Daily Journal",
    purpose: "Find any day you've logged, and edit an entry with the full journal form.",
    icon: NotebookPen,
    feature: "journal",
    routes: [{ path: "/journal", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "capture", label: "Log today's study" },
    related: ["daily-capture", "subjects"],
  },
  {
    id: "goals",
    // 3: Project ASCEND (the Goal Studio, Finish, focus, progress, achievements, shared Roadmap targets).
    version: 3,
    title: "Short Term Goals",
    purpose: "Say what you want in one sentence, Finish, and see it move, by itself or in two presses, until you mark it complete.",
    icon: Target,
    feature: "goals",
    routes: [{ path: "/goals", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "href", label: "Create my goal", href: "/goals?new=1" },
    related: ["daily-capture", "roadmap"],
  },
  {
    id: "habits",
    version: 3,
    title: "My Habits",
    purpose: "Build a habit from one sentence, keep today's rhythm, and see your consistency honestly: rest days and pauses never count against you.",
    icon: ListChecks,
    feature: "habits",
    routes: [{ path: "/habits", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "href", label: "Create my habit", href: "/habits?new=1" },
    related: ["daily-capture", "life"],
  },
  {
    id: "roadmap",
    version: 2,
    title: "Roadmap",
    purpose: "Choose how far ahead, add the work and Finish; then tick it off and review the week.",
    icon: Route,
    feature: "roadmap",
    routes: [{ path: "/roadmap", auto: true }],
    forms: [],
    minutes: 3,
    cta: { kind: "href", label: "Start planning", href: "/roadmap?new=week" },
    related: ["daily-capture", "goals", "performance-review"],
  },
  {
    id: "subjects",
    version: 1,
    title: "Subject Progress",
    purpose: "Build your syllabus topic by topic and see where it stands.",
    icon: Layers,
    feature: "subjects",
    routes: [{ path: "/subjects", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "focus", label: "Open my syllabus", target: "subjects.new" },
    related: ["revision", "daily-capture"],
  },
  {
    id: "revision",
    version: 1,
    title: "Revision",
    purpose: "Revise what's due, record how it went, and let the schedule move itself.",
    icon: Repeat,
    feature: "revision",
    routes: [{ path: "/revision", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "focus", label: "Go to my queue", target: "revision.add" },
    related: ["subjects", "habits"],
  },
  {
    id: "life",
    version: 1,
    title: "My Health",
    purpose: "Log the readings you have, leave the rest blank, and read the trends.",
    icon: HeartPulse,
    feature: "life",
    routes: [{ path: "/wellbeing", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "focus", label: "Log today", target: "life.log" },
    related: ["sleep", "habits"],
  },
  {
    id: "sleep",
    version: 1,
    title: "Sleep",
    purpose: "Record bedtime and wake-up in two taps, and correct the time asleep.",
    icon: Moon,
    feature: "life",
    routes: [{ path: "/wellbeing/sleep", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "close", label: "Record my night" },
    related: ["life", "habits"],
  },
  {
    id: "mocks",
    version: 1,
    title: "Mock Analytics",
    purpose: "Log a test section by section and see what negative marking cost.",
    icon: BarChart3,
    feature: "mocks",
    routes: [{ path: "/mocks", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "focus", label: "Log my mock", target: "mocks.log" },
    related: ["mistakes", "goals"],
  },
  {
    id: "current-affairs",
    version: 1,
    title: "Current Affairs",
    purpose: "Keep a news note with its source and tags, and find it again.",
    icon: Newspaper,
    feature: "currentAffairs",
    routes: [{ path: "/current-affairs", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "focus", label: "Add my note", target: "current-affairs.add" },
  },
  {
    id: "library",
    version: 1,
    title: "Library",
    purpose: "Add a book and move its page as you read.",
    icon: BookOpen,
    feature: "library",
    routes: [{ path: "/books", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "focus", label: "Add my book", target: "library.add" },
  },
  {
    id: "mistakes",
    version: 1,
    title: "Mistake Tracker",
    purpose: "Log a wrong answer with its correction and review it until it sticks.",
    icon: TriangleAlert,
    feature: "mistakes",
    routes: [{ path: "/mistakes", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "focus", label: "Log my mistake", target: "mistakes.log" },
    related: ["mocks"],
  },
  {
    id: "diary",
    version: 2,
    title: "Personal Diary",
    purpose: "Open a page and write. It saves itself; Finish takes you back to your entries. Nothing else reads it.",
    icon: BookLock,
    feature: "diary",
    routes: [{ path: "/diary", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "focus", label: "Start writing", target: "diary.new" },
  },
  {
    id: "performance-review",
    version: 1,
    title: "Performance Review",
    purpose: "Pick a period, read the figures gathered for you, and answer what's useful.",
    icon: CalendarCheck,
    feature: "performanceReview",
    routes: [{ path: "/performance-review", auto: true }],
    forms: [],
    minutes: 2,
    cta: { kind: "focus", label: "Review my week", target: "performance-review.open" },
    related: ["roadmap"],
  },
  {
    id: "coach",
    version: 1,
    title: "Study Coach",
    purpose: "Read a suggestion's evidence, then apply, accept or dismiss it.",
    icon: Sparkles,
    feature: "coach",
    routes: [{ path: "/coach", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "close", label: "See my suggestions" },
    related: ["roadmap", "revision"],
  },
  {
    id: "knowledge-graph",
    version: 1,
    title: "Knowledge Graph",
    purpose: "Open a topic and link it to another, across subjects.",
    icon: Network,
    feature: "knowledgeGraph",
    routes: [{ path: "/knowledge-graph", auto: true }],
    forms: [],
    minutes: 1,
    cta: { kind: "close", label: "Explore my graph" },
    related: ["subjects"],
  },
  {
    id: "feedback",
    version: 1,
    title: "Help & feedback",
    purpose: "Tell the team about a bug or an idea, with a screenshot if it helps.",
    icon: MessageCircleQuestion,
    feature: null,
    routes: [],
    forms: [],
    minutes: 1,
    cta: { kind: "close", label: "Write my message" },
  },
  {
    id: "product-review",
    version: 1,
    title: "Review DoOrDie",
    purpose: "Rate the app, say what helped, and choose exactly what may be shared.",
    icon: Star,
    feature: null,
    routes: [],
    forms: [],
    minutes: 1,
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
 * The walkthrough a page belongs to, and whether it plays by itself there.
 * The longest matching route wins, so /wellbeing/sleep is Sleep while every
 * other /wellbeing page is My Health. Pages without an entry form have none.
 */
export function walkthroughForPath(pathname: string): { meta: WalkthroughMeta; auto: boolean } | null {
  let best: { meta: WalkthroughMeta; auto: boolean; length: number } | null = null;
  for (const meta of WALKTHROUGHS) {
    for (const route of meta.routes) {
      const hit = pathname === route.path || pathname.startsWith(`${route.path}/`);
      if (hit && (!best || route.path.length > best.length)) best = { meta, auto: route.auto, length: route.path.length };
    }
  }
  return best ? { meta: best.meta, auto: best.auto } : null;
}

/** The walkthrough a form opens, by the host name the form registers with. */
export function walkthroughForForm(form: string): WalkthroughMeta | null {
  return WALKTHROUGHS.find((w) => w.forms.includes(form)) ?? null;
}
