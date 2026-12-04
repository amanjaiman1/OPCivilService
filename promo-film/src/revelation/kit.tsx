/*
 * PROJECT REVELATION — the film's building blocks.
 *
 * Every frame of the app on screen is a frame the recorder captured
 * (public/revelation/f/<take>/NNNN.jpg). The "camera" here only chooses which
 * captured frame to show, which part of it, and where in the picture: it never
 * draws interface. Typography, light and the brand mark are the film's own.
 */
import React from "react";
import { AbsoluteFill, getInputProps, Img, interpolate, staticFile } from "remotion";
import footage from "./footage.json";
import { EASE, lerp, ramp } from "../lib/anim";
import { BRAND, INK, LILAC, PAPER_INK, PEACH, POPPINS, VIOLET, WHITE } from "./look";

export type Box = { x: number; y: number; w: number; h: number };
export type Key<T> = [number, T];
type Take = { frames: number; w: number; h: number; cssW: number; cssH: number; theme: string; boxes: Record<string, Box> };
export const TAKES = footage as unknown as Record<string, Take>;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Draft renders read small copies of every frame (scripts/render/revelation_prep.py proxies). */
export const PROXY = Boolean((getInputProps() as { proxy?: boolean })?.proxy);

/* ── tracks: values that move between keys ────────────────────── */

/** A number between keyframes, eased segment by segment. */
export function track(keys: Key<number>[], f: number, easing: (t: number) => number = EASE.inOut): number {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [fa, va] = keys[i];
    const [fb, vb] = keys[i + 1];
    if (f <= fb) return lerp(va, vb, easing(clamp((f - fa) / Math.max(1, fb - fa), 0, 1)));
  }
  return keys[keys.length - 1][1];
}

/** A box between keyframes. */
export function trackBox(keys: Key<Box>[], f: number, easing: (t: number) => number = EASE.inOut): Box {
  const pick = (k: keyof Box) => track(keys.map(([t, b]) => [t, b[k]] as Key<number>), f, easing);
  return { x: pick("x"), y: pick("y"), w: pick("w"), h: pick("h") };
}

/**
 * A take's frame for a film frame. One pair [film, take] means "play from that
 * take frame at that film frame". Several pairs are piecewise linear (the take
 * plays faster, slower or holds between them) and hold after the last.
 */
export function takeFrame(map: Key<number>[], f: number): number {
  if (map.length === 1) return map[0][1] + Math.max(0, f - map[0][0]);
  return track(map, f, (t) => t);
}

export const full = (take: string): Box => {
  const m = TAKES[take];
  return { x: 0, y: 0, w: m.cssW, h: m.cssH };
};

/** A view of `w`×`h` CSS px centred on (cx, cy) in a take. */
export const around = (cx: number, cy: number, w: number, h: number): Box => ({ x: cx - w / 2, y: cy - h / 2, w, h });

/* ── footage ──────────────────────────────────────────────────── */

/**
 * One captured take, framed by a virtual camera. `time` maps the film's frame
 * to the take's frame (piecewise linear [film, take] pairs, so a take can play,
 * hold or speed up); `view` is the part of the page in view (in the page's CSS
 * pixels, eased between keys). The view always fills the given width and height.
 */
export const Shot: React.FC<{
  take: string;
  f: number;
  time: Key<number>[] | number;
  view?: Key<Box>[] | Box;
  width: number;
  height: number;
  radius?: number;
  style?: React.CSSProperties;
  imgStyle?: React.CSSProperties;
  ease?: (t: number) => number;
}> = ({ take, f, time, view, width, height, radius = 0, style, imgStyle, ease }) => {
  const m = TAKES[take];
  if (!m) throw new Error(`no take ${take}`);
  const tf = typeof time === "number" ? time + f : takeFrame(time, f);
  const idx = clamp(Math.floor(tf), 0, m.frames - 1);
  const v = !view ? full(take) : Array.isArray(view) ? trackBox(view, f, ease) : view;
  const k = Math.max(width / v.w, height / v.h);
  // The camera never looks past the edge of the page.
  const vw = width / k;
  const vh = height / k;
  const ox = clamp(v.x + v.w / 2 - vw / 2, 0, Math.max(0, m.cssW - vw));
  const oy = clamp(v.y + v.h / 2 - vh / 2, 0, Math.max(0, m.cssH - vh));
  // A surface small on screen reads its proxy (a quarter of the capture's width): same picture, less to decode.
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  // Three sizes of every frame: the capture (f), half its width (m) and a quarter (p). Each surface
  // reads the smallest one that is still at least as sharp as it is drawn.
  const shown = m.cssW * k * dpr;
  // Proxies are a quarter of a desktop capture's width (half of a phone's); mid copies are half (desktop takes of 3200 px or more).
  const phoneTake = m.w < m.h;
  const proxyW = phoneTake ? m.w / 2 : m.w / 4;
  const midW = !phoneTake && m.w >= 3200 ? m.w / 2 : 0;
  const dir = PROXY || shown <= proxyW * 1.08 ? "p" : midW && shown <= midW * 1.08 ? "m" : "f";
  return (
    <div style={{ position: "relative", width, height, overflow: "hidden", borderRadius: radius, ...style }}>
      <Img
        src={staticFile(`revelation/${dir}/${take}/${String(idx).padStart(4, "0")}.jpg`)}
        style={{ position: "absolute", left: -ox * k, top: -oy * k, width: m.cssW * k, height: m.cssH * k, maxWidth: "none", ...imgStyle }}
      />
    </div>
  );
};

