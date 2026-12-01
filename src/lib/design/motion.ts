/* ════════════════════════════════════════════════════════════════
   MOTION, BY COMPONENT
   The timings, curves and springs of the web app, written once so the
   native app moves the same way. The web components keep their own
   literals (Framer Motion props and CSS); tests/motion-spec.test.ts checks
   that every value here still appears in the web source it came from.
   See docs/mobile-revised/ANIMATION_PARITY.md.
   ════════════════════════════════════════════════════════════════ */

/** A cubic-bezier curve, as CSS and Framer Motion write it. */
export type Bezier = readonly [number, number, number, number];

export interface Tween {
  kind: "tween";
  /** Milliseconds. */
  duration: number;
  ease: Bezier | "linear";
  delay?: number;
}

export interface Spring {
  kind: "spring";
  stiffness: number;
  damping: number;
  mass?: number;
  delay?: number;
}

export type Transition = Tween | Spring;

/** The app's standard easing (`EASE_OUT` in components/tour/kit.tsx). */
export const EASE_OUT: Bezier = [0.22, 1, 0.36, 1];
/** CSS `ease-out` and `ease-in-out`, as curves. */
export const CSS_EASE_OUT: Bezier = [0, 0, 0.58, 1];
export const CSS_EASE_IN_OUT: Bezier = [0.42, 0, 0.58, 1];

const tween = (duration: number, ease: Bezier | "linear" = EASE_OUT, delay?: number): Tween =>
  delay === undefined ? { kind: "tween", duration, ease } : { kind: "tween", duration, ease, delay };
const spring = (stiffness: number, damping: number, delay?: number): Spring =>
  delay === undefined ? { kind: "spring", stiffness, damping } : { kind: "spring", stiffness, damping, delay };

export const MOTION = {
  shell: {
    /** The phone's drawer slides in from the left. */
    drawer: spring(320, 32),
    /** Framer Motion's default for opacity, which the drawer's scrim uses. */
    drawerScrim: tween(300, CSS_EASE_OUT),
    /** A page fades in when it opens. */
    pageEnter: tween(120, CSS_EASE_OUT),
    /** The thin bar along the top while a page change is under way. */
    routeProgress: {
      start: tween(8000, [0.08, 0.7, 0.2, 1]),
      tail: tween(40000, [0.2, 0.6, 0.4, 1], 8000),
      finish: tween(160, CSS_EASE_OUT),
      fade: tween(220, CSS_EASE_OUT, 120),
    },
  },
  dock: {
    /** The lens gliding to Home or Help: phones and portrait tablets. */
    lensGlideNarrow: tween(200, [0.2, 0.76, 0.24, 1]),
    /** The same from 1024px. */
    lensGlideWide: tween(340, [0.2, 0.76, 0.24, 1]),
    /** How long a tap shows the lens on its side before it returns. */
    tapPreviewMs: 260,
    /** Pressing Log entry: the lens and the button scale to 0.94. */
    press: tween(180, CSS_EASE_OUT),
    pressScale: 0.94,
    /** The outline's light travelling round the dock, once per turn. */
    outlineSweep: tween(5000, "linear"),
  },
  overlay: {
    scrim: tween(150, CSS_EASE_OUT),
    /** Dialogs and sheets: opacity, scale 0.98 (0.94 in a corner) and 16px up. */
    modal: tween(200),
    modalFrom: { scale: 0.98, cornerScale: 0.94, y: 16 },
    /** The account menu and the notification centre: 10px up, scale 0.98. */
    menu: tween(200),
    menuFrom: { scale: 0.98, y: 10 },
    /** Search: 8px down, scale 0.97. */
    palette: tween(180),
    paletteFrom: { scale: 0.97, y: -8 },
    toastEnter: spring(420, 32),
    toastFrom: { scale: 0.97, y: 16 },
    toastExit: tween(160, CSS_EASE_OUT),
    toastTo: { scale: 0.98, y: 8 },
    tooltip: tween(160),
    tooltipExit: tween(100, CSS_EASE_OUT),
    collapse: tween(280),
  },
  capture: {
    /** Switching section: the panel fades in, 6px up. */
    sectionSwitch: tween(200),
    sectionFromY: 6,
    /** A goal's update panel opening. */
    goalPanel: tween(220),
    /** The emoji on a feeling slider settling. */
    feelingEmoji: tween(220, CSS_EASE_OUT),
    /** The outline round an entry being edited, once per turn. */
    editOutline: tween(1300, "linear"),
  },
  feedback: {
    /** Day accomplished: the badge springs in, then the tick draws. */
    celebrateBadge: spring(240, 16, 50),
    celebrateTick: tween(900, EASE_OUT, 150),
    habitCheck: tween(300),
    /** Three loading dots, staggered, looping. */
    loadingDots: tween(1000, CSS_EASE_IN_OUT),
    /** Buttons and controls changing state. */
    control: tween(200),
    /** Colours easing when the person changes theme. */
    themeSwitch: tween(400),
    themeSwitchWindowMs: 450,
  },
  home: {
    /** The exam countdown's flap reels. */
    flapReel: tween(900, [0.16, 1, 0.3, 1]),
    flapFirstRoll: tween(1500, [0.16, 1, 0.3, 1]),
  },
  controls: {
    /** A segmented control's pill gliding to the chosen option. */
    segmentedGlide: tween(300),
    /** A progress bar filling to its value once it's on screen. */
    progressFill: tween(900),
    /** One pass of light along the fill, after a short wait. */
    progressSheen: tween(1500, EASE_OUT, 450),
  },
} as const;
