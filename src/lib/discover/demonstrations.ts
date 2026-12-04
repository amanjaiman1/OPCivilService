import type { WalkthroughId } from "../walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the demonstration registry
   "Experience it" runs a demonstration: a synthetic, isolated copy of
   a feature that a student can play with. A release names one by id,
   and the id must be in this list: nothing else can run. There is no
   way for a manifest to name a component, a module or a script.

   Each entry says what runs it:

     intent-goal, intent-habit   INTENT's real recogniser on made-up
                                 subjects (demos/intent.ts)
     focus-session               Focus's real timer engine on a virtual
                                 clock (demos/focus.ts)
     appearance                  a theme preview scoped to one element
                                 (demos/appearance.ts)
     loaders                     the two FLUID loaders, as props (demos/loaders.ts)
     diary                       a miniature diary over made-up entries,
                                 with SOLACE's own rules (demos/diary.ts)
     dock                        the dock's state, with its own words
                                 (demos/dock.ts)
     walkthrough-outcomes        the Daily Capture walkthrough's computed
                                 outcome (demos/connected.ts)
     echo-sample                 the real Echo workspace over Discover's
                                 sample host (components/echo/sample-host.ts):
                                 Echo's engine stays inside Echo's components
     evidence                    verified screenshots from the repository's
                                 own evidence (evidence.ts)

   `engine-ready` entries run a pure engine from lib/discover/demos;
   `host` entries run inside another feature's isolated host; `evidence`
   entries show verified screenshots and run nothing.

   Every demonstration shares the same isolation, written down as
   DEMO_ISOLATION: no account store, no sync, no network, no storage,
   no microphone, no model download, no real timers, no theme
   preference, no notifications. The registry type only accepts that
   exact object, so an entry can't quietly ask for more.
   ════════════════════════════════════════════════════════════════ */

export const DEMO_ISOLATION = Object.freeze({
  accountStore: false,
  sync: false,
  network: false,
  storage: false,
  microphone: false,
  modelDownload: false,
  realTimers: false,
  themePreference: false,
  notifications: false,
} as const);

export type DemonstrationIsolation = typeof DEMO_ISOLATION;

export type DemonstrationEngine =
  | "intent-goal"
  | "intent-habit"
  | "focus-session"
  | "appearance"
  | "loaders"
  | "diary"
  | "dock"
  | "walkthrough-outcomes"
  | "echo-sample"
  | "evidence";

/** Engines this phase implements in lib/discover/demos, each pure and deterministic. */
export const PURE_ENGINES: readonly DemonstrationEngine[] = ["intent-goal", "intent-habit", "focus-session", "appearance", "loaders", "diary", "dock", "walkthrough-outcomes"];

/**
 * What a viewer's build must offer before a demonstration may run. Echo's
 * sample runs only where the build offers Echo to the demo
 * (NEXT_PUBLIC_ECHO_MODE=demo or on); elsewhere the chapter shows its
 * still explanation instead. Everything else runs anywhere.
 */
export type DemonstrationRequirement = "none" | "echo-demo-build";

export interface DemonstrationDefinition {
  id: string;
  title: string;
  /** One sentence: what it lets a student try. */
  purpose: string;
  engine: DemonstrationEngine;
  walkthrough?: WalkthroughId;
  readiness: "engine-ready" | "host" | "evidence";
  requires: DemonstrationRequirement;
  /** The synthetic fixture it starts from (demos/fixtures.ts). */
  fixture: "goal-sentences" | "habit-sentences" | "focus-pomodoro" | "themes" | "loaders" | "echo-sample-account" | "walkthrough" | "dock" | "diary" | "evidence";
  /** Inventory features it demonstrates. */
  features: string[];
  /** The student acts in it (types, taps), rather than only watching. */
  interactive: boolean;
  /** With reduced motion: drawn still, or played with motion shortened to fades. */
  reducedMotion: "still" | "shortened";
  isolation: DemonstrationIsolation;
}