/** The opening desk (Blender, 300 frames), filling the picture. */
export const Desk: React.FC<{ f: number; style?: React.CSSProperties }> = ({ f, style }) => {
  const idx = clamp(Math.floor(f), 0, 299) + 1;
  return (
    <AbsoluteFill style={style}>
      <Img src={staticFile(`revelation/desk/${PROXY ? "proxy" : "jpg"}/${String(idx).padStart(4, "0")}.jpg`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </AbsoluteFill>
  );
};

/* ── surfaces ─────────────────────────────────────────────────── */

/**
 * A pane of glass the interface sits in: a hairline rim, a soft shadow and a
 * slow light across it. `reflect` adds a faint mirror image below, for slabs
 * standing over a floor of light.
 */
export const Slab: React.FC<{
  width: number;
  height: number;
  radius?: number;
  children: React.ReactNode;
  dark?: boolean;
  sweep?: number;
  reflect?: number;
  shadow?: number;
  rim?: number;
}> = ({ width, height, radius = 22, children, dark, sweep = -1, reflect = 0, shadow = 1, rim }) => {
  const rimA = rim ?? (dark ? 0.16 : 0.55);
  const face = (
    <div
      style={{
        position: "relative",
        width,
        height,
        borderRadius: radius,
        overflow: "hidden",
        boxShadow: [
          `0 0 0 1px rgba(255,255,255,${rimA})`,
          `0 ${30 * shadow}px ${80 * shadow}px rgba(${dark ? "0,0,0" : "40,30,90"},${0.28 * shadow})`,
          `0 ${8 * shadow}px ${22 * shadow}px rgba(${dark ? "0,0,0" : "40,30,90"},${0.18 * shadow})`,
        ].join(", "),
      }}
    >
      {children}
      {sweep > 0 && sweep < 1 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(115deg, transparent ${lerp(-40, 110, sweep) - 16}%, rgba(255,255,255,${dark ? 0.1 : 0.22}) ${lerp(-40, 110, sweep)}%, transparent ${lerp(-40, 110, sweep) + 16}%)`,
            mixBlendMode: "screen",
          }}
        />
      )}
      <div style={{ position: "absolute", inset: 0, borderRadius: radius, background: `linear-gradient(150deg, rgba(255,255,255,${dark ? 0.05 : 0.1}) 0%, transparent 26%)`, pointerEvents: "none" }} />
    </div>
  );
  if (!reflect) return face;
  return (
    <div style={{ position: "relative", width, height }}>
      {face}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: height + 14,
          width,
          height,
          transform: "scaleY(-1)",
          opacity: reflect,
          maskImage: "linear-gradient(to top, rgba(0,0,0,0.55), transparent 32%)",
          WebkitMaskImage: "linear-gradient(to top, rgba(0,0,0,0.55), transparent 32%)",
          filter: "blur(2px)",
          borderRadius: radius,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** Fills the frame with a 3D stage; children are placed with <Place> by their centre. */
export const Stage3: React.FC<{ children: React.ReactNode; perspective?: number; origin?: string }> = ({ children, perspective = 2400, origin = "50% 48%" }) => (
  <AbsoluteFill style={{ perspective, perspectiveOrigin: origin, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: "50%", top: "50%", transformStyle: "preserve-3d" }}>{children}</div>
  </AbsoluteFill>
);

export const Place: React.FC<{
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number;
  o?: number;
  filter?: string;
  children: React.ReactNode;
}> = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, o = 1, filter, children }) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      top: 0,
      transform: `translate3d(${x}px, ${y}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s}) translate(-50%, -50%)`,
      transformStyle: "preserve-3d",
      opacity: o,
      filter,
    }}
  >
    {children}
  </div>
);

/* ── light and atmosphere ─────────────────────────────────────── */

/** Deep ink with a slow violet and dawn-peach glow. */
export const Ink: React.FC<{ f: number; glow?: number; warm?: number }> = ({ f, glow = 1, warm = 0.6 }) => {
  const d = Math.sin(f / 95) * 3;
  return (
    <AbsoluteFill
      style={{
        background: [
          `radial-gradient(ellipse 60% 50% at ${50 + d}% ${46 - d / 2}%, rgba(108,92,231,${0.22 * glow}), transparent 70%)`,
          `radial-gradient(ellipse 50% 42% at ${24 - d}% ${78}%, rgba(255,170,140,${0.1 * warm * glow}), transparent 70%)`,
          `radial-gradient(ellipse 46% 40% at ${80 + d}% ${20}%, rgba(199,125,255,${0.1 * glow}), transparent 70%)`,
          `linear-gradient(180deg, #0a0816 0%, ${INK} 60%, #040308 100%)`,
        ].join(", "),
      }}
    />
  );
};

