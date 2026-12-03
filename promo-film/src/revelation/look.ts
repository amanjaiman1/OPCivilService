/*
 * PROJECT REVELATION — the look of DoOrDie 2.0.
 *
 * The launch film was navy and electric blue. The 2.0 film takes its light
 * from the app as it is now: the Lavender theme's violet (rgb 108 92 231) and
 * its warm aura (rgb 255 170 140), which is also the colour of the dawn sky in
 * the opening shot. Dark analytics are the Dark theme's white on black; Act VII
 * borrows Crimson Liquid Glass's crimson (rgb 214 39 64).
 */
import timeline from "./timeline.json";

export const FPS = 30;
/** Seconds to frames. */
export const S = (sec: number) => Math.round(sec * FPS);
export const T = timeline;
export const EV = timeline.events;
export const HERO_FRAMES = S(timeline.duration);

export const INK = "#07060d";
export const INK_2 = "#0e0b1d";
export const VIOLET = "#6c5ce7";
export const VIOLET_INK = "#4c3cc4";
export const LILAC = "#c7b8ff";
export const PEACH = "#ffaa8c";
export const PAPER = "#f7f6fc";
export const PAPER_INK = "#181828";
export const CRIMSON = "#d62740";
export const WHITE = "#f7f6ff";

export const POPPINS = "Poppins, sans-serif";
export const BRAND = "Comfortaa, Poppins, sans-serif";

/** Where an act starts and ends, in frames. */
export function act(id: string): { from: number; to: number } {
  const a = timeline.acts.find((x) => x.id === id);
  if (!a) throw new Error(`no act ${id}`);
  return { from: S(a.from), to: S(a.to) };
}

/** When a narration line starts, in frames. */
export function vo(id: string): number {
  const v = timeline.vo.find((x) => x[0] === id);
  if (!v) throw new Error(`no line ${id}`);
  return S(v[1] as number);
}
