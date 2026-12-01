"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { motion } from "framer-motion";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useReducedMotion } from "@/components/tour/kit";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { canAccessFeature } from "@/lib/features";
import { useMatchMedia } from "@/lib/hooks";
import { isActivePath } from "@/lib/nav";
import type { PlacedRadialAction } from "@/lib/radial-actions";
import { badgeText, wheelBadges } from "@/lib/radial-wheel";
import { cn } from "@/lib/utils";
import { AppLink } from "./app-link";
import { RadialActionWheel, WheelScrim, type WheelCloseReason, type WheelOrigin } from "./radial-action-wheel";
import { useRadialActions } from "./use-radial-actions";
import wheelStyles from "./radial-action-wheel.module.css";
import styles from "./bottom-nav.module.css";

/**
 * The dock, on every screen size: Home, and a Plus that opens the radial
 * command wheel over it. The wheel's centre opens Daily Capture and its
 * bottom sector Help & feedback; Alt+N still opens Daily Capture directly.
 *
 * The wheel closes when the Plus is pressed again, on Escape, on a tap
 * outside it, on Home, once an action is chosen, on another page, when a
 * dialog or a walkthrough opens, and when the account changes. It isn't a
 * dialog itself, so nothing that checks for an open one (Daily Capture,
 * search, the shortcuts) is ever held up by it: they open, and it gives way.
 */
