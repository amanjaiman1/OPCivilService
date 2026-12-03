"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { motion } from "framer-motion";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useReducedMotion } from "@/components/tour/kit";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { canAccessFeature } from "@/lib/features";
import { CLOSE_RING, INVITE, closesRing, todayButtonName, todayState, type TodayState } from "@/lib/dock-today";
import { useMatchMedia, useToday } from "@/lib/hooks";
import { isActivePath } from "@/lib/nav";
import type { PlacedRadialAction } from "@/lib/radial-actions";
import { badgeText, wheelBadges } from "@/lib/radial-wheel";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { cn } from "@/lib/utils";
import { AppLink } from "./app-link";
import { HomeFace, NoteFace, useArrival } from "./dock-glyphs";
import { DockTodayFace } from "./dock-today";
import { RadialActionWheel, WheelScrim, type WheelCloseReason, type WheelOrigin } from "./radial-action-wheel";
import { useRadialActions } from "./use-radial-actions";
import wheelStyles from "./radial-action-wheel.module.css";
import styles from "./bottom-nav.module.css";

/**
 * The dock, on every screen size: Home; "Log today", the button that
 * opens the radial command wheel over it, in the middle; and Personal
 * note, which opens the Personal Diary. The wheel's centre opens Daily
 * Capture and its bottom sector Help & feedback; Alt+N still opens Daily
 * Capture directly. The button says what it's for and how today stands
 * (dock-today.tsx); for an account without Daily Capture it's the plain
 * Plus it used to be. Home and Personal note are drawn and animated in
 * dock-glyphs.tsx: each plays its arrival when its page opens.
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
  // Personal note: the Personal Diary, for an account that has it.
  const note = canAccessFeature(access, "diary");
  const noteActive = isActivePath(pathname, "/diary");
  const hasWheel = actions.length > 0;
  const visible = home || hasWheel || note;
  const controls = Number(home) + Number(hasWheel) + Number(note);
  // "Log today" when the wheel's centre is Daily Capture; the plain Plus otherwise.
  const capture = actions.some((a) => a.id === "capture");
  const hydrated = useHasHydrated();
  const today = useToday();
  const logged = useChronicle((s) => s.journal.some((e) => e.date === today));
  const state = todayState(hydrated, logged);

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
  // The invitation: played on arriving at a page while today is empty, once.
  const [inviteKey, setInviteKey] = useState(0);
  const [inviting, setInviting] = useState(false);
  const invitedOn = useRef<string | null>(null);
  const inviteEnds = useRef<number | undefined>(undefined);
  // The ring closing: only when today is logged while the page is open, and
  // only where it can be seen, so it waits for Daily Capture to close.
  const [celebrating, setCelebrating] = useState(false);
  const [celebrationDue, setCelebrationDue] = useState(false);
  const covered = useSyncExternalStore(subscribeOverlays, hasOpenOverlay, () => false);
  const lastState = useRef<{ state: TodayState; since: number; account: string } | null>(null);
  // Home and Personal note play their arrival as their page opens, once any dialog over it has gone.
  const homeArrival = useArrival(homeActive, pathname, covered);
  const noteArrival = useArrival(noteActive, pathname, covered);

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

  // Each page arrived at, while today's entry is missing, plays the
  // invitation once from the start, after any dialog over it has gone; it
  // ends by itself in about four seconds. A dialog opening stops it.
  useEffect(() => {
    if (!capture || state !== "waiting" || reduce || covered) {
      setInviting(false);
      return;
    }
    const visit = `${accountId}|${today}|${pathname}`;
    if (invitedOn.current === visit) return;
    invitedOn.current = visit;
    setInviteKey((k) => k + 1);
    setInviting(true);
    window.clearTimeout(inviteEnds.current);
    inviteEnds.current = window.setTimeout(() => setInviting(false), (INVITE.delay + INVITE.duration) * 1000 + 150);
  }, [pathname, state, accountId, today, capture, reduce, covered]);
  useEffect(() => () => window.clearTimeout(inviteEnds.current), []);
  // Opening the wheel ends it; closing it again doesn't replay it.
  useEffect(() => {
    if (open) setInviting(false);
  }, [open]);

  // Today logged while the page is open (here or on another device) closes
  // the ring. Loading the account, or switching to another, doesn't.
  useEffect(() => {
    const now = performance.now();
    const prev = lastState.current;
    if (prev && prev.state === state && prev.account === accountId) return;
    lastState.current = { state, since: now, account: accountId };
    setCelebrationDue(closesRing(prev, { state, at: now, account: accountId }));
  }, [state, accountId]);
  useEffect(() => {
    if (!celebrationDue || covered) return;
    setCelebrationDue(false);
    setCelebrating(true);
  }, [celebrationDue, covered]);
  useEffect(() => {
    if (!celebrating) return;
    const done = window.setTimeout(() => setCelebrating(false), (CLOSE_RING.check.delay + CLOSE_RING.check.duration) * 1000 + 400);
    return () => window.clearTimeout(done);
  }, [celebrating]);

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
  const plusLabel = capture
    ? todayButtonName({ open, state, waiting: waiting.map((a) => a.ariaLabel) })
    : ["Quick actions", ...waiting.map((a) => a.ariaLabel)].join(". ");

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
            label="Quick actions"
            reduce={reduce}
            phone={!desktop}
            onSelect={select}
            onDismiss={close}
            onRest={setResting}
          />
        )}
      </div>
      <div className={cn(styles.dock, capture && styles.withToday, controls === 1 && styles.single)} data-first={!home && capture ? "today" : undefined}>
        {home && (
          <AppLink
            href="/dashboard"
            aria-label="Home"
            aria-current={homeActive ? "page" : undefined}
            onClick={() => close("home")}
            data-dock-button=""
            className={cn(styles.action, styles.home)}
          >
            <span className={styles.icon}>
              <HomeFace current={homeActive} arrival={homeArrival} />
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
            data-today={capture ? state : undefined}
            whileTap={reduce ? undefined : { scale: capture ? 0.96 : 0.9 }}
            transition={{ type: "spring", stiffness: 700, damping: 32 }}
            className={cn(styles.action, styles.plus, capture && styles.today)}
          >
            {capture ? (
              <DockTodayFace state={state} open={open} inviting={inviting} inviteKey={inviteKey} celebrating={celebrating} badge={badges.plus} />
            ) : (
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
            )}
          </motion.button>
        )}
        {note && (
          <AppLink
            href="/diary"
            aria-label="Personal note"
            title="Personal note"
            aria-current={noteActive ? "page" : undefined}
            onClick={() => close("note")}
            data-dock-button=""
            className={cn(styles.action, styles.note)}
          >
            <span className={styles.icon}>
              <NoteFace current={noteActive} arrival={noteArrival} />
            </span>
          </AppLink>
        )}
      </div>
    </nav>
  );
}