export const DEMONSTRATIONS: readonly DemonstrationDefinition[] = [
  {
    id: "echo-instruction-to-proposal",
    title: "From a sentence to reviewed changes",
    purpose: "Type a study day and go through Echo's Tell, Review and Done on a sample account, with nothing of yours read or saved.",
    engine: "echo-sample",
    readiness: "host",
    requires: "echo-demo-build",
    fixture: "echo-sample-account",
    features: ["echo-typed-entry", "echo-review", "echo-save-outcomes"],
    interactive: true,
    reducedMotion: "shortened",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "focus-session-preview",
    title: "A Focus session in a minute",
    purpose: "Choose a mode, start a sample session on a fast clock, pause it, take a break and see what the summary would add to a journal.",
    engine: "focus-session",
    readiness: "engine-ready",
    requires: "none",
    fixture: "focus-pomodoro",
    features: ["focus-mode", "focus-journal-credit", "focus-history-insights"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "intent-goal",
    title: "Write a goal",
    purpose: "Write a goal in your own words and see what the form understands, and which record would keep it up to date.",
    engine: "intent-goal",
    readiness: "engine-ready",
    requires: "none",
    fixture: "goal-sentences",
    features: ["intent-goals"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "intent-habit",
    title: "Write a habit",
    purpose: "Write a habit and see whether your records keep it, or whether you tick it off yourself.",
    engine: "intent-habit",
    readiness: "engine-ready",
    requires: "none",
    fixture: "habit-sentences",
    features: ["intent-habits"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "solace-diary-writing",
    title: "Write and finish an entry",
    purpose: "Browse a made-up diary, read an entry, write a new one, watch it save and press Finish, in a copy that keeps nothing.",
    engine: "diary",
    readiness: "engine-ready",
    requires: "none",
    fixture: "diary",
    features: ["diary-library", "diary-reading", "diary-writing", "diary-autosave-finish"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "personal-note-navigation",
    title: "Personal note",
    purpose: "Tap Personal note on a copy of the dock and watch it arrive, then go back Home.",
    engine: "dock",
    readiness: "engine-ready",
    requires: "none",
    fixture: "dock",
    features: ["personal-note-shortcut"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "dock-interaction",
    title: "The dock and its wheel",
    purpose: "Open the command wheel on a copy of the dock and log the sample's day, so Log today turns into Logged.",
    engine: "dock",
    readiness: "engine-ready",
    requires: "none",
    fixture: "dock",
    features: ["radial-command-dock", "log-today-crown", "dock-arrivals"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "appearance-preview",
    title: "Try every theme",
    purpose: "Preview the four themes on real components, without changing the theme you've chosen.",
    engine: "appearance",
    readiness: "engine-ready",
    requires: "none",
    fixture: "themes",
    features: ["four-themes", "crimson-liquid-glass"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "daily-capture-connected",
    title: "One entry, connected",
    purpose: "Record the Daily Capture walkthrough's sample entry and see what it changes in every connected module.",
    engine: "walkthrough-outcomes",
    walkthrough: "daily-capture",
    readiness: "engine-ready",
    requires: "none",
    fixture: "walkthrough",
    features: ["form-walkthroughs", "intent-connected-progress"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "fluid-loaders",
    title: "Waiting, done well",
    purpose: "See Liquid Ripple and Three-Body, and how each looks with reduced motion and transparency.",
    engine: "loaders",
    readiness: "engine-ready",
    requires: "none",
    fixture: "loaders",
    features: ["liquid-ripple", "three-body", "comfortable-motion"],
    interactive: true,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
  {
    id: "responsive-walkthrough",
    title: "A walkthrough on a phone",
    purpose: "See How to fill and a walkthrough on a phone, as captured from the real app.",
    engine: "evidence",
    walkthrough: "habits",
    readiness: "evidence",
    requires: "none",
    fixture: "evidence",
    features: ["walkthroughs-on-phones", "how-to-fill"],
    interactive: false,
    reducedMotion: "still",
    isolation: DEMO_ISOLATION,
  },
];

const BY_ID = new Map(DEMONSTRATIONS.map((d) => [d.id, d]));

export function isDemonstrationId(value: unknown): value is string {
  return typeof value === "string" && BY_ID.has(value);
}

export function demonstration(id: string): DemonstrationDefinition | undefined {
  return BY_ID.get(id);
}

/** Whether this viewer's build can run it; otherwise the chapter shows its still explanation. */
export function demonstrationRunnable(def: DemonstrationDefinition, build: { echoDemoHost: boolean }): boolean {
  return def.requires === "none" || (def.requires === "echo-demo-build" && build.echoDemoHost);
}