/** The Lavender theme's own light: off-white with a violet and peach aura. */
export const Aura: React.FC<{ f: number; tone?: "lavender" | "light" | "crimson"; strength?: number }> = ({ f, tone = "lavender", strength = 1 }) => {
  const d = Math.sin(f / 110) * 4;
  const [a, b, c] =
    tone === "crimson" ? ["214,39,64", "255,170,170", "255,214,220"] : tone === "light" ? ["14,107,196", "120,190,255", "200,230,255"] : ["167,139,250", "255,170,140", "128,222,214"];
  const base = tone === "crimson" ? "#fdf8f9" : tone === "light" ? "#f4f8fd" : "#f7f6fc";
  return (
    <AbsoluteFill
      style={{
        background: [
          `radial-gradient(ellipse 52% 44% at ${50 + d}% ${8 + d / 2}%, rgba(${a},${0.32 * strength}), transparent 70%)`,
          `radial-gradient(ellipse 40% 40% at ${14 - d}% ${30}%, rgba(${b},${0.26 * strength}), transparent 70%)`,
          `radial-gradient(ellipse 40% 44% at ${8 + d}% ${96}%, rgba(${c},${0.22 * strength}), transparent 70%)`,
          `radial-gradient(ellipse 44% 40% at ${94 - d}% ${86}%, rgba(${a},${0.18 * strength}), transparent 70%)`,
          base,
        ].join(", "),
      }}
    />
  );
};

/** The Dark theme's black, with one cold light from above. */
export const Obsidian: React.FC<{ f: number; violet?: number }> = ({ f, violet = 0.5 }) => {
  const d = Math.sin(f / 120) * 3;
  return (
    <AbsoluteFill
      style={{
        background: [
          `radial-gradient(ellipse 50% 36% at ${50 + d}% -6%, rgba(235,235,255,0.16), transparent 70%)`,
          `radial-gradient(ellipse 60% 50% at 50% 110%, rgba(108,92,231,${0.14 * violet}), transparent 70%)`,
          "#020203",
        ].join(", "),
      }}
    />
  );
};

/** A floor of soft light under slabs. */
export const Floor: React.FC<{ y?: number; color?: string; opacity?: number }> = ({ y = 78, color = "108,92,231", opacity = 0.18 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse 46% 12% at 50% ${y}%, rgba(${color},${opacity}), transparent 70%)` }} />
);

export const Vignette2: React.FC<{ strength?: number }> = ({ strength = 0.55 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse 75% 70% at 50% 50%, transparent 55%, rgba(0,0,0,${strength}) 100%)`, pointerEvents: "none" }} />
);

