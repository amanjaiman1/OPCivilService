"use client";

import { forwardRef, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { motion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";
import type { PlacedRadialAction } from "@/lib/radial-actions";
import {
  CLOSE,
  DIVIDER_ANGLES,
  OPEN,
  RADIUS,
  REDUCED_FADE,
  badgeText,
  dividerLine,
  sectorLayout,
  sectorPath,
  wheelBadges,
  wheelFocusTarget,
  type OuterPosition,
  type WheelPosition,
} from "@/lib/radial-wheel";
import styles from "./radial-action-wheel.module.css";

/* ════════════════════════════════════════════════════════════════
   THE RADIAL COMMAND WHEEL
   What the dock's quick-actions button opens (the plain Plus, for an
   account without Daily Capture): one circle with a central button and
   four sectors between the arms of an X. The centre says "Add entry"
   in words under its plus; My day is above it, Focus to the right,
   Help below and Echo to the left. It rises out of its button, turning
   slightly as it grows; its rim lights and its arms draw out from the
   centre; the central button settles; then the icons and labels arrive.
   Closing runs it back into the button. Every value is a spring or a short
   tween on transform and opacity, driven outside React, so nothing
   re-renders while it moves, and any change of mind mid-way simply
   turns it round.

   It's a menu: the quick-actions button is its button, the actions are
   its items, the arrow keys move between them the way they point, Escape
   and Tab close it. Free sectors are drawn, never focusable. The geometry and the
   timings are in lib/radial-wheel.ts; what each position holds, in
   lib/radial-actions.ts.
   ════════════════════════════════════════════════════════════════ */

/** Why the wheel closed. */
export type WheelCloseReason =
  | "toggle"
  | "escape"
  | "tab"
  | "key"
  | "outside"
  | "home"
  | "note"
  | "entry"
  | "action"
  | "route"
  | "overlay"
  | "walkthrough"
  | "account";

/** The Plus's centre, measured from the wheel's centre, in pixels: where it rises from and falls back to. */
export interface WheelOrigin {
  x: number;
  y: number;
}

interface WheelProps {
  id: string;
  open: boolean;
  actions: readonly PlacedRadialAction[];
  origin: WheelOrigin;
  /** The menu's name. Its own, not the Plus's: the Plus's name changes with what it shows. */
  label: string;
  reduce: boolean;
  phone: boolean;
  onSelect: (action: PlacedRadialAction) => void;
  onDismiss: (reason: WheelCloseReason) => void;
  /** Called when a close has fully played out, and as an opening starts. */
  onRest: (resting: boolean) => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const NAV_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);
const MODIFIERS = new Set(["Shift", "Alt", "Control", "Meta", "AltGraph", "CapsLock"]);

/** The motion for each part, for this device and motion setting. */
function useVariants(reduce: boolean, phone: boolean) {
  return useMemo(() => {
    if (reduce) {
      // A fade, and nothing else: every size, turn and offset goes straight
      // to where it rests, including any a motion-on opening left behind.
      const rest = { x: 0, y: 0, scale: 1, rotate: 0 };
      const now = { duration: 0 };
      const fade = (opacity: number) => ({ ...rest, opacity, transition: { duration: REDUCED_FADE, x: now, y: now, scale: now, rotate: now } });
      const wheel: Variants = { closed: fade(0), open: fade(1) };
      const box: Variants = { closed: { opacity: 1, scale: 1, y: 0, transition: now }, open: { opacity: 1, scale: 1, y: 0, transition: now } };
      const line: Variants = { closed: { opacity: 1, pathLength: 1, transition: now }, open: { opacity: 1, pathLength: 1, transition: now } };
      const scrim: Variants = { closed: { opacity: 0, transition: { duration: REDUCED_FADE } }, open: { opacity: 1, transition: { duration: REDUCED_FADE } } };
      return { wheel, rim: box, arm: line, hub: box, content: box, scrim };
    }
    const c = OPEN[phone ? "phone" : "desktop"];
    const wheel: Variants = {
      closed: (o: WheelOrigin) => ({
        opacity: 0,
        x: o.x,
        y: o.y,
        scale: c.from,
        rotate: c.turn,
        transition: { type: "spring", ...CLOSE.fall, opacity: { ...CLOSE.fade, ease: "easeIn" } },
      }),
      open: {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        rotate: 0,
        transition: { type: "spring", ...c.rise, opacity: { duration: 0.16, ease: "easeOut" } },
      },
    };
    const rim: Variants = {
      closed: { opacity: 0, transition: { duration: CLOSE.dividers.duration } },
      open: { opacity: 1, transition: { delay: c.rim.delay, duration: c.rim.duration, ease: EASE_OUT } },
    };
    const arm: Variants = {
      closed: { pathLength: 0, opacity: 0, transition: { duration: CLOSE.dividers.duration, ease: "easeIn" } },
      open: (i: number) => ({
        pathLength: 1,
        opacity: 1,
        transition: { delay: c.dividers.delay + i * c.dividers.stagger, duration: c.dividers.duration, ease: EASE_OUT },
      }),
    };
    const hub: Variants = {
      closed: { opacity: 0, scale: 0.55, transition: { duration: CLOSE.hub.duration, ease: "easeIn" } },
      open: {
        opacity: 1,
        scale: 1,
        transition: { type: "spring", stiffness: c.hub.stiffness, damping: c.hub.damping, mass: c.hub.mass, delay: c.hub.delay, opacity: { delay: c.hub.delay, duration: 0.12 } },
      },
    };
    const content: Variants = {
      closed: { opacity: 0, y: 6, transition: { duration: CLOSE.content.duration, ease: "easeIn" } },
      open: { opacity: 1, y: 0, transition: { delay: c.content.delay, duration: c.content.duration, ease: EASE_OUT } },
    };
    const scrim: Variants = {
      closed: { opacity: 0, transition: { duration: 0.2, ease: "easeIn" } },
      open: { opacity: 1, transition: { duration: 0.26, ease: "easeOut" } },
    };
    return { wheel, rim, arm, hub, content, scrim };
  }, [reduce, phone]);
}

/**
 * The scrim behind the wheel: a soft shade that takes a tap outside the wheel
 * and the dock, so closing never also presses what's underneath.
 */
export function WheelScrim({ open, reduce, phone, onDismiss }: { open: boolean; reduce: boolean; phone: boolean; onDismiss: (reason: WheelCloseReason) => void }) {
  const v = useVariants(reduce, phone);
  return (
    <motion.div
      aria-hidden
      data-wheel-scrim=""
      className={styles.scrim}
      style={{ pointerEvents: open ? "auto" : "none" }}
      initial="closed"
      animate={open ? "open" : "closed"}
      variants={v.scrim}
      onClick={() => onDismiss("outside")}
    />
  );
}

export const RadialActionWheel = memo(function RadialActionWheel({ id, open, actions, origin, label, reduce, phone, onSelect, onDismiss, onRest }: WheelProps) {
  const v = useVariants(reduce, phone);
  const root = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<WheelPosition, HTMLButtonElement>());
  const [current, setCurrent] = useState<WheelPosition>("center");
  // Where it last came to rest; null while it's moving.
  const [rest, setRest] = useState<"open" | "closed" | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const available = useMemo(() => new Set(actions.map((a) => a.position)), [actions]);
  const byPosition = useMemo(() => new Map(actions.map((a) => [a.position, a] as const)), [actions]);
  const badges = wheelBadges(open, actions);
  const hubAction = byPosition.get("center");
  const outer = actions.filter((a): a is PlacedRadialAction & { position: OuterPosition } => a.position !== "center");

  // Closed, the wheel takes no focus and no pointer, from the first frame of
  // its close; open, it's live at once, though it's still arriving.
  useLayoutEffect(() => {
    const el = root.current;
    if (el) {
      if (open) el.removeAttribute("inert");
      else el.setAttribute("inert", "");
    }
    // Either way it's on the move now, until it settles.
    setRest(null);
  }, [open]);

  // Opening puts focus on the first action, the centre when it's there.
  useEffect(() => {
    if (!open) return;
    onRest(false);
    const first = actions[0]?.position;
    if (!first) return;
    setCurrent(first);
    items.current.get(first)?.focus({ preventScroll: true });
    // Only on opening: the actions changing while it's open don't move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const focusPosition = useCallback((p: WheelPosition) => {
    setCurrent(p);
    items.current.get(p)?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onDismiss("escape");
      return;
    }
    // Tab leaves the menu: focus goes back to the Plus first, and the Tab
    // carries on from there to whatever comes after it.
    if (e.key === "Tab") {
      onDismiss("tab");
      return;
    }
    const from = (e.target as HTMLElement).closest<HTMLElement>("[data-wheel-position]")?.dataset.wheelPosition as WheelPosition | undefined;
    if (from && NAV_KEYS.has(e.key)) {
      e.preventDefault();
      const to = wheelFocusTarget(from, e.key, available);
      if (to) focusPosition(to);
      return;
    }
    // A shortcut (Alt+N, ⌘K…) closes it, handing focus to the Plus, then does what it does.
    if ((e.altKey || e.ctrlKey || e.metaKey) && !MODIFIERS.has(e.key)) onDismiss("key");
  };

  const register = (p: WheelPosition) => (el: HTMLButtonElement | null) => {
    if (el) items.current.set(p, el);
    else items.current.delete(p);
  };

  return (
    <motion.div
      ref={root}
      id={id}
      role="menu"
      aria-label={label}
      data-wheel=""
      data-state={open ? "open" : "closed"}
      data-rest={rest ?? undefined}
      // Hidden only once a close has played out; open, it shows from the first frame.
      className={cn(styles.wheel, !open && rest === "closed" && styles.resting, rest === null && styles.moving)}
      custom={origin}
      initial="closed"
      animate={open ? "open" : "closed"}
      variants={v.wheel}
      onAnimationComplete={(definition) => {
        // A finish that's no longer what's wanted (it was turned round) changes nothing.
        if (definition === "closed" && !openRef.current) {
          setRest("closed");
          onRest(true);
        } else if (definition === "open" && openRef.current) {
          setRest("open");
        }
      }}
      onKeyDown={onKeyDown}
    >
      <span aria-hidden className={styles.shadow} />
      <WheelFace variants={v} />
      {outer.map((a) => (
        <WheelSector
          key={a.id}
          ref={register(a.position)}
          action={a}
          position={a.position}
          badge={badges.action(a)}
          tabIndex={current === a.position ? 0 : -1}
          contentVariants={v.content}
          onSelect={onSelect}
          onFocus={() => setCurrent(a.position)}
        />
      ))}
      {hubAction && (
        <motion.div className={styles.hubSlot} variants={v.hub}>
          <button
            ref={register("center")}
            type="button"
            role="menuitem"
            data-wheel-position="center"
            data-testid={hubAction.testId}
            aria-label={hubAction.ariaLabel}
            aria-keyshortcuts={hubAction.shortcut}
            title={hubAction.shortcut ? `${hubAction.label} (${hubAction.shortcut.replace("+", " + ")})` : undefined}
            tabIndex={current === "center" ? 0 : -1}
            onClick={() => onSelect(hubAction)}
            onFocus={() => setCurrent("center")}
            className={styles.hub}
          >
            {/* Said in words under its icon: what the centre does never depends on a tooltip. */}
            <span className={styles.hubFace} aria-hidden>
              <hubAction.icon className={styles.hubIcon} strokeWidth={2.4} />
              <span className={styles.hubLabel} data-wheel-part="hub-label">
                {hubAction.label}
              </span>
            </span>
          </button>
        </motion.div>
      )}
    </motion.div>
  );
});

/**
 * The drawn wheel: the disc, its rim, the groove round the centre and the
 * X between the sectors. Decoration only; the controls sit over it.
 */
const WheelFace = memo(function WheelFace({ variants }: { variants: ReturnType<typeof useVariants> }) {
  return (
    <svg aria-hidden focusable="false" className={styles.face} viewBox="-100 -100 200 200">
      <defs>
        <radialGradient id="wheel-disc" cx="34%" cy="20%" r="92%">
          <stop offset="0" stopColor="#2c2c31" />
          <stop offset="0.46" stopColor="#151517" />
          <stop offset="1" stopColor="#050506" />
        </radialGradient>
        <radialGradient id="wheel-face" cx="50%" cy="50%" r="50%">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.42" />
        </radialGradient>
        <linearGradient id="wheel-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.58" />
          <stop offset="0.38" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.24" />
        </linearGradient>
        <radialGradient id="wheel-well" cx="50%" cy="36%" r="64%">
          <stop offset="0" stopColor="#000" />
          <stop offset="1" stopColor="#101012" />
        </radialGradient>
      </defs>
      <circle r={RADIUS.edge} fill="url(#wheel-disc)" />
      <circle r={RADIUS.face} fill="url(#wheel-face)" />
      {/* The bevel between the rim and the face: a dark line, a faint light one. */}
      <circle r={RADIUS.face} fill="none" stroke="#000" strokeOpacity="0.7" strokeWidth="1.1" />
      <circle r={RADIUS.face + 1.15} fill="none" stroke="#fff" strokeOpacity="0.06" strokeWidth="0.6" />
      <motion.circle r={RADIUS.rim} fill="none" stroke="url(#wheel-rim)" strokeWidth="1.3" variants={variants.rim} />
      {DIVIDER_ANGLES.map((deg, i) => {
        const l = dividerLine(deg);
        return (
          <g key={deg}>
            {/* Engraved: a dark cut, with light catching its edge. */}
            <motion.line {...l} stroke="#000" strokeOpacity="0.85" strokeWidth="1.7" strokeLinecap="round" variants={variants.arm} custom={i} />
            <motion.line {...l} stroke="#fff" strokeOpacity="0.16" strokeWidth="0.6" strokeLinecap="round" variants={variants.arm} custom={i} />
          </g>
        );
      })}
      <circle r={RADIUS.well} fill="url(#wheel-well)" />
      <circle r={RADIUS.well - 0.45} fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="0.8" />
    </svg>
  );
});

interface SectorProps {
  action: PlacedRadialAction;
  position: OuterPosition;
  badge: number;
  tabIndex: number;
  contentVariants: Variants;
  onSelect: (action: PlacedRadialAction) => void;
  onFocus: () => void;
}

/**
 * An outer sector with an action. The whole quarter of the ring is the
 * button: it's clipped to the sector, so it can't be pressed from a
 * neighbour's ground, and draws its own lit surface and focus ring in that
 * shape.
 */
const WheelSector = forwardRef<HTMLButtonElement, SectorProps>(function WheelSector({ action, position, badge, tabIndex, contentVariants, onSelect, onFocus }, ref) {
  const { box, polygon, viewBox, anchor } = useMemo(() => sectorLayout(position), [position]);
  const Icon = action.icon;
  return (
    <button
      ref={ref}
      type="button"
      role="menuitem"
      data-wheel-position={position}
      data-testid={action.testId}
      aria-label={action.ariaLabel}
      aria-keyshortcuts={action.shortcut}
      tabIndex={tabIndex}
      onClick={() => onSelect(action)}
      onFocus={onFocus}
      className={styles.sector}
      style={{
        left: `${box.left}%`,
        top: `${box.top}%`,
        width: `${box.width}%`,
        height: `${box.height}%`,
        clipPath: polygon,
        ["--anchor-x" as string]: `${anchor.left}%`,
        ["--anchor-y" as string]: `${anchor.top}%`,
      }}
    >
      <svg aria-hidden focusable="false" className={styles.ring} viewBox={viewBox} preserveAspectRatio="none">
        <path d={sectorPath(position, RADIUS.well + 1.6, RADIUS.face - 1.6)} />
      </svg>
      <span className={styles.anchor}>
        <motion.span className={styles.content} variants={contentVariants}>
          <span className={styles.lift}>
            <span className={styles.sectorIcon}>
              <Icon aria-hidden strokeWidth={2} />
              {badge > 0 && <span className={styles.badge}>{badgeText(badge)}</span>}
              {action.indicator && <span aria-hidden data-wheel-indicator={action.indicator} className={cn(styles.indicator, action.indicator === "paused" && styles.indicatorPaused)} />}
            </span>
            <span className={styles.sectorLabel}>{action.label}</span>
          </span>
        </motion.span>
      </span>
    </button>
  );
});
