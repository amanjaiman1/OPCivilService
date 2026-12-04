import { todayLabel, type TodayState } from "../../dock-today";
import { DemoActionError, type DemoEngine } from "../demo-runtime";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "The dock and its wheel" and "Personal note"
   The state a copy of the dock shows: where the student has arrived
   (Home or the diary, which replays that button's arrival), whether
   today is logged, and whether the command wheel is open. The words
   come from the real dock (lib/dock-today.ts). Choosing an action in
   the copy opens nothing: it says what the real one would open, and
   "Log today" there marks the sample's day logged, nobody's journal.
   ════════════════════════════════════════════════════════════════ */

export type DockPlace = "home" | "diary" | "elsewhere";
export type DockAction = "capture" | "focus" | "echo" | "help";

export interface DockDemoState {
  at: DockPlace;
  /** Bumped on each arrival, so the arrived-at button plays its arrival once. */
  arrival: number;
  today: TodayState;
  wheel: boolean;
  /** The ring closing once, after the sample's entry is saved. */
  celebrating: boolean;
  label: string;
  message: string | null;
  simulated: true;
}

export type DockDemoAction = { type: "go"; to: DockPlace } | { type: "wheel"; open: boolean } | { type: "choose"; action: DockAction } | { type: "settle" } | { type: "reset" };

const WHAT: Record<DockAction, string> = {
  capture: "In the app, this opens Daily Capture, where today's entry is written.",
  focus: "In the app, this opens Focus Mode, where available for your account.",
  echo: "In the app, this opens Echo, where available for your account.",
  help: "In the app, this opens Help & feedback.",
};

const make = (s: Omit<DockDemoState, "label" | "simulated">): DockDemoState => ({ ...s, label: todayLabel(s.wheel, s.today), simulated: true });

export const dockEngine: DemoEngine<DockDemoState, DockDemoAction> = {
  init: () => make({ at: "home", arrival: 0, today: "waiting", wheel: false, celebrating: false, message: null }),
  reduce(state, action) {
    const base = { at: state.at, arrival: state.arrival, today: state.today, wheel: state.wheel, celebrating: state.celebrating, message: state.message };
    switch (action.type) {
      case "go":
        if (!["home", "diary", "elsewhere"].includes(action.to)) throw new DemoActionError("Unknown place.");
        return make({ ...base, at: action.to, arrival: state.arrival + 1, wheel: false, message: null });
      case "wheel":
        return make({ ...base, wheel: Boolean(action.open), message: null });
      case "choose":
        if (!state.wheel) throw new DemoActionError("Open the wheel first.");
        if (!WHAT[action.action]) throw new DemoActionError("Unknown action.");
        // The sample's "Log today": the day is now logged, and the ring closes once.
        if (action.action === "capture") return make({ ...base, wheel: false, today: "done", celebrating: state.today !== "done", message: "Saved in the sample. In the app, Daily Capture saves today's entry and the dock reads Logged." });
        return make({ ...base, wheel: false, message: WHAT[action.action] });
      case "settle":
        return make({ ...base, celebrating: false });
      case "reset":
        return make({ at: "home", arrival: state.arrival + 1, today: "waiting", wheel: false, celebrating: false, message: null });
      default:
        throw new DemoActionError("Unknown action.");
    }
  },
};
