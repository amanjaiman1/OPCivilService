import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { EASE, FPS, clamp, drift, invLerp, lerp, rng } from "../../lib/anim";
import { FCUE, fsection } from "../../lib/focus";
import { FONT } from "../../lib/palette";
import { Panel } from "../../components/panel";
import { Glow, Sheen, Vignette } from "../../components/light";
import { Super, Eyebrow, Tag, words } from "../../components/type";
import { TAKES, mark, take } from "../../components/media";

/**
 * Focus Edition, THE ART OF FOCUS (Focus Mode, about 17 seconds).
 *
 * A, a world of distractions: notifications orbit in depth and ping, each
 * one pulling a thread of the student's attention (the crimson point) toward
 * it, until the attention is in pieces. On "every focused moment matters"
 * the world stops, falls silent and dissolves into one point.
 * B, Choose: the point opens into a precision ring, "Focus Mode"; the ring
 * becomes four rings in space, one for each way to study, lit as the real
 * Focus Mode is clicked through (Quick focus, Deep Work, Countdown,
 * Stopwatch) and Quick focus is started for Economy.
 * C, Focus: the rings close into one monumental ring around the real
 * running timer; a shock of quiet pushes the last noise out of frame and the
 * real 25 minutes pass in a time-lapse, the ring filling minute by minute.
 * D, Accomplish: the real summary, "Another step forward.", the 25 minutes
 * added to the Daily Journal (Economy, 2 h 30 min to 2 h 55 min) and
 * verified in the cloud, with the session's History and Insights.
 *
 * Every screen is the real app (D-focus-flow, D-focus-accomplish), filmed on
 * a made-up demonstration account against the local mock. "Silence the
 * noise" is a metaphor: Focus Mode doesn't block apps or watch the device;
 * it measures the session from the clock, and the time goes into the
 * journal only when the student chooses. Availability as the product
 * describes it: rolling out to accounts, open to everyone in the demo.
 */

const FLOW = "D-focus-flow";
const ACC = "D-focus-accomplish";
const CX = 960;
const CY = 540;
const PERSP = 1400;
const TAU = Math.PI * 2;

