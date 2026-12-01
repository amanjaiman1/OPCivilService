import {
  LayoutDashboard,
  NotebookPen,
  Route,
  Newspaper,
  Repeat,
  TriangleAlert,
  Flame,
  Layers,
  BarChart3,
  Network,
  CalendarCheck,
  BookLock,
  ListChecks,
  Target,
  BookOpen,
  Sparkles,
  HeartPulse,
  Moon,
  Footprints,
  Scale,
  Smartphone,
  Settings,
  type LucideIcon,
} from "lucide-react";
import {
  essentialNavSpec,
  isActivePath,
  metricNavSpec,
  navGroupSpecs,
  practiceNavSpec,
  type NavIconName,
  type NavSpecItem,
} from "./nav-spec";

// The navigation itself is data in lib/nav-spec.ts, shared with the native
// app. This file gives it the web's icons.
export { appPageTitle, isActivePath } from "./nav-spec";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  short: string; // for command palette keyword / tooltip
  /** A one-word name for tight spaces (the phone's bottom bar). */
  tab?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
  /** Drawn larger, as tiles, at the top of the sidebar. */
  prominent?: boolean;
}

/** Every icon the navigation names, as the web draws it. */
export const NAV_ICONS: Record<NavIconName, LucideIcon> = {
  LayoutDashboard,
  NotebookPen,
  Route,
  Newspaper,
  Repeat,
  TriangleAlert,
  Flame,
  Layers,
  BarChart3,
  Network,
  CalendarCheck,
  BookLock,
  ListChecks,
  Target,
  BookOpen,
  Sparkles,
  HeartPulse,
  Moon,
  Footprints,
  Scale,
  Smartphone,
  Settings,
};

const withIcon = (item: NavSpecItem): NavItem => ({ ...item, icon: NAV_ICONS[item.icon] });

/**
 * The first section: the five pages used every day, in the order the
 * sidebar, the phone's menu and search list them. They are also the pages
 * the app warms up in idle time (components/layout/app-shell.tsx).
 */
export const essentialNavItems: NavItem[] = essentialNavSpec.map(withIcon);

/** The second section: mock tests, the mistakes they turn up, and the news. */
export const practiceNavItems: NavItem[] = practiceNavSpec.map(withIcon);

/**
 * Every page in the navigation, section by section. Keep each page in
 * exactly one section, so highlighting and the browser tab's title always
 * find one entry.
 */
export const navGroups: NavGroup[] = navGroupSpecs.map((group) => ({
  ...group,
  items:
    group.items === essentialNavSpec ? essentialNavItems
    : group.items === practiceNavSpec ? practiceNavItems
    : group.items.map(withIcon),
}));

/** The four life metrics with a page of their own, for search (see lib/nav-spec.ts). */
export const metricNavItems: NavItem[] = metricNavSpec.map(withIcon);

export const allNavItems: NavItem[] = navGroups.flatMap((g) => g.items);

/** Everything the command palette should be able to reach. */
export const searchableNavItems: NavItem[] = [...allNavItems, ...metricNavItems];

export function findNavItem(pathname: string): NavItem | undefined {
  return allNavItems.find((i) => isActivePath(pathname, i.href));
}
