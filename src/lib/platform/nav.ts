import {
  BellRing,
  BookOpenText,
  Database,
  DatabaseBackup,
  History,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  ScrollText,
  SlidersHorizontal,
  SquareStack,
  Star,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "./roles";

/**
 * Release Studio exists only where Project DISCOVER does (in production only
 * once it is set to live: src/lib/discover/mode.ts). Read inline, so the build
 * replaces it and a production bundle carries no entry at all.
 */
const RELEASE_STUDIO = process.env.NEXT_PUBLIC_DISCOVER_MODE === "preview" || process.env.NEXT_PUBLIC_DISCOVER_MODE === "live";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown only to roles with this permission. The API refuses the rest anyway. */
  permission: Permission;
  description: string;
}

export const ADMIN_NAV: { label: string; items: AdminNavItem[] }[] = [
  {
    label: "Platform",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard, permission: "admin.access", description: "How the platform is doing" },
      { href: "/admin/resource-usage", label: "Resource usage", icon: Database, permission: "analytics.read", description: "Storage footprint and estimated sync transfer" },
      { href: "/admin/users", label: "Users", icon: Users, permission: "users.read", description: "Accounts, sign-ins and suspensions" },
      { href: "/admin/reviews", label: "Reviews", icon: Star, permission: "reviews.moderate", description: "Moderate what students wrote" },
      { href: "/admin/feedback", label: "Feedback", icon: MessageSquareText, permission: "feedback.manage", description: "Messages from students, and crash reports" },
    ],
  },
  {
    label: "Publishing",
    items: [
      { href: "/admin/announcements", label: "Announcements", icon: Megaphone, permission: "announcements.manage", description: "Messages inside the app" },
      { href: "/admin/notifications", label: "Notifications", icon: BellRing, permission: "analytics.read", description: "SIGNAL's Control Room, and notifications from the team" },
      { href: "/admin/popups", label: "Popup Studio", icon: SquareStack, permission: "popups.manage", description: "Designed campaigns, delivered at the right moment" },
      ...(RELEASE_STUDIO
        ? [{ href: "/admin/releases", label: "Release Studio", icon: BookOpenText, permission: "releases.manage" as const, description: "Product releases, told and published on purpose" }]
        : []),
      { href: "/admin/changelog", label: "Changelog", icon: ScrollText, permission: "changelog.manage", description: "Public product updates" },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/settings", label: "Platform settings", icon: SlidersHorizontal, permission: "settings.manage", description: "Reviews, display and notices" },
      { href: "/admin/access", label: "Admin access", icon: KeyRound, permission: "access.manage", description: "Who runs the platform" },
      { href: "/admin/audit", label: "Audit log", icon: History, permission: "audit.read", description: "Every administrative action" },
      { href: "/admin/data-guardian", label: "Data Guardian", icon: DatabaseBackup, permission: "recovery.manage", description: "Backups, verification and student-data recovery" },
    ],
  },
];

export const ADMIN_NAV_ITEMS = ADMIN_NAV.flatMap((g) => g.items);

export function activeAdminItem(pathname: string): AdminNavItem | undefined {
  return [...ADMIN_NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
}
