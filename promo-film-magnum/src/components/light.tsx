import React from "react";
import { clamp, drift, rng } from "../lib/anim";

/** A soft light: a radial gradient blob, screen-blended (cheap at 4K: no filters). */
export const Glow: React.FC<{ x: number; y: number; r: number; color: string; opacity?: number; blend?: React.CSSProperties["mixBlendMode"]; squash?: number }> = ({ x, y, r, color, opacity = 1, blend = "screen", squash = 1 }) => (
  <div
    style={{
      position: "absolute",
      left: x - r,
      top: y - r * squash,
      width: r * 2,
      height: r * 2 * squash,
      borderRadius: "50%",
      background: `radial-gradient(closest-side, ${color}, transparent)`,
      opacity,
      mixBlendMode: blend,
      pointerEvents: "none",
    }}
  />
);

/**
 * Dust in a beam of light: soft discs drifting slowly, brightest where the
 * beam is (`beam(x, y)` returns 0-1). Deterministic per seed.
 */
export const Dust: React.FC<{ t: number; count?: number; seed?: number; color?: string; beam?: (x: number, y: number) => number; opacity?: number; size?: [number, number]; area?: [number, number, number, number] }> = ({
  t,
  count = 70,
  seed = 7,
  color = "255,214,170",
  beam = () => 1,
  opacity = 1,
  size = [2, 9],
  area = [0, 0, 1920, 1080],
}) => {
  const r = rng(seed);
  const motes = Array.from({ length: count }, () => ({ x: r(), y: r(), s: r(), sp: 0.4 + r() * 0.8, ph: r() * 100, depth: r() }));
  return (
    <>
      {motes.map((m, i) => {
        const x = area[0] + ((m.x * area[2] + drift(t, m.ph, 0.06 * m.sp) * 60 + t * 6 * m.sp) % area[2]);
        const y = area[1] + ((m.y * area[3] - t * 9 * m.sp + drift(t, m.ph + 3, 0.05) * 40 + area[3] * 10) % area[3]);
        const d = size[0] + (size[1] - size[0]) * m.depth ** 2;
        const tw = 0.55 + 0.45 * Math.sin(t * (0.8 + m.sp) + m.ph);
        const a = clamp(beam(x, y)) * tw * opacity * (0.35 + 0.65 * (1 - m.depth));
        if (a < 0.02) return null;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x - d,
              top: y - d,
              width: d * 2,
              height: d * 2,
              borderRadius: "50%",
              background: `radial-gradient(closest-side, rgba(${color},${0.95 * a}), rgba(${color},${0.25 * a}) 55%, transparent)`,
            }}
          />
        );
      })}
    </>
  );
};

/** A diagonal sheen that crosses an element once (masked by the element's own box). */
export const Sheen: React.FC<{ p: number; color?: string; width?: number; angle?: number }> = ({ p, color = "rgba(255,255,255,0.55)", width = 0.22, angle = 115 }) => {
  if (p <= 0 || p >= 1) return null;
  const c = -0.3 + p * 1.6;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: `linear-gradient(${angle}deg, transparent ${(c - width) * 100}%, ${color} ${c * 100}%, transparent ${(c + width) * 100}%)`,
        mixBlendMode: "screen",
        pointerEvents: "none",
      }}
    />
  );
};

/** Film-style vignette. */
export const Vignette: React.FC<{ strength?: number; color?: string }> = ({ strength = 0.55, color = "0,0,0" }) => (
  <div style={{ position: "absolute", inset: 0, background: `radial-gradient(120% 95% at 50% 50%, transparent 55%, rgba(${color},${strength}) 100%)`, pointerEvents: "none" }} />
);