/** Linear interpolation through (x, y) knots, held at the ends. */
function through(knots: [number, number][], x: number) {
  if (x <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    const [x0, y0] = knots[i - 1], [x1, y1] = knots[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return knots[knots.length - 1][1];
}

/**
 * Seconds of the filmed session shown on a frame of D-focus-flow: real time
 * from the start mark to the lapse mark, then the time-lapse's own curve
 * (film.ts timeLapse: 150 frames, eased in and out, 25 minutes in all).
 */
function sessionSeconds(frame: number) {
  const start = mark(FLOW, "start"), lapse = mark(FLOW, "lapse");
  if (frame < lapse) return Math.max(0, (frame - start) / FPS);
  const frames = 150, base = 1000 / 60, total = 25 * 60000 - 1500 + 300, extra = total - frames * base;
  const ease = (x: number) => x - Math.sin(TAU * x) / TAU;
  const i = frame - lapse;
  return 1.5 + ((i + 1) * base + extra * ease(clamp((i + 1) / frames))) / 1000;
}

/* ── A: the noise ─────────────────────────────────────────────── */

const NOISE: [string, string, string][] = [
  ["Messages", "3 new messages", "#5FB07A"],
  ["Study group", "did anyone finish GS2?", "#5E9FC4"],
  ["Video", "10 toppers' daily routines", "#C45A5A"],
  ["Shop", "Sale ends tonight", "#C98A4A"],
  ["Mail", "47 unread", "#5A7FC4"],
  ["Reels", "'study with me' · 2.1M views", "#C4577A"],
  ["News", "Breaking: just in", "#9067B8"],
  ["Social", "Someone mentioned you", "#6E6AC4"],
  ["Game", "Your streak ends in 1 h", "#C4A84A"],
  ["Trending", "Everyone is talking about it", "#C46A82"],
  ["Stream", "A new episode is out", "#5AAEC4"],
  ["Phone", "Missed call", "#5FB07A"],
  ["Live", "Live now: join 3,400 others", "#C45A50"],
  ["Chat", "2 friends are online", "#9A64C4"],
  ["Feed", "You have new followers", "#5A7FC4"],
  ["Deals", "Only 2 left at this price", "#C99A4A"],
  ["Music", "Your new mix is ready", "#C45A9A"],
  ["Updates", "Restart to install?", "#7A8AA0"],
  ["Group call", "4 people are in the call", "#5FB07A"],
  ["Quiz", "Beat your friends today", "#C4A84A"],
];

interface Shard {
  app: string;
  text: string;
  color: string;
  R: number;
  a0: number;
  w: number;
  y0: number;
  order: number;
}

const SHARDS: Shard[] = (() => {
  const r = rng(808);
  return NOISE.map(([app, text, color], i) => ({
    app,
    text,
    color,
    R: 340 + r() * 500,
    a0: r() * TAU,
    w: (0.2 + r() * 0.32) * (i % 3 === 0 ? -1 : 1),
    y0: (r() - 0.5) * 560,
    order: r(),
  }));
})();

/** Ping times: notifications arriving faster and faster until the world stops. */
const PINGS: { at: number; shard: number }[] = (() => {
  const out: { at: number; shard: number }[] = [];
  let t = 0.3;
  for (let k = 0; t < 3.86; k++) {
    out.push({ at: t, shard: (k * 7 + 3) % NOISE.length });
    t += Math.max(0.12, 0.42 - 0.085 * t);
  }
  return out;
})();

/** The orbit's clock: real time, slowing to a stop at the freeze. */
const orbitTime = (u: number, freeze: number) => {
  const a = freeze - 0.2;
  if (u <= a) return u;
  const x = Math.min(u - a, 0.5);
  return a + x - x * x;
};

function shardAt(s: Shard, tt: number, zoom: number) {
  const a = s.a0 + s.w * tt;
  const x3 = s.R * Math.cos(a);
  const z3 = s.R * Math.sin(a) * 0.55;
  const y3 = s.y0 + s.R * Math.sin(a) * 0.15;
  const k = (PERSP / (PERSP - z3)) * zoom;
  return { x: CX + x3 * k, y: CY + y3 * k, k, z: z3 };
}

/* ── B: the four ways to study ────────────────────────────────── */

const MODES = [
  { label: "Quick focus · Pomodoro · 25 min focus · 5 min breaks", mark: "pomodoro" },
  { label: "Deep concentration · Deep Work · 1 h", mark: "deep" },
  { label: "Set my own time · Countdown · 30 min", mark: "countdown" },
  { label: "Study freely · Stopwatch · up to 4 h", mark: "stopwatch" },
];
const TILTS = [
  { rx: 48, ry: -14, rz: 0 },
  { rx: 40, ry: 22, rz: 30 },
  { rx: 55, ry: 6, rz: -24 },
  { rx: 34, ry: -26, rz: 60 },
];

const Steps: React.FC<{ active: number; opacity: number; style?: React.CSSProperties }> = ({ active, opacity, style }) => (
  <div style={{ position: "absolute", display: "flex", justifyContent: "center", gap: 26, fontFamily: FONT.sans, fontSize: 21, letterSpacing: "0.22em", opacity, ...style }}>
    {["CHOOSE", "FOCUS", "ACCOMPLISH"].map((s, i) => (
      <span key={s} style={{ color: i === active ? "#FF9AAB" : i < active ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.3)", fontWeight: i === active ? 600 : 400 }}>
        {s}
        {i < 2 ? <span style={{ color: "rgba(255,255,255,0.22)", marginLeft: 26 }}>·</span> : null}
      </span>
    ))}
  </div>
);

/* ── the scene ────────────────────────────────────────────────── */

export const S08F: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const S = fsection("S08F");
  const u = t - S.from;
  const at = (k: string) => FCUE[k] - S.from;
  const freeze = at("focusFreeze"), point = at("focusPoint"), intro = at("focusIntro"), titleAt = at("focusTitle");
  const split = at("focusModes"), start = at("focusStart"), lapse = at("focusLapse"), done = at("focusDone");
  const credit = at("focusCredit"), less = at("focusLess"), every = at("focusEvery");
  const len = S.to - S.from;

  // The two takes, each on the edit's clock.
  // The lapse is held on its last frame before the break begins by itself (frame 610: 25:00 passes).
  const flowFrame = through([[split, mark(FLOW, "deep")], [start, mark(FLOW, "start")], [lapse, mark(FLOW, "lapse")], [done, mark(FLOW, "lapse") + 144]], u);
  // D-focus-accomplish (until it is filmed, D shows nothing from it).
  const hasAcc = Boolean(TAKES[ACC]);
  const accMark = (k: string, d: number) => (hasAcc ? mark(ACC, k) : d);
  // The summary, from just after Finish to the verified save; held there (History and Insights are the cards beside it).
  const accFrame = Math.min(accMark("history", 279) - 4, through([[done, accMark("finish", 33) + 10], [credit, accMark("credit", 171)], [len + 1, accMark("credit", 171) + (len + 1 - credit) * FPS]], u));
  const progress = clamp(sessionSeconds(flowFrame) / 1500);
  const activeMode = flowFrame >= mark(FLOW, "pomodoro") ? 0 : flowFrame >= mark(FLOW, "stopwatch") ? 3 : flowFrame >= mark(FLOW, "countdown") ? 2 : flowFrame >= mark(FLOW, "deep") - 4 ? 1 : -1;

  // ── A ──
  const zoom = lerp(0.96, 1.1, EASE.inOut(invLerp(-0.3, freeze + 0.6, u)));
  const tt = orbitTime(u, freeze);
  const frozen = EASE.inOut(invLerp(freeze, freeze + 0.45, u));
  const noiseIn = EASE.out(invLerp(-0.3, 0.6, u));
  const shards = SHARDS.map((s, i) => ({ s, i, p: shardAt(s, tt, zoom) })).sort((a, b) => a.p.z - b.p.z);
  const pingEnv = (i: number) => PINGS.reduce((m, p) => (p.shard === i && u >= p.at && u < p.at + 0.4 ? Math.max(m, Math.sin((Math.PI * (u - p.at)) / 0.4)) : m), 0);
  const fades = (order: number) => EASE.inOut(clamp((u - (freeze + 0.45 + order * 0.3)) / 0.55));
  const gather = EASE.inOut(invLerp(freeze + 0.45, point - 0.1, u));
  const heard = PINGS.filter((p) => p.at <= Math.min(u, freeze));
  const pieces = Math.min(5, 1 + Math.floor(clamp(u / 3.2) * 4));
  const shake = (1 - frozen) * clamp(u / 3.6) * 5;
  const attention = { x: CX + drift(u, 3, 2.2) * shake, y: CY + drift(u, 8, 2.6) * shake };

  // ── B ──
  const ring = EASE.out(invLerp(intro, intro + 0.9, u));
  const toSplit = EASE.inOut(invLerp(split, split + 0.9, u));
  const toStart = EASE.inOut(invLerp(start, start + 0.75, u));
  const sysX = lerp(lerp(CX, 600, toSplit), CX, toStart);
  const sysY = lerp(lerp(CY, 560, toSplit), 500, toStart);
  const titleOut = EASE.inOut(invLerp(start - 0.2, start + 0.3, u));
  const panelIn = EASE.cine(invLerp(split + 0.05, split + 0.9, u));

  // ── C ──
  const shock = invLerp(start, start + 0.9, u);
  const push = EASE.inOut(invLerp(start + 0.5, done, u));
  const monoR = lerp(400, 418, push);
  const bloom = clamp(1 - Math.abs(u - (done + 0.06)) / 0.22);
  const toD = EASE.inOut(invLerp(done - 0.05, done + 0.2, u));
  const dIn = EASE.cine(invLerp(done, done + 0.55, u));

  // The Focus Mode panel, from a card at the right (B) to the dial, magnified (C).
  const kB = 760 / 928, kC = lerp(1.5, 1.6, push);
  const k = lerp(kB, kC, toStart);
  const W = 928 * k;
  const dialX = lerp(1010 + 464 * kB, CX, toStart), dialY = lerp(175 + 311 * kB, 500, toStart);
  const px = dialX - 464 * k, py = dialY - 311 * k;
  const maskR = lerp(2600, 470, EASE.inOut(invLerp(start + 0.1, start + 0.85, u)));
  const dialMask = `radial-gradient(circle at ${dialX}px ${dialY}px, #000 ${maskR * 0.72}px, transparent ${maskR}px)`;

  // Faint noise left at the edges in B, blown out of frame by the quiet in C.
  const edge = rng(919);
  const edgeNoise = Array.from({ length: 9 }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    return { i, x: side < 0 ? 60 + edge() * 260 : 1600 + edge() * 260, y: 80 + edge() * 900, n: NOISE[(i * 5 + 2) % NOISE.length], side, ph: edge() * 9 };
  });

  return (
    <AbsoluteFill style={{ background: "#050407", overflow: "hidden" }}>
      <AbsoluteFill style={{ background: "radial-gradient(70% 65% at 50% 50%, #120A0E 0%, #060407 60%, #020203 100%)" }} />
      <Glow x={CX} y={CY} r={lerp(700, 260, gather)} color={`rgba(214,39,64,${lerp(0.1, 0.22, gather)})`} opacity={1 - toStart} />

      {/* A: the notifications in orbit, the threads of attention, then the stillness and the dissolve. */}
      {u < point + 0.2 && (
        <AbsoluteFill style={{ opacity: noiseIn }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            {/* Ping rings. */}
            {PINGS.filter((p) => u >= p.at && u < p.at + 0.6 && u < freeze + 0.3).map((p, k2) => {
              const q = shardAt(SHARDS[p.shard], orbitTime(p.at, freeze), zoom);
              const e = (u - p.at) / 0.6;
              return <circle key={k2} cx={q.x} cy={q.y} r={30 + e * 120 * q.k} fill="none" stroke="rgba(255,120,140,0.55)" strokeWidth={2} opacity={(1 - e) * (1 - frozen)} />;
            })}
            {/* The threads: each recent ping pulls a piece of the attention toward it. */}
            {Array.from({ length: pieces }, (_, j) => {
              const ping = heard[heard.length - 1 - j];
              if (!ping) return null;
              const q = shardAt(SHARDS[ping.shard], tt, zoom);
              const pull = (0.22 + 0.07 * j + 0.04 * Math.sin(u * 3 + j)) * (1 - gather);
              const snap = EASE.out(clamp((Math.min(u, freeze) - ping.at) / 0.2));
              const fx = lerp(attention.x, lerp(attention.x, q.x, pull), snap), fy = lerp(attention.y, lerp(attention.y, q.y, pull), snap);
              const op = (0.75 - j * 0.12) * (1 - gather) * lerp(1, 0.5, frozen);
              return (
                <g key={j} opacity={op}>
                  <line x1={attention.x} y1={attention.y} x2={q.x} y2={q.y} stroke="rgba(255,90,115,0.75)" strokeWidth={j ? 1.6 : 2.4} strokeDasharray={j ? "4 8" : undefined} />
                  <circle cx={fx} cy={fy} r={5.5} fill="#FF6E86" />
                  <circle cx={fx} cy={fy} r={13} fill="rgba(255,90,115,0.18)" />
                </g>
              );
            })}
          </svg>
          {/* The notifications themselves. */}
          {shards.map(({ s, i, p }) => {
            const f = fades(s.order);
            if (f >= 1) return null;
            const ping = pingEnv(i) * (1 - frozen);
            const depth = clamp((p.z + 520) / 1040);
            const op = (0.5 + 0.5 * depth) * (1 - f) * lerp(1, 0.55, frozen);
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: p.x,
                  top: p.y,
                  transform: `translate(-50%, -50%) scale(${p.k * 1.02 * (1 + 0.1 * ping) * (1 - 0.25 * f)})`,
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "13px 20px 13px 14px",
                  borderRadius: 18,
                  background: "rgba(36,36,42,0.94)",
                  border: `1px solid ${ping > 0.05 ? `rgba(255,120,140,${0.3 + 0.5 * ping})` : "rgba(255,255,255,0.12)"}`,
                  boxShadow: `0 14px 34px rgba(0,0,0,0.55)${ping > 0.05 ? `, 0 0 ${30 * ping}px rgba(214,39,64,${0.5 * ping})` : ""}`,
                  fontFamily: FONT.sans,
                  whiteSpace: "nowrap",
                  opacity: op,
                  filter: frozen > 0.02 ? `grayscale(${frozen * 0.8})` : undefined,
                }}
              >
                <span style={{ width: 30, height: 30, borderRadius: 9, background: s.color, opacity: 0.85, flexShrink: 0 }} />
                <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "rgba(255,255,255,0.6)", letterSpacing: "0.04em" }}>{s.app}</span>
                  <span style={{ fontSize: 21, color: "#ECECF0" }}>{s.text}</span>
                </span>
                {ping > 0.05 && <span style={{ position: "absolute", right: -9, top: -9, minWidth: 26, height: 26, borderRadius: 13, background: "#E0344E", color: "#fff", fontSize: 14, fontWeight: 600, display: "grid", placeItems: "center", opacity: ping }}>{(i % 9) + 1}</span>}
              </div>
            );
          })}
          {/* The dissolve: every notification breaks into light that drifts to the centre. */}
          {u > freeze + 0.3 &&
            shards.map(({ s, i, p }) =>
              Array.from({ length: 7 }, (_, j) => {
                const r2 = rng(i * 31 + j * 7 + 5);
                const ox = (r2() - 0.5) * 300 * p.k, oy = (r2() - 0.5) * 60 * p.k;
                const q = EASE.inOut(clamp((u - (freeze + 0.45 + s.order * 0.3 + r2() * 0.15)) / 0.8));
                if (q <= 0 || q >= 1) return null;
                const sx = p.x + ox, sy = p.y + oy;
                const mx = (sx + CX) / 2 + (r2() - 0.5) * 260, my = (sy + CY) / 2 + (r2() - 0.5) * 260;
                const x = (1 - q) * (1 - q) * sx + 2 * (1 - q) * q * mx + q * q * CX;
                const y = (1 - q) * (1 - q) * sy + 2 * (1 - q) * q * my + q * q * CY;
                const d = 3 + r2() * 4;
                return <div key={`${i}-${j}`} style={{ position: "absolute", left: x - d, top: y - d, width: d * 2, height: d * 2, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(255,190,200,0.95), rgba(214,39,64,0.35) 60%, transparent)", opacity: Math.sin(Math.PI * q) }} />;
              }),
            )}
        </AbsoluteFill>
      )}

      {/* The point: the attention, in one piece. */}
      {u < titleAt + 0.2 && (() => {
        const gone = EASE.inOut(invLerp(titleAt - 0.35, titleAt, u));
        const beat = Math.max(0, Math.sin((u - point) * 6)) * clamp(u - point) * (1 - ring);
        return (
          <>
            <Glow x={attention.x} y={attention.y} r={lerp(40, 120, gather) * (1 + 0.25 * beat)} color="rgba(255,90,115,0.55)" opacity={noiseIn * (1 - gone)} />
            <div style={{ position: "absolute", left: attention.x - 7, top: attention.y - 7, width: 14, height: 14, borderRadius: 7, background: "#FFE4E9", boxShadow: "0 0 18px rgba(255,102,125,0.9)", opacity: noiseIn * (1 - gone), transform: `scale(${1 + 0.35 * beat})` }} />
          </>
        );
      })()}

      {/* Noise still at the edges in B; the quiet blows it out of frame at the start. */}
      {u > intro && u < start + 0.9 &&
        edgeNoise.map(({ i, x, y, n, side, ph }) => {
          const away = EASE.in(shock);
          const op = 0.16 * EASE.out(invLerp(intro + 0.3 + i * 0.08, intro + 1.1 + i * 0.08, u)) * (1 - shock);
          if (op <= 0.005) return null;
          return (
            <div key={i} style={{ position: "absolute", left: x + side * away * 420 + drift(u, ph, 0.5) * 16, top: y + drift(u, ph + 4, 0.4) * 12, padding: "10px 16px", borderRadius: 14, background: "rgba(60,60,68,0.9)", fontFamily: FONT.sans, fontSize: 18, color: "#E4E4EA", whiteSpace: "nowrap", opacity: op, transform: `scale(${0.8 - away * 0.2})` }}>
              {n[1]}
            </div>
          );
        })}

      {/* B and C: the rings. One precision ring, then four in space (the four ways to study), then one monumental ring around the timer. */}
      {u > intro && (
        <AbsoluteFill style={{ perspective: 1600, perspectiveOrigin: `${sysX}px ${sysY}px`, opacity: 1 - toD }}>
          {MODES.map((m, j) => {
            const R = lerp(lerp(250, 250 + j * 50, toSplit), monoR, toStart);
            const tilt = TILTS[j];
            const spin = (u - split) * (j % 2 ? -9 : 7) * (1 - toStart);
            const rx = tilt.rx * toSplit * (1 - toStart), ry = tilt.ry * toSplit * (1 - toStart), rz = tilt.rz * toSplit * (1 - toStart) + spin;
            const lit = j === activeMode && toStart < 1 ? 1 : 0;
            const draw = j === 0 ? ring : toSplit;
            const opacity = (j === 0 ? 1 : toSplit) * (1 - toStart);
            if (opacity <= 0.01) return null;
            const size = R * 2 + 80;
            const c = size / 2;
            return (
              <div key={j} style={{ position: "absolute", left: sysX - c, top: sysY - c, width: size, height: size, transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`, opacity }}>
                <svg width={size} height={size} style={{ overflow: "visible" }}>
                  <defs>
                    <path id={`fring-${j}`} d={`M ${c} ${c + R + 26} A ${R + 26} ${R + 26} 0 1 1 ${c + 0.01} ${c + R + 26}`} />
                  </defs>
                  <circle cx={c} cy={c} r={R} fill="none" stroke={lit ? "rgba(255,102,125,0.25)" : "rgba(255,255,255,0.05)"} strokeWidth={lit ? 14 : 8} />
                  <circle cx={c} cy={c} r={R} fill="none" stroke={lit ? "#FF667D" : "rgba(255,255,255,0.38)"} strokeWidth={lit ? 3 : 1.6} strokeDasharray={`${TAU * R * draw} ${TAU * R}`} transform={`rotate(-90 ${c} ${c})`} />
                  {j === 0 &&
                    Array.from({ length: 60 }, (_, q) => {
                      const a = (q / 60) * TAU - Math.PI / 2;
                      const shown = q / 60 <= ring;
                      const major = q % 5 === 0;
                      const r0 = R + 10, r1 = R + (major ? 26 : 17);
                      return shown ? <line key={q} x1={c + r0 * Math.cos(a)} y1={c + r0 * Math.sin(a)} x2={c + r1 * Math.cos(a)} y2={c + r1 * Math.sin(a)} stroke="rgba(255,255,255,0.45)" strokeWidth={major ? 2 : 1} opacity={(1 - toSplit) * (1 - toStart)} /> : null;
                    })}
                  {toSplit > 0.05 && (
                    <text fontFamily="Poppins" fontSize={17} letterSpacing="4" fill={lit ? "#FFB3C0" : "rgba(255,255,255,0.62)"} fontWeight={lit ? 600 : 500} opacity={toSplit * (1 - titleOut)}>
                      <textPath href={`#fring-${j}`} startOffset="50%" textAnchor="middle">
                        {m.label.toUpperCase()}
                      </textPath>
                    </text>
                  )}
                </svg>
              </div>
            );
          })}
        </AbsoluteFill>
      )}

      {/* B: "Focus Mode", inside the ring. */}
      {u > intro - 0.1 && titleOut < 1 && (
        <div style={{ position: "absolute", left: sysX - 400, width: 800, top: sysY - 92, textAlign: "center", opacity: 1 - titleOut, transform: `scale(${lerp(1, 0.66, toSplit)})` }}>
          <Eyebrow t={u} at={intro + 0.05} text="Introducing" color="rgba(255,200,210,0.75)" size={18} style={{ left: 0, right: 0, top: 0, textAlign: "center" }} />
          <Super t={u} at={titleAt} lines={[words("*Focus* Mode")]} size={104} weight={300} color="#FFF4F6" style={{ left: 0, right: 0, top: 28 }} shadow="0 0 40px rgba(214,39,64,0.55)" />
          <Eyebrow t={u} at={titleAt + 0.45} text="More attention doing your work" color="rgba(255,255,255,0.62)" size={16} style={{ left: 0, right: 0, top: 170, textAlign: "center" }} />
        </div>
      )}

      {/* B and C: the real Focus Mode, a card at the right, then the timer itself, magnified. */}
      {u > split && u < done + 0.3 && (
        <AbsoluteFill style={{ WebkitMaskImage: dialMask, maskImage: dialMask, opacity: panelIn * (1 - toD) }}>
          <Panel name={FLOW} frame={flowFrame} x={lerp(1960, px, panelIn)} y={py} width={W} crop={{ x: 336, y: 34, w: 928, h: 832 }} dark radius={30} rotY={lerp(-12, 0, toStart)} rim={toStart < 0.9} shadow={1 - toStart} />
        </AbsoluteFill>
      )}

      {/* C: the monumental ring: twenty-five minutes, the head of the arc a bead of light. */}
      {u > start && u < done + 0.6 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: EASE.out(invLerp(start + 0.3, start + 0.8, u)) * (1 - EASE.inOut(invLerp(done + 0.05, done + 0.5, u))) }}>
          <circle cx={CX} cy={500} r={monoR * lerp(1, 1.35, toD)} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={2} />
          {Array.from({ length: 25 }, (_, q) => {
            const a = (q / 25) * TAU - Math.PI / 2;
            const passed = progress >= q / 25 && progress > 0.004;
            const r0 = monoR + 14, r1 = monoR + (q % 5 === 0 ? 34 : 24);
            return <line key={q} x1={CX + r0 * Math.cos(a)} y1={500 + r0 * Math.sin(a)} x2={CX + r1 * Math.cos(a)} y2={500 + r1 * Math.sin(a)} stroke={passed ? "#FF667D" : "rgba(255,255,255,0.28)"} strokeWidth={q % 5 === 0 ? 3 : 2} strokeLinecap="round" />;
          })}
          {progress > 0.001 && (
            <>
              <circle cx={CX} cy={500} r={monoR} fill="none" stroke="rgba(214,39,64,0.25)" strokeWidth={16} strokeDasharray={`${TAU * monoR * progress} ${TAU * monoR}`} transform={`rotate(-90 ${CX} 500)`} />
              <circle cx={CX} cy={500} r={monoR} fill="none" stroke="#FF667D" strokeWidth={4} strokeLinecap="round" strokeDasharray={`${TAU * monoR * progress} ${TAU * monoR}`} transform={`rotate(-90 ${CX} 500)`} />
            </>
          )}
        </svg>
      )}
      {u > start + 0.3 && u < done + 0.5 && (() => {
        const a = progress * TAU - Math.PI / 2;
        const bx = CX + monoR * Math.cos(a), by = 500 + monoR * Math.sin(a);
        const op = EASE.out(invLerp(start + 0.3, start + 0.8, u)) * (1 - EASE.inOut(invLerp(done, done + 0.35, u)));
        return (
          <>
            <Glow x={bx} y={by} r={70} color="rgba(255,102,125,0.8)" opacity={op} />
            <div style={{ position: "absolute", left: bx - 8, top: by - 8, width: 16, height: 16, borderRadius: 8, background: "#FFF1F3", boxShadow: "0 0 16px rgba(255,102,125,1)", opacity: op }} />
          </>
        );
      })()}
      {/* The quiet: one ring of air from the timer outward. */}
      {shock > 0 && shock < 1 && <div style={{ position: "absolute", left: CX - 300 - shock * 1100, top: 500 - 300 - shock * 1100, width: 600 + shock * 2200, height: 600 + shock * 2200, borderRadius: "50%", border: `2px solid rgba(255,190,200,${0.35 * (1 - shock)})`, boxShadow: `0 0 60px rgba(214,39,64,${0.25 * (1 - shock)})` }} />}

      {/* D: the real Accomplish, the journal, and the session's History and Insights. */}
      {u > done - 0.05 && hasAcc && (
        <AbsoluteFill style={{ opacity: dIn }}>
          <Glow x={CX} y={600} r={760} color="rgba(214,39,64,0.16)" opacity={1 + 0.6 * clamp(1 - Math.abs(u - credit - 0.3) / 0.6)} />
          {(() => {
            const side = EASE.cine(invLerp(credit + 0.35, credit + 1.2, u));
            return (
              <>
                <Panel name={ACC} frame={mark(ACC, "history") + 50} x={lerp(-520, 92, side)} y={360} width={470} crop={{ x: 440, y: 110, w: 720, h: 480 }} dark radius={22} rotY={16} opacity={side * 0.94} />
                <Panel name={ACC} frame={mark(ACC, "insights") + 70} x={lerp(1920, 1358, side)} y={300} width={470} crop={{ x: 440, y: 140, w: 720, h: 690 }} dark radius={22} rotY={-16} opacity={side * 0.94} />
              </>
            );
          })()}
          <Panel name={ACC} frame={accFrame} x={580} y={lerp(240, 205, dIn)} width={760} crop={{ x: 336, y: 34, w: 928, h: 832 }} dark radius={30} scale={lerp(1.05, 1, dIn)}>
            <AbsoluteFill style={{ borderRadius: 30, overflow: "hidden" }}>
              <Sheen p={invLerp(credit + 0.1, credit + 1.0, u)} color="rgba(255,190,200,0.22)" width={0.16} />
            </AbsoluteFill>
          </Panel>
          {/* The app's own confirmation. */}
          <Panel name={ACC} frame={accFrame} x={1215} y={lerp(860, 842, EASE.out(invLerp(credit + 0.25, credit + 0.8, u)))} width={430} crop={{ x: 1262, y: 724, w: 312, h: 64 }} dark radius={16} opacity={EASE.out(invLerp(credit + 0.25, credit + 0.8, u))} shadow={0.6} />
          <Eyebrow t={u} at={credit + 0.4} out={len} text="Less effort recording your work" color="rgba(255,200,210,0.7)" size={15} style={{ left: 0, right: 0, top: 918, textAlign: "center" }} />
        </AbsoluteFill>
      )}

      {/* The bloom as the ring closes: the 25 minutes, complete. */}
      {bloom > 0 && (
        <>
          <Glow x={CX} y={500 - monoR} r={520} color="rgba(255,170,185,0.85)" opacity={bloom} />
          <AbsoluteFill style={{ background: "#FFE9EC", opacity: bloom * 0.28, mixBlendMode: "screen" }} />
        </>
      )}

      <Vignette strength={0.5} />

      {/* Words on screen. */}
      <Tag t={u} at={intro + 0.5} out={done - 0.1} dark style={{ left: 64, top: 52 }}>
        Focus Mode · rolling out · try it in the interactive demo
      </Tag>
      <Steps active={u < start ? 0 : u < done ? 1 : 2} opacity={EASE.out(invLerp(split + 0.4, split + 1.0, u)) * (1 - EASE.inOut(invLerp(len - 0.5, len, u))) * (1 - 0.85 * clamp(1 - Math.abs(u - (start + 0.45)) / 0.45))} style={{ left: 0, right: 0, top: 986 }} />
      <Eyebrow t={u} at={lapse - 0.2} out={done} text="Measured from the clock · nothing on your device is watched" color="rgba(255,255,255,0.55)" size={15} style={{ left: 0, right: 0, top: 1036, textAlign: "center" }} />
      <Super t={u} at={less} out={every - 0.05} lines={[words("Less noise. More *focus*.")]} size={58} weight={300} color="#FFF4F6" style={{ left: 0, right: 0, top: 66 }} shadow="0 4px 30px rgba(0,0,0,0.9)" />
      <Super t={u} at={every} lines={[words("Make every minute *count*.")]} size={58} weight={300} color="#FFF4F6" style={{ left: 0, right: 0, top: 66 }} shadow="0 4px 30px rgba(0,0,0,0.9)" />
    </AbsoluteFill>
  );
};