/** A band of light crossing the picture while 0 < p < 1. */
export const Sweep: React.FC<{ p: number; angle?: number; width?: number; opacity?: number; color?: string }> = ({ p, angle = 112, width = 18, opacity = 0.22, color = "255,255,255" }) => {
  if (p <= 0 || p >= 1) return null;
  const c = lerp(-30, 130, p);
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(${angle}deg, transparent ${c - width}%, rgba(${color},${opacity}) ${c}%, transparent ${c + width}%)`,
        mixBlendMode: "screen",
        pointerEvents: "none",
      }}
    />
  );
};

/**
 * A circular reveal from (cx, cy): the children inside a growing circle with a
 * bright rim, the motion every transition in the film shares (the ring of the
 * DoOrDie mark opening out).
 */
export const Iris: React.FC<{ p: number; cx?: number; cy?: number; max?: number; r0?: number; rim?: string; rimWidth?: number; children: React.ReactNode }> = ({
  p,
  cx = 960,
  cy = 540,
  max = 1250,
  r0 = 0,
  rim = "199,184,255",
  rimWidth = 3,
  children,
}) => {
  if (p <= 0) return null;
  const r = lerp(r0, max, p);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: p >= 1 ? undefined : `circle(${r}px at ${cx}px ${cy}px)` }}>{children}</AbsoluteFill>
      {p < 1 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <filter id="iris-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={6} />
            </filter>
          </defs>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={`rgba(${rim},${0.9 * (1 - p)})`} strokeWidth={rimWidth * 4} filter="url(#iris-glow)" />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={`rgba(255,255,255,${0.95 * (1 - p)})`} strokeWidth={rimWidth} />
        </svg>
      )}
    </AbsoluteFill>
  );
};

/* ── the brand mark ───────────────────────────────────────────── */

/**
 * The DoOrDie mark (src/components/layout/logo.tsx: a ring for the cycle of
 * days, one node for today, a short stem) drawn in the film's light. Each part
 * draws on its own: `ring`, `inner`, `stem`, `node` from 0 to 1.
 */
export const Mark: React.FC<{
  size: number;
  ring?: number;
  inner?: number;
  stem?: number;
  node?: number;
  glow?: number;
  tone?: "light" | "dark";
  spin?: number;
}> = ({ size, ring = 1, inner = 1, stem = 1, node = 1, glow = 1, tone = "dark", spin = 0 }) => {
  const R = 12.5;
  const r = 7;
  const CR = 2 * Math.PI * R;
  const cr = 2 * Math.PI * r;
  const id = `rm-${tone}`;
  const ringA = tone === "dark" ? "#ffffff" : "#2b2550";
  const ringB = tone === "dark" ? LILAC : VIOLET;
  return (
    <svg width={size} height={size} viewBox="-4 -4 40 40" style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={ringA} />
          <stop offset="0.55" stopColor={ringB} />
          <stop offset="1" stopColor={tone === "dark" ? "#9d8cff" : "#8b7cf0"} />
        </linearGradient>
        <radialGradient id={`${id}-node`}>
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor={LILAC} />
          <stop offset="1" stopColor={VIOLET} />
        </radialGradient>
        <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={1.2} />
        </filter>
      </defs>
      <g transform="rotate(-90 16 16)">
        <circle cx={16} cy={16} r={R} fill="none" stroke={`rgba(124,108,240,${0.45 * glow})`} strokeWidth={3.4} filter={`url(#${id}-blur)`} strokeDasharray={CR} strokeDashoffset={CR * (1 - ring)} />
        <circle cx={16} cy={16} r={R} fill="none" stroke={`url(#${id}-ring)`} strokeWidth={1.5} strokeLinecap="round" strokeDasharray={CR} strokeDashoffset={CR * (1 - ring)} />
        <circle cx={16} cy={16} r={r} fill="none" stroke={tone === "dark" ? "rgba(216,206,255,0.5)" : "rgba(76,60,196,0.45)"} strokeWidth={1.5} strokeDasharray={cr} strokeDashoffset={cr * (1 - inner)} />
      </g>
      {ring > 0.98 && (
        <circle cx={16} cy={16} r={R} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth={0.55} strokeDasharray={`${CR * 0.07} ${CR}`} transform={`rotate(${spin - 90} 16 16)`} />
      )}
      <line x1={16} y1={3.5} x2={16} y2={3.5 + 5.5 * stem} stroke={tone === "dark" ? "rgba(199,184,255,0.75)" : "rgba(108,92,231,0.6)"} strokeWidth={1.5} strokeLinecap="round" />
      {node > 0 && (
        <>
          <circle cx={16} cy={3.5} r={9 * node} fill={`rgba(124,108,240,${0.16 * glow * node})`} />
          <circle cx={16} cy={3.5} r={2.4 * node} fill={`url(#${id}-node)`} />
        </>
      )}
    </svg>
  );
};

