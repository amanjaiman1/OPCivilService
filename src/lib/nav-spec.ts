/* ════════════════════════════════════════════════════════════════
   THE NAVIGATION, AS DATA
   Every page in the menu, section by section, with icons named rather
   than imported, so the web (lib/nav.ts, lucide-react) and the native
   app (lucide-react-native) draw the same menu from one list. Nothing
   here touches the DOM or React.
   ════════════════════════════════════════════════════════════════ */

/** The Lucide icons the navigation uses, by their Lucide names. */
export type NavIconName =
  | "LayoutDashboard"
  | "NotebookPen"
  | "Route"
  | "Newspaper"
  | "Repeat"
  | "TriangleAlert"
  | "Flame"
  | "Layers"
  | "BarChart3"
  | "Network"
  | "CalendarCheck"
  | "BookLock"
  | "ListChecks"
  | "Target"
  | "BookOpen"
  | "Sparkles"
  | "HeartPulse"
  | "Moon"
  | "Footprints"
  | "Scale"
  | "Smartphone"
  | "Settings";

export interface NavSpecItem {
  label: string;
  href: string;
  icon: NavIconName;
  short: string; // for command palette keyword / tooltip
  /** A one-word name for tight spaces (the phone's bottom bar). */
  tab?: string;
}

export interface NavSpecGroup {
  label: string;
  items: NavSpecItem[];
  /** Drawn larger, as tiles, at the top of the sidebar. */
  prominent?: boolean;
}

/**
 * The first section: the five pages used every day, in the order the
 * sidebar, the phone's menu and search list them. They are also the pages
 * the app warms up in idle time (components/layout/app-shell.tsx).
 */
export const essentialNavSpec: NavSpecItem[] = [
  { label: "Roadmap", href: "/roadmap", icon: "Route", short: "Yearly, monthly and weekly plans", tab: "Roadmap" },
  { label: "Short Term Goals", href: "/goals", icon: "Target", short: "What you're chasing", tab: "Goals" },
  { label: "My Habits", href: "/habits", icon: "ListChecks", short: "Track your habits", tab: "Habits" },
  { label: "My Health", href: "/wellbeing", icon: "HeartPulse", short: "Sleep, movement, reports & patterns", tab: "Health" },
  { label: "Daily Journal", href: "/journal", icon: "NotebookPen", short: "Browse daily records, topics and analysis", tab: "Journal" },
];

/** The second section: mock tests, the mistakes they turn up, and the news. */
export const practiceNavSpec: NavSpecItem[] = [
  { label: "Mock Analytics", href: "/mocks", icon: "BarChart3", short: "Test performance" },
  { label: "Mistake Tracker", href: "/mistakes", icon: "TriangleAlert", short: "Learn from errors" },
  { label: "Current Affairs", href: "/current-affairs", icon: "Newspaper", short: "News vault" },
];

/**
 * Every page in the navigation, section by section. Keep each page in
 * exactly one section, so highlighting and the browser tab's title always
 * find one entry.
 */
export const navGroupSpecs: NavSpecGroup[] = [
  { label: "Essentials", items: essentialNavSpec, prominent: true },
  { label: "Practice and current affairs", items: practiceNavSpec },
  {
    label: "Home and planning",
    items: [
      { label: "Home", href: "/dashboard", icon: "LayoutDashboard", short: "Daily priorities and overview" },
      { label: "Study Coach", href: "/coach", icon: "Sparkles", short: "Briefing and suggestions" },
    ],
  },
  {
    label: "Study tools",
    items: [
      { label: "Revision", href: "/revision", icon: "Repeat", short: "Spaced repetition", tab: "Revision" },
      { label: "Subject Progress", href: "/subjects", icon: "Layers", short: "Syllabus mastery" },
      { label: "Library", href: "/books", icon: "BookOpen", short: "Book progress" },
      { label: "Knowledge Graph", href: "/knowledge-graph", icon: "Network", short: "Connected concepts" },
    ],
  },
  {
    label: "Habits and personal",
    items: [
      { label: "Personal Diary", href: "/diary", icon: "BookLock", short: "Private writing" },
    ],
  },
  {
    label: "Analytics and reviews",
    items: [
      { label: "Study Heatmap", href: "/heatmap", icon: "Flame", short: "Consistency map" },
      { label: "Performance Review", href: "/performance-review", icon: "CalendarCheck", short: "Review a study period" },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Settings", href: "/settings", icon: "Settings", short: "Profile, exam, appearance, data & account" },
    ],
  },
];

/**
 * The four life metrics that have a page of their own. These are deliberately
 * kept out of `navGroupSpecs` — four more rows would crowd the sidebar — but
 * they still belong in the command palette, so that "running" or "weight"
 * typed into ⌘K goes straight there.
 */
export const metricNavSpec: NavSpecItem[] = [
  { label: "Sleep", href: "/wellbeing/sleep", icon: "Moon", short: "Every night, hours & quality over time" },
  { label: "Running", href: "/wellbeing/running", icon: "Footprints", short: "Distance run by day, week, month, year" },
  { label: "Weight", href: "/wellbeing/weight", icon: "Scale", short: "Weight trend and seven-day average" },
  { label: "Screen time", href: "/wellbeing/screen", icon: "Smartphone", short: "Where the hours leak" },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const allNavSpecs: NavSpecItem[] = navGroupSpecs.flatMap((g) => g.items);

/** Everything search should be able to reach. */
export const searchableNavSpecs: NavSpecItem[] = [...allNavSpecs, ...metricNavSpec];

export function findNavSpec(pathname: string): NavSpecItem | undefined {
  return allNavSpecs.find((i) => isActivePath(pathname, i.href));
}

/** Pages of the app that aren't in the navigation. */
const OTHER_PAGES: Record<string, string> = {
  "/announcements": "Announcements",
};

/** The page's name as the menu says it, or null for a page outside the app's list. */
export function appPageLabel(pathname: string): string | null {
  return (
    searchableNavSpecs.find((i) => i.href === pathname)?.label ??
    OTHER_PAGES[pathname] ??
    findNavSpec(pathname)?.label ??
    null
  );
}

/**
 * The browser tab's title for an app page: "Revision · DoOrDie". Every app
 * page shares one server-rendered shell, so without this every tab, history
 * entry and screen-reader page announcement said the same thing.
 */
export function appPageTitle(pathname: string): string {
  const label = appPageLabel(pathname);
  return label ? `${label} · DoOrDie` : "DoOrDie";
}
