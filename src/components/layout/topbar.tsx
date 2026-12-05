"use client";

import { AppLink as Link } from "./app-link";
import { warmOverlays } from "./overlays";
import { CalendarClock, Command, Menu, Search } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { RoutePending } from "./route-transition";
import { AccountMenu } from "@/components/account/account-menu";
import { useAccount } from "@/components/account/account-session";
import { NotificationCentre } from "@/components/notifications/centre";
import { Notifier } from "@/components/notifications/notifier";
import { IconButton } from "@/components/ui/button";
import { UpdateBanner, UpdateSlot } from "@/components/pwa/update-entry";
import { useChronicle } from "@/lib/store";
import { useMounted, useToday } from "@/lib/hooks";
import { daysBetween } from "@/lib/utils";

/**
 * The floating bar above the page. On a desktop it is mostly search: a wide
 * field that opens the command palette (⌘K / Ctrl+K), then the exam countdown
 * and the one loud action, logging today. The account and notifications live
 * on the rail there. On a phone the bar carries the menu, account and
 * notifications. The "How to fill" button isn't here: it belongs to the
 * page it explains, beside the page's title (walkthrough-button.tsx).
 */
export function Topbar({
  onOpenDrawer,
  drawerOpen,
  onOpenPalette,
  desktop,
}: {
  onOpenDrawer: () => void;
  drawerOpen: boolean;
  onOpenPalette: () => void;
  /** The rail is showing, with the account and notifications on it. */
  desktop: boolean;
}) {
  const profile = useChronicle((s) => s.profile);
  const { mode, user } = useAccount();
  const mounted = useMounted();
  const today = useToday();
  const daysLeft = mounted ? daysBetween(today, profile.examDate) : null;

  return (
    <header className="z-30 shrink-0 px-3 pt-3 lg:px-0 lg:pt-0">
      <div className="chrome-glass flex h-14 items-center gap-1.5 rounded-[1.25rem] px-2 sm:gap-2 lg:h-[3.75rem] lg:rounded-[1.4rem] lg:px-2.5">
        {!desktop && (
          <>
            <IconButton label="Open menu" aria-expanded={drawerOpen} aria-controls={drawerOpen ? "app-sidebar" : undefined} onClick={onOpenDrawer}>
              <Menu className="h-5 w-5" />
            </IconButton>
            {!user && (
              <Link href="/dashboard" aria-label="DoOrDie — Home" className="flex items-center gap-2 px-1">
                <BrandMark className="h-6 w-6" size={24} interactive />
                <span className="hidden font-brand text-[0.95rem] font-bold tracking-[-0.03em] text-paper min-[400px]:inline">DoOrDie</span>
              </Link>
            )}
          </>
        )}

        {/* Search: a wide field on a desktop, an icon on a phone. Both open
            the command palette, which jumps to any page. */}
        {desktop ? (
          <button
            type="button"
            onClick={onOpenPalette}
            onPointerEnter={() => warmOverlays("palette")}
            onFocus={() => warmOverlays("palette")}
            aria-keyshortcuts="Control+K Meta+K"
            className="group flex h-11 min-w-0 max-w-[44rem] flex-1 items-center gap-3 rounded-[1rem] px-3.5 text-left text-paper/60 transition-colors hover:bg-[var(--nav-hover)] hover:text-paper"
          >
            <Search className="h-[1.1rem] w-[1.1rem] shrink-0" />
            <span className="min-w-0 flex-1 truncate text-[0.9rem]">Search pages…</span>
            {/* Drawn, not typed: Poppins has no ⌘ glyph. */}
            <kbd className="hidden shrink-0 items-center gap-0.5 rounded-lg border border-line bg-card px-2 py-1 text-[0.62rem] font-semibold text-paper/60 shadow-soft sm:inline-flex">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
        ) : (
          <PendingSpace />
        )}

        {desktop && <PendingSpace />}

        {/* REVEL: a newer version waiting, in the bar's own space (components/pwa/update-entry.tsx). */}
        {desktop && <UpdateSlot desktop />}

        {daysLeft !== null && (
          <div className="hidden shrink-0 items-center gap-2 rounded-full border border-line bg-card px-3.5 py-2 shadow-soft md:flex">
            <CalendarClock className="h-3.5 w-3.5 text-accent" />
            <span className="tabular whitespace-nowrap text-xs text-paper/65">
              <span className="font-semibold text-paper">{Math.max(0, daysLeft)}</span> days to{" "}
              {profile.targetExam.replace("UPSC ", "")}
            </span>
          </div>
        )}

        {!desktop && (
          <>
            <UpdateSlot desktop={false} />
            <IconButton label="Search" onClick={onOpenPalette} onTouchStart={() => warmOverlays("palette")}>
              <Search className="h-5 w-5" />
            </IconButton>

            <NotificationCentre />
            <AccountMenu />
          </>
        )}

        {/* Mounted once, inside the authenticated shell, where notification
            delivery belongs. It renders nothing. Not in the demo: the sample
            account's reminders must never reach the device. */}
        {mode !== "demo" && <Notifier />}

      </div>
      {/* On a phone the update's words go under the bar, in the page's flow, so they cover nothing. */}
      {!desktop && <UpdateBanner />}
    </header>
  );
}

/**
 * The bar's free space, where a page change that takes longer than a glance
 * shows Three-Body (route-transition.tsx): the middle of the bar on a phone,
 * between the search and the countdown on a computer. Always the same
 * place, it never moves anything else and never takes a tap.
 */
function PendingSpace() {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center">
      <RoutePending />
    </div>
  );
}
