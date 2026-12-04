"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { motion } from "framer-motion";
import { useAccount } from "@/components/account/account-session";
import { useCapture } from "@/components/capture/capture-provider";
import { draftDates, subscribeDrafts } from "@/components/capture/draft-store";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useReducedMotion } from "@/components/tour/kit";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { canAccessFeature } from "@/lib/features";
import { INVITE, closeRingEnds, closesRing, dockLayout, entryButtonName, entryLabel, quickActionsName, todayState, type TodayState } from "@/lib/dock-today";
import { useMatchMedia, useToday } from "@/lib/hooks";
import { isActivePath } from "@/lib/nav";
import type { PlacedRadialAction } from "@/lib/radial-actions";
import { badgeText, wheelBadges, wheelOrigin, type ScreenBox } from "@/lib/radial-wheel";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { cn } from "@/lib/utils";
import { AppLink } from "./app-link";
import { HomeFace, NoteFace, useArrival } from "./dock-glyphs";
import { QuickActionsFace } from "./dock-quick";
import { DockTodayFace } from "./dock-today";
import { RadialActionWheel, WheelScrim, type WheelCloseReason, type WheelOrigin } from "./radial-action-wheel";
import { useRadialActions } from "./use-radial-actions";
import wheelStyles from "./radial-action-wheel.module.css";
import styles from "./bottom-nav.module.css";

/**
 * An element's box where the layout puts it, before any transform on it or
 * on its ancestors up to `root` (which has none: the capsule). Read once, as
 * the wheel opens or closes, never while anything moves.
 */
function restingBox(el: HTMLElement, root: HTMLElement): ScreenBox {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    left += node.offsetLeft;
    top += node.offsetTop;
    const parent = node.offsetParent as HTMLElement | null;
    if (parent && parent !== root) {
      left += parent.clientLeft;
      top += parent.clientTop;
    }
    node = parent;
  }
  if (node !== root) return el.getBoundingClientRect();
  const r = root.getBoundingClientRect();
  return { left: r.left + root.clientLeft + left, top: r.top + root.clientTop + top, width: el.offsetWidth, height: el.offsetHeight };
}

/** This tab's unfinished Daily Capture drafts for the account, newest first, as one string (stable for React). */
function useDraftDays(accountId: string): string[] {
  const joined = useSyncExternalStore(
    subscribeDrafts,
    () => draftDates(accountId).join(","),
    () => "",
  );
  return joined ? joined.split(",") : [];
}

