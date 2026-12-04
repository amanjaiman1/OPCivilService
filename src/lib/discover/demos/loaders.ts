import { DemoActionError, type DemoEngine } from "../demo-runtime";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Waiting, done well"
   The two FLUID loaders (components/ui/loaders) are CSS animations, so
   a demonstration only chooses which one to show and under which
   settings; the browser animates it, and nothing here runs a timer.
   The settings are previewed on the demonstration's own element and
   never change the device's or the account's preferences.
   ════════════════════════════════════════════════════════════════ */

export type LoaderVariant = "liquid-ripple" | "three-body";

export interface LoadersDemoState {
  variant: LoaderVariant;
  /** Preview as if the device asked for reduced motion: the loader is drawn still, with its full shape. */
  reducedMotion: boolean;
  /** Preview as if Reduce transparency (or a lighter device) were on: no blur. */
  lite: boolean;
  caption: string;
  simulated: true;
}

export type LoadersDemoAction = { type: "show"; variant: string } | { type: "reduced-motion"; on: boolean } | { type: "lite"; on: boolean };

const CAPTION: Record<LoaderVariant, string> = {
  "liquid-ripple": "While there's no workspace yet: opening the app, checking your account, loading your records.",
  "three-body": "For every other wait, and only once a wait lasts longer than 120 ms.",
};

const stateOf = (variant: LoaderVariant, reducedMotion: boolean, lite: boolean): LoadersDemoState => ({ variant, reducedMotion, lite, caption: CAPTION[variant], simulated: true });

export const loadersEngine: DemoEngine<LoadersDemoState, LoadersDemoAction> = {
  init: () => stateOf("liquid-ripple", false, false),
  reduce(state, action) {
    switch (action.type) {
      case "show":
        if (action.variant !== "liquid-ripple" && action.variant !== "three-body") throw new DemoActionError("Unknown loader.");
        return stateOf(action.variant, state.reducedMotion, state.lite);
      case "reduced-motion":
        return stateOf(state.variant, Boolean(action.on), state.lite);
      case "lite":
        return stateOf(state.variant, state.reducedMotion, Boolean(action.on));
      default:
        throw new DemoActionError("Unknown action.");
    }
  },
};