/** "DoOrDie", the wordmark (Comfortaa bold, as the app sets it), letter by letter. */
export const Wordmark2: React.FC<{ size: number; p?: number; color?: string; suffix?: string; suffixColor?: string; suffixP?: number }> = ({
  size,
  p = 1,
  color = WHITE,
  suffix,
  suffixColor = LILAC,
  suffixP = 1,
}) => (
  <div style={{ display: "flex", alignItems: "baseline", whiteSpace: "nowrap" }}>
    <div style={{ fontFamily: BRAND, fontWeight: 700, fontSize: size, letterSpacing: "-0.03em", color, display: "flex" }}>
      {"DoOrDie".split("").map((ch, i) => {
        const q = clamp(p * 1.6 - i * 0.09, 0, 1);
        return (
          <span key={i} style={{ opacity: q, transform: `translateY(${(1 - q) * 0.22}em)`, filter: `blur(${(1 - q) * 8}px)`, display: "inline-block" }}>
            {ch}
          </span>
        );
      })}
    </div>
    {suffix && (
      <div
        style={{
          fontFamily: POPPINS,
          fontWeight: 300,
          fontSize: size * 0.94,
          marginLeft: size * 0.26,
          letterSpacing: "-0.01em",
          color: suffixColor,
          opacity: suffixP,
          transform: `translateX(${(1 - suffixP) * 30}px)`,
          filter: `blur(${(1 - suffixP) * 10}px)`,
        }}
      >
        {suffix}
      </div>
    )}
  </div>
);

/* ── typography ───────────────────────────────────────────────── */

/**
 * A campaign line: each word rises through a mask, the letter spacing settles,
 * and an optional light passes across. Leaves by sinking and fading at `out`.
 */
export const Line: React.FC<{
  text: string;
  f: number;
  at: number;
  out?: number;
  size: number;
  weight?: number;
  color?: string;
  gradient?: string;
  tracking?: number;
  stagger?: number;
  align?: "left" | "center" | "right";
  style?: React.CSSProperties;
  font?: string;
  upper?: boolean;
  shadow?: string;
}> = ({ text, f, at, out = 1e9, size, weight = 600, color = WHITE, gradient, tracking = 0.02, stagger = 3, align = "left", style, font = POPPINS, upper = true, shadow }) => {
  const words = text.split(" ");
  const leave = ramp(f, out, out + 14, EASE.in);
  if (f < at - 1 || leave >= 1) return null;
  const settle = ramp(f, at, at + 34, EASE.out);
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
        gap: `0 ${size * 0.28}px`,
        fontFamily: font,
        fontWeight: weight,
        fontSize: size,
        lineHeight: 1.06,
        letterSpacing: `${tracking + (1 - settle) * 0.12}em`,
        opacity: 1 - leave,
        transform: `translateY(${leave * 18}px)`,
        filter: leave > 0 ? `blur(${leave * 6}px)` : undefined,
        ...style,
      }}
    >
      {words.map((w, i) => {
        const q = ramp(f, at + i * stagger, at + i * stagger + 20, EASE.out);
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", paddingBottom: size * 0.08, marginBottom: -size * 0.08 }}>
            <span
              style={{
                display: "inline-block",
                transform: `translateY(${(1 - q) * 105}%)`,
                color: gradient ? "transparent" : color,
                backgroundImage: gradient,
                WebkitBackgroundClip: gradient ? "text" : undefined,
                backgroundClip: gradient ? "text" : undefined,
                textShadow: gradient ? undefined : shadow,
              }}
            >
              {upper ? w.toUpperCase() : w}
            </span>
          </span>
        );
      })}
    </div>
  );
};

export const VIOLET_GRADIENT = `linear-gradient(100deg, #ffffff 0%, ${LILAC} 45%, #9d8cff 100%)`;
export const INK_GRADIENT = `linear-gradient(100deg, #2b2380 0%, ${VIOLET} 70%, #9d8cff 100%)`;
export const PEACH_GRADIENT = `linear-gradient(100deg, #ffffff 0%, ${PEACH} 70%, #ff8f7a 100%)`;