/**
 * The dock, on every screen size: Home; the Crown in the middle, which
 * opens Your day (Daily Capture) in one press; Personal note, which opens
 * the Personal Diary; and, beside the capsule on its left, the
 * quick-actions button, which opens the radial command wheel (Add entry at
 * its centre, My day, Focus, Echo and Help & feedback round it). Alt+N
 * opens Daily Capture from anywhere.
 *
 * The Crown (dock-today.tsx) is an orb rising out of the dock over a glass
 * nameplate that says what the press finds: Add entry, Update today once
 * today's journal has an entry, Continue entry while a draft waits. For an
 * account without Daily Capture the middle is the plain Plus, which opens
 * the wheel, as it used to. Home and Personal note are drawn and animated
 * in dock-glyphs.tsx: each plays its arrival when its page opens.
 *
 * The wheel closes when its button is pressed again, on Escape, on a tap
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
  const capture = useCapture();
  const desktop = useMatchMedia("(min-width: 1024px)");
  const reduce = useReducedMotion();
  const home = canAccessFeature(access, "dashboard");
  const homeActive = isActivePath(pathname, "/dashboard");
  // Personal note: the Personal Diary, for an account that has it.
  const note = canAccessFeature(access, "diary");
  const noteActive = isActivePath(pathname, "/diary");
  const hasWheel = actions.length > 0;
  // The Crown when the account has Daily Capture; the plain Plus (opening the wheel) otherwise.
  const entry = capture.available;
  const visible = home || hasWheel || note || entry;
  const layout = dockLayout({ home, wheel: hasWheel, capture: entry, note });
  const hydrated = useHasHydrated();
  const today = useToday();
  const logged = useChronicle((s) => s.journal.some((e) => e.date === today));
  const state = todayState(hydrated, logged);
  const drafts = useDraftDays(accountId);
  const draftDay = hydrated ? (drafts[0] ?? null) : null;
  const words = entryLabel(state, Boolean(draftDay));

  const ids = useId();
  const triggerId = `${ids}quick`;
  const wheelId = `${ids}wheel`;
  // What opens the wheel: the quick-actions button beside the Crown, or the plain Plus.
  const triggerRef = useRef<HTMLButtonElement>(null);
  const crownRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const capsuleRef = useRef<HTMLDivElement>(null);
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

  // The page keeps clear of the dock: <html> says which controls it has (with
  // the Crown, its orb stands above the capsule: globals.css), and how wide it
  // is, for Focus's minimized capsule beside it. The width is read when the
  // dock's size changes (a layout, a breakpoint), never while anything moves.
  const layoutKey = layout.key;
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.dataset.quickActionsDock = layoutKey;
    const capsule = capsuleRef.current;
    const publish = (width: number) => root.style.setProperty("--quick-actions-w", `${Math.round(width)}px`);
    let observer: ResizeObserver | null = null;
    if (capsule) {
      publish(capsule.offsetWidth);
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(([e]) => publish(e.borderBoxSize?.[0]?.inlineSize ?? capsule.offsetWidth));
        observer.observe(capsule);
      }
    }
    return () => {
      observer?.disconnect();
      delete root.dataset.quickActionsDock;
      root.style.removeProperty("--quick-actions-w");
    };
  }, [visible, layoutKey]);

  /**
   * Where the wheel's button is from the wheel's centre: the wheel rises from
   * it and falls back into it. It's measured where it rests in the dock, not
   * where the pointer has lifted it or a press has squeezed it for that moment,
   * so the wheel always lands on the same point.
   */
  const measure = useCallback((): WheelOrigin => {
    const trigger = triggerRef.current;
    const capsule = capsuleRef.current;
    const anchor = trigger && capsule ? restingBox(trigger, capsule) : trigger?.getBoundingClientRect();
    const slot = slotRef.current?.getBoundingClientRect();
    if (!anchor || !slot) return { x: 0, y: 0 };
    return wheelOrigin(anchor, slot);
  }, []);

  const close = useCallback(
    (reason: WheelCloseReason) => {
      if (!openRef.current) return;
      openRef.current = false;
      // Focus in the wheel goes back to its button before the wheel goes inert,
      // so it's never lost; a dialog opening now notes the button to return to.
      const wheel = document.getElementById(wheelId);
      if (reason === "escape" || (wheel && wheel.contains(document.activeElement))) triggerRef.current?.focus({ preventScroll: true });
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
      // The wheel's button takes focus first, so what the action opens gives it back there when it closes.
      triggerRef.current?.focus({ preventScroll: true });
      close("action");
      action.run();
    },
    [close],
  );

  const prepare = () => {
    for (const a of actions) a.prepare?.();
  };

  /** The Crown: Your day, on the day of the newest unfinished draft when there is one, else today. */
  const openEntry = () => {
    close("entry");
    capture.open(draftDay ? { date: draftDay } : {});
  };

  // Each page arrived at, while today's entry is missing, plays the
  // invitation once from the start, after any dialog over it has gone; it
  // ends by itself in about four seconds. A dialog opening stops it.
  useEffect(() => {
    if (!entry || state !== "waiting" || reduce || covered || draftDay) {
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
  }, [pathname, state, accountId, today, entry, reduce, covered, draftDay]);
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
    const done = window.setTimeout(() => setCelebrating(false), closeRingEnds() * 1000 + 250);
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
  const waiting = actions.filter((a) => a.unread > 0).map((a) => a.ariaLabel);
  // "Tuesday 1 December": the browser's own formatting, so the dock, on every page, carries no date library.
  const draftLabel = draftDay ? (draftDay === today ? "today" : new Date(`${draftDay}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })) : null;
  const wheelButton = {
    ref: triggerRef,
    id: triggerId,
    type: "button" as const,
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
    "aria-controls": used ? wheelId : undefined,
    "data-testid": "quick-actions-plus",
    onClick: () => (openRef.current ? close("toggle") : openWheel()),
    onPointerEnter: prepare,
    onFocus: prepare,
    whileTap: reduce ? undefined : { scale: 0.9 },
    transition: { type: "spring" as const, stiffness: 700, damping: 32 },
  };

  return (
    <nav
      data-quick-actions
      aria-label="Dock"
      data-wheel={open ? "open" : resting ? undefined : "closing"}
      data-crown={layout.crown ? "" : undefined}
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
      <div ref={capsuleRef} className={cn(styles.dock, layout.crown && styles.withCrown, layout.single && styles.single)} data-layout={layout.key}>
        {layout.quick && (
          <motion.button {...wheelButton} aria-label={quickActionsName({ open, waiting })} title="Quick actions" className={styles.quick}>
            <QuickActionsFace open={open} badge={badges.plus} />
          </motion.button>
        )}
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
        {entry ? (
          <motion.button
            ref={crownRef}
            type="button"
            aria-label={entryButtonName({ state, draft: Boolean(draftDay), draftDay: draftLabel })}
            aria-haspopup="dialog"
            aria-keyshortcuts="Alt+N"
            data-testid="dock-add-entry"
            onClick={openEntry}
            onPointerEnter={capture.prepare}
            onFocus={capture.prepare}
            data-today={state}
            data-entry={draftDay ? "draft" : state === "done" ? "update" : "add"}
            whileTap={reduce ? undefined : { scale: 0.96 }}
            transition={{ type: "spring", stiffness: 700, damping: 32 }}
            className={cn(styles.action, styles.plus, styles.crown)}
          >
            <DockTodayFace
              state={state}
              inviting={inviting}
              inviteKey={inviteKey}
              celebrating={celebrating}
              words={words}
              celebrate={{ from: entryLabel("waiting", Boolean(draftDay)), to: words }}
            />
          </motion.button>
        ) : (
          hasWheel && (
            <motion.button {...wheelButton} aria-label={quickActionsName({ open, waiting })} className={cn(styles.action, styles.plus)}>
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
          )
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
