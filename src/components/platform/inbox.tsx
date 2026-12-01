"use client";

/* ════════════════════════════════════════════════════════════════
   FROM THE TEAM
   Announcements, the app-wide notice, "the team answered your
   feedback" and whether to invite a review, for the signed-in account. One database call when the app
   opens, then again:
   - the moment the team changes any of them, or this account reads,
     dismisses or answers one on another device (a live update, see
     live-updates.ts);
   - when a scheduled announcement starts or a running one ends, timed by
     the database's clock;
   - when the tab comes back after 15 minutes or more.
   No polling. Read and dismissed state is kept per account in the
   database (platform_announcement_reads), so it follows the person
   between devices.
   ════════════════════════════════════════════════════════════════ */

import { createContext, useContext } from "react";
import { usePlatformInboxController, type InboxPlatform, type InboxValue } from "@/lib/platform/inbox-controller";

export type { InboxValue } from "@/lib/platform/inbox-controller";

/* The calls, the timing and the read state are shared with the native app
   (lib/platform/inbox-controller.ts). The browser's part is saying when the
   tab is on screen: visible, or focused again. */
const BROWSER: InboxPlatform = {
  isOnScreen: () => document.visibilityState === "visible",
  onWake(callback) {
    document.addEventListener("visibilitychange", callback);
    window.addEventListener("focus", callback);
    return () => {
      document.removeEventListener("visibilitychange", callback);
      window.removeEventListener("focus", callback);
    };
  },
};

const InboxContext = createContext<InboxValue | null>(null);

/** Null without an account (this device only, or no Supabase). */
export const useInbox = () => useContext(InboxContext);

export function PlatformInbox({ userId, children }: { userId: string | null; children: React.ReactNode }) {
  const value = usePlatformInboxController({ userId, platform: BROWSER });
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}