export function QuickActionsDock() {
  const pathname = usePathname();
  const access = useFeatureAccess();
  const { accountId } = useAccount();
  const { isOpen: walkthroughOpen } = useWalkthrough();
  const actions = useRadialActions();
  const desktop = useMatchMedia("(min-width: 1024px)");
  const reduce = useReducedMotion();
  const home = canAccessFeature(access, "dashboard");
  const homeActive = isActivePath(pathname, "/dashboard");
  const hasWheel = actions.length > 0;
  const visible = home || hasWheel;

  const ids = useId();
  const plusId = `${ids}plus`;
  const wheelId = `${ids}wheel`;
  const plusRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  const [open, setOpen] = useState(false);
  // Mounted from its first opening on, so it can animate closed afterwards.
  const [used, setUsed] = useState(false);
  const [resting, setResting] = useState(true);
  const [origin, setOrigin] = useState<WheelOrigin>({ x: 0, y: 0 });

  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.dataset.quickActionsDock = "true";
    return () => {
      delete root.dataset.quickActionsDock;
    };
  }, [visible]);

  /** Where the Plus is from the wheel's centre: the wheel rises from it and falls back into it. */
  const measure = useCallback((): WheelOrigin => {
    const plus = plusRef.current?.getBoundingClientRect();
    const slot = slotRef.current?.getBoundingClientRect();
    if (!plus || !slot) return { x: 0, y: 0 };
    return {
      x: Math.round(plus.left + plus.width / 2 - (slot.left + slot.width / 2)),
      y: Math.round(plus.top + plus.height / 2 - (slot.top + slot.height / 2)),
    };
  }, []);

  const close = useCallback(
    (reason: WheelCloseReason) => {
      if (!openRef.current) return;
      openRef.current = false;
      // Focus in the wheel goes back to the Plus before the wheel goes inert,
      // so it's never lost; a dialog opening now notes the Plus to return to.
      const wheel = document.getElementById(wheelId);
      if (reason === "escape" || (wheel && wheel.contains(document.activeElement))) plusRef.current?.focus({ preventScroll: true });
      setOrigin(measure());
      setOpen(false);
    },
    [measure, wheelId],
  );

  const openWheel = useCallback(() => {
    if (openRef.current || hasOpenOverlay() || walkthroughOpen) return;
    openRef.current = true;
    setOrigin(measure());
    setUsed(true);
    setResting(false);
    setOpen(true);
  }, [measure, walkthroughOpen]);

  const select = useCallback(
    (action: PlacedRadialAction) => {
      // The Plus takes focus first, so what the action opens gives it back there when it closes.
      plusRef.current?.focus({ preventScroll: true });
      close("action");
      action.run();
    },
    [close],
  );

  const prepare = () => {
    for (const a of actions) a.prepare?.();
  };

  // Another page, another account, a walkthrough, or nothing left to offer closes it.
  useEffect(() => close("route"), [pathname, close]);
  useEffect(() => close("account"), [accountId, close]);
  useEffect(() => {
    if (walkthroughOpen) close("walkthrough");
  }, [walkthroughOpen, close]);
  useEffect(() => {
    if (!hasWheel) close("account");
  }, [hasWheel, close]);

  // A dialog opening over it (Daily Capture from Alt+N, an invitation…) closes
  // it. Search isn't a dialog on the stack: its shortcut, pressed in the
  // wheel, closes it first (radial-action-wheel.tsx).
  useEffect(() => {
    if (!open) return;
    return subscribeOverlays(() => {
      if (hasOpenOverlay()) close("overlay");
    });
  }, [open, close]);

  // Escape closes it from anywhere, not only from inside it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      close("escape");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!visible) return null;

  const badges = wheelBadges(open, actions);
  const waiting = actions.filter((a) => a.unread > 0);
  // Closed, the Plus is the only place what's waiting can be seen, so its name says it too.
  const plusLabel = ["Quick actions", ...waiting.map((a) => a.ariaLabel)].join(". ");

  return (
    <nav
      data-quick-actions
      aria-label="Dock"
      data-wheel={open ? "open" : resting ? undefined : "closing"}
      className={cn(styles.wrap, "pointer-events-none fixed inset-x-0 flex items-center justify-center")}
    >
      {used && <WheelScrim open={open} reduce={reduce} phone={!desktop} onDismiss={close} />}
      <div ref={slotRef} className={wheelStyles.slot}>
        {used && (
          <RadialActionWheel
            id={wheelId}
            open={open}
            actions={actions}
            origin={origin}
            labelledBy={plusId}
            reduce={reduce}
            phone={!desktop}
            onSelect={select}
            onDismiss={close}
            onRest={setResting}
          />
        )}
      </div>
      <div className={cn(styles.dock, (!home || !hasWheel) && styles.single)}>
        {home && (
          <AppLink
            href="/dashboard"
            aria-label="Home"
            aria-current={homeActive ? "page" : undefined}
            onClick={() => close("home")}
            className={cn(styles.action, styles.home)}
          >
            <span className={styles.icon}>
              <HomeGlyph />
            </span>
          </AppLink>
        )}
        {hasWheel && (
          <motion.button
            ref={plusRef}
            id={plusId}
            type="button"
            aria-label={plusLabel}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={used ? wheelId : undefined}
            data-testid="quick-actions-plus"
            onClick={() => (openRef.current ? close("toggle") : openWheel())}
            onPointerEnter={prepare}
            onFocus={prepare}
            whileTap={reduce ? undefined : { scale: 0.9 }}
            transition={{ type: "spring", stiffness: 700, damping: 32 }}
            className={cn(styles.action, styles.plus)}
          >
            <span className={styles.icon}>
              {/* Turns an eighth of the way round into a ×, and back. */}
              <motion.span
                className={styles.turn}
                initial={false}
                animate={{ rotate: open ? 45 : 0 }}
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 24 }}
              >
                <Plus aria-hidden strokeWidth={2.4} />
              </motion.span>
              {badges.plus > 0 && (
                <span aria-hidden className={styles.badge}>
                  {badgeText(badges.plus)}
                </span>
              )}
            </span>
          </motion.button>
        )}
      </div>
    </nav>
  );
}

/** A filled house with its door open to the ground, drawn for the dock. */
function HomeGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false">
      <path
        d="M12 3.2 3.4 10.4V19.4A1.6 1.6 0 0 0 5 21H9V15.4A1.4 1.4 0 0 1 10.4 14H13.6A1.4 1.4 0 0 1 15 15.4V21H19A1.6 1.6 0 0 0 20.6 19.4V10.4Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
