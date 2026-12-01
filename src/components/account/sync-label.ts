import {
  Check,
  CloudOff,
  FlaskConical,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { AccountMode } from "@/lib/account/session";
import { describeSync as describe, type SyncIcon, type SyncLabel as SharedLabel, type SyncView } from "@/lib/account/sync-label";

/* The wording is shared with the native app: lib/account/sync-label.ts. */

const ICONS: Record<SyncIcon, LucideIcon> = { Check, CloudOff, FlaskConical, HardDrive, RefreshCw, ShieldCheck, TriangleAlert };

export interface SyncLabel extends Omit<SharedLabel, "icon"> {
  icon: LucideIcon;
}

/** One phrasing of the sync state, shared by the menu and the settings page. */
export function describeSync(sync: SyncView, mode: AccountMode): SyncLabel {
  const label = describe(sync, mode);
  return { ...label, icon: ICONS[label.icon] };
}

// Shared with the native app's avatar.
export { initialsOf } from "@/lib/initials";
