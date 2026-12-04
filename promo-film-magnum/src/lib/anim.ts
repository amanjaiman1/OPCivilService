import { Easing } from "remotion";
import timeline from "./timeline.json";

export const FPS = 60;
export const W = 1920;
export const H = 1080;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp((v - a) / (b - a));
export const sec = (s: number) => Math.round(s * FPS);

export const EASE = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  in: Easing.bezier(0.55, 0, 0.75, 0.2),
  soft: Easing.bezier(0.33, 0, 0.2, 1),
  cine: Easing.bezier(0.45, 0.05, 0.15, 1),
  back: Easing.bezier(0.34, 1.4, 0.64, 1),
  linear: (x: number) => x,
};

/** 0→1 between two times (seconds), eased. */
export const ramp = (t: number, a: number, b: number, ease: (x: number) => number = EASE.inOut) => ease(invLerp(a, b, t));

/** In, hold, out: 0→1→0 across [a, a+inDur] … [b-outDur, b]. */
export const win = (t: number, a: number, b: number, inDur = 0.5, outDur = 0.5, ease: (x: number) => number = EASE.inOut) =>
  Math.min(ramp(t, a, a + inDur, ease), 1 - ramp(t, b - outDur, b, ease));

/** Deterministic pseudo-random numbers. */
export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A smooth, deterministic wobble in [-1, 1]. */
export const drift = (t: number, seed = 1, speed = 0.3) =>
  Math.sin(t * speed * 2.1 + seed * 1.7) * 0.6 + Math.sin(t * speed * 3.7 + seed * 4.1) * 0.4;

export const TL = timeline;
export const CUE = timeline.cues as Record<string, number>;
export const section = (id: string) => timeline.sections.find((s) => s.id === id)!;
