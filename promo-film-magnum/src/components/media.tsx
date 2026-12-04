import React from "react";
import { Img } from "remotion";
import footage from "../lib/footage.json";
import { clamp } from "../lib/anim";

/**
 * Heavy assets (footage frames, Blender renders) are served from .work/ by
 * scripts/render/serve.mjs, so the bundle never copies gigabytes of images.
 */
export const ASSETS = "http://127.0.0.1:9123";
export const render = (name: string) => `${ASSETS}/renders/${name}`;

type Take = { frames: number; w: number; h: number; cssW: number; cssH: number; theme: string; marks: Record<string, number>; boxes: Record<string, { x: number; y: number; w: number; h: number }> };
export const TAKES = footage as unknown as Record<string, Take>;
export const take = (name: string): Take => {
  const t = TAKES[name];
  if (!t) throw new Error(`no take ${name}`);
  return t;
};
/** The frame a mark was recorded at (a click, a save). */
export const mark = (name: string, key: string) => take(name).marks[key] ?? 0;

export const frameSrc = (name: string, i: number) => `${ASSETS}/footage/${name}/${String(clamp(Math.floor(i), 0, take(name).frames - 1)).padStart(4, "0")}.jpg`;

export interface Crop {
  /** In the take's CSS px (its viewport is 1600 × 900 on desktop). */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The real app as filmed: one frame of a take, cropped to a region of its
 * viewport and drawn `width` composition px wide. The frame number is the
 * caller's (usually its own local frame, plus an offset into the take).
 */
export const Footage: React.FC<{ name: string; frame: number; width: number; crop?: Crop; radius?: number; style?: React.CSSProperties }> = ({ name, frame, width, crop, radius = 0, style }) => {
  const t = take(name);
  const c = crop ?? { x: 0, y: 0, w: t.cssW, h: t.cssH };
  const k = width / c.w; // composition px per CSS px
  return (
    <div style={{ position: "relative", width, height: c.h * k, overflow: "hidden", borderRadius: radius, ...style }}>
      <Img
        src={frameSrc(name, frame)}
        style={{ position: "absolute", left: -c.x * k, top: -c.y * k, width: t.cssW * k, height: t.cssH * k, maxWidth: "none" }}
      />
    </div>
  );
};

/** A still from the renders, drawn to fill its box. */
export const Still: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => (
  <Img src={src} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }} />
);
