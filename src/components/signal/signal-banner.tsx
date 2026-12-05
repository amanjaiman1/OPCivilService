"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { Bell, CheckCircle2, Megaphone, Timer, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Priority } from "@/lib/notifications";

/* ════════════════════════════════════════════════════════════════
   SIGNAL LIVE — the banner
   A notification inside the open app, in the manner of the phone's own:
   at the top of a phone's screen (below the status bar and the notch),
   at the top right of a desktop's. One at a time. It goes away by itself
   after a few seconds, which never counts as reading it (it stays in the
   notification centre); a tap on its action does. Swipe it up or aside,
   or press its close button, to put it away sooner. Touching or focusing
   it holds it on screen.
   ════════════════════════════════════════════════════════════════ */

export interface BannerModel {
  id: string;
  kind: "reminder" | "group" | "acknowledgement" | "announcement" | "timer";
  categoryLabel: string;
  priority: Priority;
  title: string;
  body: string;
  /** A grouped banner's members, three at most. */
  lines?: string[];
  more?: number;
  actionLabel: string;
  /** Offer "Later" (an hour). */
  later: boolean;
}

const SHOW_MS: Record<Priority, number> = { critical: 12_000, high: 9_000, normal: 8_000, low: 7_000 };

const ICON = {
  reminder: Bell,
  group: Bell,
  acknowledgement: CheckCircle2,
  announcement: Megaphone,
  timer: Timer,
} as const;

export function SignalBanner({
  banner,
  onAction,
  onLater,
  onClose,
}: {
  banner: BannerModel | null;
  onAction: () => void;
  onLater: () => void;
  /** Gone by itself, swiped, or closed: never read. */
  onClose: (how: "timeout" | "swipe" | "close") => void;
}) {
  return (
    <div
      // Above the page and its dock, below dialogs' own toasts; never covering the status bar.
      className="pointer-events-none fixed inset-x-0 top-0 z-[74] flex justify-center px-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:inset-x-auto sm:right-4 sm:top-4 sm:block sm:px-0 sm:pt-0"
    >
      <AnimatePresence initial={false}>
        {banner && <Card key={banner.id} banner={banner} onAction={onAction} onLater={onLater} onClose={onClose} />}
      </AnimatePresence>
    </div>
  );
}

function Card({ banner, onAction, onLater, onClose }: { banner: BannerModel; onAction: () => void; onLater: () => void; onClose: (how: "timeout" | "swipe" | "close") => void }) {
  const reduced = useReducedMotion();
  const [held, setHeld] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Goes by itself, unless it's being read (hovered, touched or focused).
  useEffect(() => {
    if (held) return;
    const id = window.setTimeout(() => closeRef.current("timeout"), SHOW_MS[banner.priority]);
    return () => window.clearTimeout(id);
  }, [held, banner.priority]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y < -36 || Math.abs(info.offset.x) > 90 || info.velocity.y < -400) onClose("swipe");
  };

  const Icon = ICON[banner.kind];
  const urgent = banner.priority === "critical";
  return (
    <motion.section
      role={urgent ? "alert" : "status"}
      aria-live={urgent ? "assertive" : "polite"}
      aria-label={`${banner.categoryLabel}: ${banner.title}`}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -18, scale: 0.98, transition: { duration: 0.18 } }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      drag={reduced ? false : true}
      dragSnapToOrigin
      dragElastic={0.35}
      onDragEnd={onDragEnd}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose("close");
      }}
      className={cn(
        "glass-overlay pointer-events-auto w-full max-w-[26rem] select-none rounded-[1.6rem] border border-line p-3 shadow-lift sm:w-[24rem]",
        urgent && "border-danger/35",
      )}
      data-signal-banner={banner.kind}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[0.85rem]",
            urgent ? "bg-danger/10 text-danger" : banner.kind === "acknowledgement" ? "bg-positive/10 text-positive" : "bg-accent/[0.12] text-accent",
          )}
        >
          <Icon className="h-[1.05rem] w-[1.05rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/45">
            <span className="truncate">DoOrDie · {banner.categoryLabel}</span>
            <span aria-hidden>·</span>
            <span className="shrink-0 normal-case tracking-normal">now</span>
          </p>
          <p className="mt-0.5 text-sm font-semibold leading-snug tracking-snugg text-paper">{banner.title}</p>
          {banner.lines?.length ? (
            <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-paper/60">
              {banner.lines.map((l) => (
                <li key={l} className="truncate">
                  {l}
                </li>
              ))}
              {banner.more ? <li className="text-paper/40">and {banner.more} more</li> : null}
            </ul>
          ) : (
            banner.body && <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-paper/60">{banner.body}</p>
          )}
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onAction}
              className="rounded-full bg-accent px-3 py-1.5 text-[0.72rem] font-semibold text-accent-fg shadow-accent transition-[filter] hover:brightness-[1.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              {banner.actionLabel}
            </button>
            {banner.later && (
              <button
                type="button"
                onClick={onLater}
                className="lg-clear rounded-full px-3 py-1.5 text-[0.72rem] font-semibold text-paper/75 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Later
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onClose("close")}
          aria-label="Close notification"
          className="lg-clear -mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-paper/50 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </motion.section>
  );
}