/** An act's small heading, top left: a ring glyph, the act number and its name. */
export const Chapter: React.FC<{ f: number; at: number; out: number; n: string; title: string; dark?: boolean }> = ({ f, at, out, n, title, dark }) => {
  const o = Math.min(ramp(f, at, at + 18), 1 - ramp(f, out - 14, out, EASE.in));
  if (o <= 0) return null;
  const tr = interpolate(ramp(f, at, at + 30), [0, 1], [0.5, 0.32]);
  const col = dark ? "rgba(247,246,255,0.86)" : "rgba(24,24,40,0.72)";
  return (
    <div style={{ position: "absolute", left: 96, top: 78, display: "flex", alignItems: "center", gap: 16, opacity: o, fontFamily: POPPINS }}>
      <svg width={26} height={26} viewBox="0 0 32 32">
        <circle cx={16} cy={16} r={12.5} fill="none" stroke={dark ? "rgba(247,246,255,0.5)" : "rgba(24,24,40,0.35)"} strokeWidth={1.8} />
        <circle cx={16} cy={3.5} r={3} fill={VIOLET} />
      </svg>
      <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: "0.22em", color: dark ? LILAC : VIOLET }}>{n}</span>
      <span style={{ width: 28, height: 1.5, background: dark ? "rgba(247,246,255,0.35)" : "rgba(24,24,40,0.25)" }} />
      <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: `${tr}em`, color: col }}>{title.toUpperCase()}</span>
    </div>
  );
};

/** A feature's name on a small glass pill, with the node dot. */
export const Tag: React.FC<{ f: number; at: number; out?: number; label: string; x: number; y: number; dark?: boolean; anchor?: "left" | "center" | "right" }> = ({
  f,
  at,
  out = 1e9,
  label,
  x,
  y,
  dark,
  anchor = "left",
}) => {
  const o = Math.min(ramp(f, at, at + 14), 1 - ramp(f, out, out + 12, EASE.in));
  if (o <= 0) return null;
  const tx = anchor === "center" ? "-50%" : anchor === "right" ? "-100%" : "0";
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(${tx}, ${(1 - ramp(f, at, at + 18)) * 10}px)`,
        opacity: o,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 18px 10px 14px",
        borderRadius: 999,
        background: dark ? "rgba(20,18,32,0.62)" : "rgba(255,255,255,0.74)",
        boxShadow: dark ? "0 0 0 1px rgba(255,255,255,0.14), 0 12px 30px rgba(0,0,0,0.4)" : "0 0 0 1px rgba(255,255,255,0.9), 0 12px 30px rgba(40,30,90,0.16)",
        backdropFilter: "blur(14px)",
        fontFamily: POPPINS,
        fontSize: 21,
        fontWeight: 600,
        letterSpacing: "0.01em",
        color: dark ? WHITE : PAPER_INK,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 10, height: 10, borderRadius: 99, background: VIOLET, boxShadow: `0 0 0 4px rgba(108,92,231,0.22)` }} />
      {label}
    </div>
  );
};

/** Lines of light from one point to others, drawn as `p` goes 0 → 1 (each from its own start). */
export const Links: React.FC<{ from: [number, number]; to: [number, number][]; f: number; at: number[]; dur?: number; color?: string; width?: number }> = ({
  from,
  to,
  f,
  at,
  dur = 18,
  color = "199,184,255",
  width = 2,
}) => (
  <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
    {to.map(([x, y], i) => {
      const p = ramp(f, at[i] ?? at[0], (at[i] ?? at[0]) + dur, EASE.inOut);
      if (p <= 0) return null;
      const ex = lerp(from[0], x, p);
      const ey = lerp(from[1], y, p);
      return (
        <g key={i}>
          <line x1={from[0]} y1={from[1]} x2={ex} y2={ey} stroke={`rgba(${color},0.32)`} strokeWidth={width * 4} strokeLinecap="round" style={{ filter: "blur(4px)" }} />
          <line x1={from[0]} y1={from[1]} x2={ex} y2={ey} stroke={`rgba(${color},0.95)`} strokeWidth={width} strokeLinecap="round" />
          <circle cx={ex} cy={ey} r={5 * p} fill="#ffffff" />
        </g>
      );
    })}
    <circle cx={from[0]} cy={from[1]} r={7} fill="#ffffff" />
    <circle cx={from[0]} cy={from[1]} r={18} fill={`rgba(${color},0.25)`} />
  </svg>
);

export { clamp };
