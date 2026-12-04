/*
 * PROJECT REVELATION — the eight acts of DoOrDie 2.0 (171.8 s at 30 fps).
 *
 * Version 2 (on main after PRs #104–#112): Acts III, IV and VII are new; Acts
 * V and VI play as edited for the first version, 904 frames (30.13 s) later,
 * and Act VIII 1,194 frames (39.8 s) later (HeroFrame shifts their frame).
 *
 * Every act is a pure function of the film's frame `f` (absolute, 0–5153), so
 * the cut-downs can re-use any stretch of it. Frame numbers below are the
 * film's; `time` maps give the captured take's frame for each film frame
 * (the take plays, holds, or is sped up, but every frame shown is one the
 * recorder captured from the app). Event frames come from
 * scripts/qc/events.py run over the takes (e.g. goal-intent: the Goal Studio
 * opens at take frame 36, typing 78–150, Finish at 232).
 */
import React from "react";
import { AbsoluteFill } from "remotion";
import { Phone } from "../components/kit";
import { EASE, lerp, ramp, window as win } from "../lib/anim";
import { BRAND, INK, LILAC, PAPER_INK, PEACH, POPPINS, VIOLET, WHITE } from "./look";
import {
  Aura,
  around,
  type Box,
  clamp,
  Desk,
  Floor,
  Ink,
  INK_GRADIENT,
  Iris,
  type Key,
  Line,
  Mark,
  Obsidian,
  Place,
  Shot,
  Slab,
  Stage3,
  Sweep,
  Tag,
  track,
  Vignette2,
  VIOLET_GRADIENT,
  Wordmark2,
} from "./kit";

export type P = { f: number };
const W = 1920;
const H = 1080;

/** Where the hand-drawn ring sits in the desk's last frame (desk/png/match.json, 1600×900 → 1920×1080). */
const RING = { x: 960, y: 540, r: 161.6 };

/* ── small shared pieces ──────────────────────────────────────── */

/** An act's label, top left, on a small pane so it reads over the interface. */
const Chapter: React.FC<{ f: number; at: number; out: number; n: string; title: string; dark?: boolean }> = ({ f, at, out, n, title, dark }) => {
  const o = Math.min(ramp(f, at, at + 18), 1 - ramp(f, out - 14, out, EASE.in));
  if (o <= 0) return null;
  const tr = lerp(0.42, 0.26, ramp(f, at, at + 34));
  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        top: 56,
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "12px 22px 12px 16px",
        borderRadius: 999,
        opacity: o,
        transform: `translateY(${(1 - ramp(f, at, at + 22)) * -8}px)`,
        background: dark ? "rgba(14,12,24,0.62)" : "rgba(255,255,255,0.72)",
        boxShadow: dark ? "0 0 0 1px rgba(255,255,255,0.12), 0 14px 34px rgba(0,0,0,0.4)" : "0 0 0 1px rgba(255,255,255,0.95), 0 14px 34px rgba(40,30,90,0.14)",
        backdropFilter: "blur(16px)",
        fontFamily: POPPINS,
        zIndex: 50,
      }}
    >
      <svg width={24} height={24} viewBox="0 0 32 32">
        <circle cx={16} cy={16} r={12.5} fill="none" stroke={dark ? "rgba(247,246,255,0.55)" : "rgba(24,24,40,0.35)"} strokeWidth={2} />
        <line x1={16} y1={3.5} x2={16} y2={9} stroke={VIOLET} strokeWidth={2} strokeLinecap="round" />
        <circle cx={16} cy={3.5} r={3.2} fill={VIOLET} />
      </svg>
      <span style={{ fontSize: 16, fontWeight: 600, letterSpacing: "0.2em", color: dark ? LILAC : VIOLET }}>{n}</span>
      <span style={{ width: 24, height: 1.5, background: dark ? "rgba(247,246,255,0.35)" : "rgba(24,24,40,0.22)" }} />
      <span style={{ fontSize: 16, fontWeight: 600, letterSpacing: `${tr}em`, color: dark ? "rgba(247,246,255,0.9)" : "rgba(24,24,40,0.78)" }}>{title.toUpperCase()}</span>
    </div>
  );
};

/** A soft wash under text that sits over the interface. */
const Scrim: React.FC<{ side: "left" | "bottom" | "bottomLeft"; o?: number; dark?: boolean; reach?: number }> = ({ side, o = 1, dark, reach = 46 }) => {
  const c = dark ? "4,3,8" : "250,249,255";
  const bg =
    side === "left"
      ? `linear-gradient(90deg, rgba(${c},0.94) 0%, rgba(${c},0.82) ${reach * 0.55}%, rgba(${c},0) ${reach}%)`
      : side === "bottom"
        ? `linear-gradient(0deg, rgba(${c},0.9) 0%, rgba(${c},0.6) ${reach * 0.5}%, rgba(${c},0) ${reach}%)`
        : `radial-gradient(ellipse 70% 60% at 0% 100%, rgba(${c},0.92) 0%, rgba(${c},0.6) 45%, rgba(${c},0) 75%)`;
  return <AbsoluteFill style={{ background: bg, opacity: o, pointerEvents: "none" }} />;
};

/** A full-picture shot of a take (no pane): the camera inside the app. */
const Full: React.FC<{ take: string; f: number; time: Key<number>[] | number; view: Key<Box>[] | Box; o?: number }> = ({ take, f, time, view, o = 1 }) =>
  o <= 0 ? null : (
    <AbsoluteFill style={{ opacity: o }}>
      <Shot take={take} f={f} time={time} view={view} width={W} height={H} />
    </AbsoluteFill>
  );

/** Visible between a and d, fading in a→b and out c→d. */
const vis = (f: number, a: number, b: number, c: number, d: number) => win(f, a, b, c, d);

/** Absolute box for a layout of panes: a centre (x, y) and a size. */
type Rect = { x: number; y: number; w: number; h: number };
const lerpRect = (a: Rect, b: Rect, p: number): Rect => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) });

/**
 * Panes that each arrive large in the middle, then settle into their place
 * while the next arrives: one action, several connected views.
 */
const Gather: React.FC<{
  f: number;
  items: { take: string; at: number; view: Box; label: string; slot: Rect; time?: Key<number>[] }[];
  big: Rect;
  hold?: number;
  move?: number;
  out?: number;
  dark?: boolean;
}> = ({ f, items, big, hold = 14, move = 16, out = 1e9, dark }) => {
  const leave = ramp(f, out, out + 16, EASE.in);
  return (
    <AbsoluteFill style={{ opacity: 1 - leave }}>
      {items.map((it, i) => {
        if (f < it.at) return null;
        const appear = ramp(f, it.at, it.at + 12, EASE.out);
        const settle = ramp(f, it.at + hold, it.at + hold + move, EASE.inOut);
        const r = lerpRect(big, it.slot, settle);
        const s = lerp(0.92, 1, appear);
        return (
          <div key={i} style={{ position: "absolute", left: r.x - (r.w * s) / 2, top: r.y - (r.h * s) / 2, opacity: appear, zIndex: 10 + i - Math.round(settle) * 5 }}>
            <Slab width={r.w * s} height={r.h * s} radius={lerp(26, 18, settle)} dark={dark} sweep={ramp(f, it.at, it.at + 30, EASE.inOut)} shadow={lerp(1.2, 0.8, settle)}>
              <Shot take={it.take} f={f} time={it.time ?? [[it.at, 42]]} view={it.view} width={r.w * s} height={r.h * s} />
            </Slab>
            <div style={{ position: "absolute", left: (r.w * s) / 2, top: -46, opacity: settle }}>
              <Tag f={f} at={it.at + hold + move - 6} label={it.label} x={0} y={0} anchor="center" dark={dark} />
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** A pane sliding through the picture: in from the right, out to the left. */
function slide(f: number, enter: number, exit: number, dist = 1900) {
  const a = ramp(f, enter, enter + 18, EASE.inOut);
  const b = ramp(f, exit, exit + 18, EASE.inOut);
  return { x: lerp(dist, 0, a) + lerp(0, -dist, b), ry: lerp(-16, 0, a) + lerp(0, 16, b), on: f >= enter && f <= exit + 18 };
}

/* ── Act I · The ambition (0–10 s) ────────────────────────────── */

export const ActI: React.FC<P> = ({ f }) => {
  if (f >= 336) return null;
  const fadeIn = ramp(f, 0, 18, EASE.soft);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Desk f={Math.min(f, 299)} />
      <Vignette2 strength={0.42} />
      <AbsoluteFill style={{ background: "#000", opacity: 1 - fadeIn }} />
      <div style={{ position: "absolute", left: 150, top: 420 }}>
        <Line text="Ambition." f={f} at={66} out={146} size={104} weight={600} tracking={0.16} shadow="0 2px 40px rgba(0,0,0,0.55)" />
      </div>
      <div style={{ position: "absolute", right: 140, top: 232, width: 1200 }}>
        <Line text="Discipline." f={f} at={160} out={226} size={92} weight={600} tracking={0.16} align="right" shadow="0 2px 40px rgba(0,0,0,0.55)" />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 196 }}>
        <Line text="Direction." f={f} at={256} out={288} size={88} weight={600} tracking={0.18} align="center" color="#2a2272" />
      </div>
    </AbsoluteFill>
  );
};

/* ── Act II · The revelation (10–21.4 s) ──────────────────────── */

const DASH_KEYS = {
  x: [[432, 0], [470, 0], [498, 40], [540, 390], [680, 430]] as Key<number>[],
  y: [[432, 40], [470, 0], [498, 330], [540, 24], [680, 24]] as Key<number>[],
  z: [[432, -300], [470, 0], [498, 760], [540, -700], [680, -800]] as Key<number>[],
  rx: [[432, 18], [470, 5], [498, 2], [540, 4], [680, 4]] as Key<number>[],
  ry: [[432, -6], [470, -2], [498, 0], [540, -16], [680, -19]] as Key<number>[],
};

export const ActII: React.FC<P> = ({ f }) => {
  if (f < 296 || f >= 676) return null;
  const push = 1 + 0.05 * ramp(f, 296, 372, EASE.inOut);
  const lit = ramp(f, 300, 316, EASE.out);
  const iris = ramp(f, 330, 374, EASE.inOut);
  const markScale = lerp(1, 0.2, ramp(f, 338, 378, EASE.inOut));
  const markO = 1 - ramp(f, 362, 382, EASE.soft);
  const toLight = ramp(f, 326, 340, EASE.soft);
  const dash = ramp(f, 432, 470, EASE.inOut);
  const titleO = 1 - ramp(f, 434, 448, EASE.in);
  const W1 = 1500;
  const H1 = 937.5;
  const scrollO = ramp(f, 556, 578, EASE.soft);
  const markEl = (tone: "dark" | "light", o: number) =>
    o <= 0 ? null : (
      <div style={{ position: "absolute", left: RING.x - (517 * markScale) / 2, top: RING.y - (517 * markScale) / 2, opacity: o * markO * lit }}>
        <Mark size={517 * markScale} ring={1} inner={ramp(f, 312, 336, EASE.inOut)} stem={ramp(f, 306, 322)} node={ramp(f, 302, 316, EASE.back)} glow={0.85 + 0.15 * Math.sin(f / 6)} tone={tone} spin={(f - 300) * 3} />
      </div>
    );
  return (
    <AbsoluteFill>
      {iris < 1 && (
        <AbsoluteFill style={{ transform: `scale(${push})`, transformOrigin: `${RING.x}px ${RING.y}px` }}>
          <Desk f={299} />
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            <defs>
              <filter id="ring-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation={10} />
              </filter>
            </defs>
            <circle cx={RING.x} cy={RING.y} r={RING.r} fill="none" stroke={`rgba(167,139,250,${0.8 * lit})`} strokeWidth={22} filter="url(#ring-glow)" />
            <circle cx={RING.x} cy={RING.y} r={RING.r} fill="none" stroke={`rgba(255,255,255,${0.9 * lit})`} strokeWidth={4} />
          </svg>
          <Sweep p={ramp(f, 300, 332, EASE.inOut)} opacity={0.18} />
        </AbsoluteFill>
      )}
      <Iris p={iris} cx={RING.x} cy={RING.y} r0={RING.r * push} max={1300} rim="210,198,255">
        <Aura f={f} tone="lavender" />
        <Shot
          take="boot-lavender"
          f={f}
          time={[[330, 20], [520, 210]]}
          view={[[330, around(800, 420, 914, 514)], [400, around(800, 470, 960, 540)], [470, around(800, 470, 980, 551)]]}
          width={W}
          height={H}
          style={{ position: "absolute", inset: 0, maskImage: "linear-gradient(to bottom, #000 0%, #000 71%, transparent 79%)", WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 71%, transparent 79%)" }}
        />
        {titleO > 0 && (
          <div style={{ position: "absolute", left: 0, right: 0, top: 776, display: "flex", justifyContent: "center", opacity: titleO }}>
            <Wordmark2 size={104} p={ramp(f, 380, 412)} color={PAPER_INK} suffix="2.0" suffixColor={VIOLET} suffixP={ramp(f, 398, 422)} />
          </div>
        )}
      </Iris>
      {markEl("dark", 1 - toLight)}
      {markEl("light", toLight)}
      <Iris p={dash} cx={960} cy={435} r0={60} max={1500} rim="167,139,250">
        <Aura f={f} tone="lavender" />
        <Floor y={88} opacity={0.12} />
        <Stage3 perspective={2400}>
          <Place x={track(DASH_KEYS.x, f)} y={track(DASH_KEYS.y, f)} z={track(DASH_KEYS.z, f)} rx={track(DASH_KEYS.rx, f)} ry={track(DASH_KEYS.ry, f)}>
            <Slab width={W1} height={H1} radius={26} sweep={ramp(f, 470, 545, EASE.inOut)} reflect={0.16}>
              <Shot take="dash-lav-build" f={f} time={[[432, 0], [582, 150]]} width={W1} height={H1} />
              {scrollO > 0 && (
                <div style={{ position: "absolute", inset: 0, opacity: scrollO }}>
                  <Shot take="dash-lav-scroll" f={f} time={[[556, 0], [736, 180]]} width={W1} height={H1} />
                </div>
              )}
            </Slab>
          </Place>
        </Stage3>
        <div style={{ position: "absolute", left: 110, top: 372 }}>
          <Line text="Your entire" f={f} at={542} out={652} size={64} color={PAPER_INK} />
          <Line text="preparation." f={f} at={547} out={652} size={64} color={PAPER_INK} />
          <div style={{ height: 22 }} />
          <Line text="Connected." f={f} at={588} out={652} size={108} weight={700} gradient={INK_GRADIENT} tracking={0.01} />
        </div>
      </Iris>
    </AbsoluteFill>
  );
};

/* ── Act III · Plan with purpose (21.4–48.2 s) ────────────────── */

const DEPTH = 1500;
export const ActIII: React.FC<P> = ({ f }) => {
  if (f < 642 || f >= 1470) return null;
  const iris = ramp(f, 642, 666, EASE.inOut);
  const cam = track([[642, -180], [700, 0], [732, DEPTH], [750, 2 * DEPTH], [768, 3 * DEPTH], [850, 3 * DEPTH + 160]], f);
  // The Roadmap's Journey, then the year's plan, every plan, and this week's, travelled through in depth.
  const levels = [
    { take: "horizon-journey", base: 0, start: 642, from: 14 },
    { take: "horizon-year", base: -DEPTH, start: 700, from: 44 },
    { take: "horizon-plans", base: -2 * DEPTH, start: 722, from: 30 },
    { take: "horizon-week", base: -3 * DEPTH, start: 742, from: 24 },
  ];
  const planOut = ramp(f, 834, 856, EASE.inOut);
  const studioO = ramp(f, 838, 858, EASE.soft) * (1 - ramp(f, 1046, 1060, EASE.soft));
  const ask = vis(f, 1050, 1060, 1088, 1100);
  const goalO = ramp(f, 1078, 1094, EASE.soft) * (1 - ramp(f, 1254, 1264, EASE.soft));
  const habitO = ramp(f, 1254, 1264, EASE.soft) * (1 - ramp(f, 1382, 1394, EASE.soft));
  const split = ramp(f, 1384, 1404, EASE.out);
  return (
    <Iris p={iris} rim="190,210,255">
      <Aura f={f} tone="light" />
      {planOut < 1 && (
        <AbsoluteFill style={{ opacity: 1 - planOut }}>
          <Stage3 perspective={2200} origin="58% 50%">
            {levels
              .map((lv, i) => ({ lv, i, z: lv.base + cam }))
              .sort((a, b) => a.z - b.z)
              .map(({ lv, i, z }) => {
                const o = ramp(z, -2.6 * DEPTH, -1.4 * DEPTH, EASE.soft) * (1 - ramp(z, 380, 900, EASE.soft));
                if (o <= 0.002) return null;
                return (
                  <Place key={i} x={i === 0 ? 0 : 250} y={i === 0 ? 10 : 20} z={Math.min(z, 1600)} rx={i === 0 ? lerp(10, 3, ramp(f, 642, 700)) : 2} ry={i === 0 ? 0 : -6} o={o}>
                    <Slab width={i === 0 ? 1400 : 1300} height={i === 0 ? 875 : 812.5} radius={24} sweep={i === 0 ? ramp(f, 660, 720, EASE.inOut) : -1}>
                      <Shot take={lv.take} f={f} time={[[lv.start, lv.from]]} width={i === 0 ? 1400 : 1300} height={i === 0 ? 875 : 812.5} />
                    </Slab>
                  </Place>
                );
              })}
          </Stage3>
          <div style={{ position: "absolute", left: 110, top: 370 }}>
            <Line text="A vision." f={f} at={734} out={828} size={66} color={PAPER_INK} />
            <div style={{ height: 14 }} />
            <Line text="A plan." f={f} at={752} out={828} size={66} color={PAPER_INK} />
            <div style={{ height: 14 }} />
            <Line text="A purpose." f={f} at={770} out={828} size={66} weight={700} gradient={INK_GRADIENT} />
          </div>
        </AbsoluteFill>
      )}
      {/* Next week planned in the Planning Studio: Direction, Intention, Actions, Review. */}
      <Full
        take="horizon-studio"
        f={f}
        o={studioO}
        time={[[838, 22], [862, 36], [880, 80], [896, 120], [912, 162], [924, 200], [950, 252], [962, 300], [994, 392], [1004, 452], [1010, 472], [1026, 484], [1046, 526], [1060, 536]]}
        view={[
          [838, around(800, 500, 1600, 900)],
          [868, around(960, 440, 1250, 703)],
          [914, around(960, 440, 1250, 703)],
          [930, around(960, 330, 1000, 563)],
          [954, around(960, 330, 1000, 563)],
          [970, around(960, 470, 1150, 647)],
          [1004, around(960, 470, 1150, 647)],
          [1022, around(980, 470, 1250, 703)],
          [1046, around(1130, 560, 1100, 619)],
        ]}
      />
      {studioO > 0 && <Tag f={f} at={868} out={1040} label="Planning Studio" x={1860} y={1012} anchor="right" />}
      {ask > 0 && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: ask }}>
          <Line text="Just say what you want" f={f} at={1050} out={1e9} size={72} align="center" color={PAPER_INK} />
          <div style={{ height: 8 }} />
          <Line text="to achieve." f={f} at={1056} out={1e9} size={72} weight={700} align="center" gradient={INK_GRADIENT} />
        </AbsoluteFill>
      )}
      {/* "Study 40 hours this week": typed, understood, then the Goal Studio's Finish. */}
      <Full
        take="goal-intent"
        f={f}
        o={goalO}
        time={[[1078, 30], [1092, 44], [1126, 78], [1198, 150], [1218, 200], [1232, 232], [1264, 264]]}
        view={[
          [1078, around(800, 470, 1600, 900)],
          [1104, around(983, 300, 960, 540)],
          [1170, around(983, 330, 960, 540)],
          [1200, around(983, 450, 1100, 619)],
          [1222, around(1150, 690, 1000, 563)],
          [1240, around(960, 470, 1400, 788)],
        ]}
      />
      {/* "Wake up before 6 AM": a habit that checks itself from My Health. */}
      <Full
        take="habit-intent"
        f={f}
        o={habitO}
        time={[[1254, 66], [1266, 78], [1323, 135], [1344, 196], [1356, 219], [1394, 257]]}
        view={[
          [1254, around(980, 340, 1250, 703)],
          [1323, around(980, 360, 1250, 703)],
          [1336, around(980, 470, 1250, 703)],
          [1350, around(1200, 700, 1100, 619)],
          [1362, around(980, 520, 1400, 788)],
        ]}
      />
      {split > 0 && (
        <AbsoluteFill style={{ opacity: split }}>
          <Aura f={f} tone="light" />
          <Stage3 perspective={2400}>
            <Place x={lerp(-380, -455, split)} y={36} rx={3} ry={9} z={lerp(-200, 0, split)}>
              <Slab width={860} height={538} radius={22}>
                <Shot take="goal-intent" f={f} time={336} view={around(905, 500, 1180, 738)} width={860} height={538} />
              </Slab>
            </Place>
            <Place x={lerp(380, 455, split)} y={36} rx={3} ry={-9} z={lerp(-200, 0, split)}>
              <Slab width={860} height={538} radius={22}>
                <Shot take="habit-intent" f={f} time={321} view={around(1000, 470, 1180, 738)} width={860} height={538} />
              </Slab>
            </Place>
          </Stage3>
          <Tag f={f} at={1394} label="Short Term Goals" x={505} y={232} anchor="center" />
          <Tag f={f} at={1398} label="My Habits" x={1415} y={232} anchor="center" />
        </AbsoluteFill>
      )}
      <Chapter f={f} at={650} out={1456} n="III" title="Plan with purpose" />
    </Iris>
  );
};

/* ── Act IV · Execute without friction (48.2–90.9 s) ──────────── */

/** The 2.0 tools that open from the Crown's wheel, each on its own glass stage. */
const ToolStage: React.FC<{ f: number; a: number; b: number; children: React.ReactNode }> = ({ f, a, b, children }) => {
  const o = vis(f, a, a + 14, b - 14, b);
  if (o <= 0) return null;
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <Obsidian f={f} violet={0.45} />
      {children}
    </AbsoluteFill>
  );
};

export const ActIV: React.FC<P> = ({ f }) => {
  if (f < 1446 || f >= 2752) return null;
  const iris = ramp(f, 1446, 1470, EASE.inOut);
  const a = 1 - ramp(f, 1616, 1626, EASE.soft);
  const b = ramp(f, 1616, 1626, EASE.soft);
  const capO = 1 - ramp(f, 1924, 1940, EASE.soft);
  const big: Rect = { x: 960, y: 560, w: 1200, h: 675 };
  const slot = (i: number): Rect => ({ x: 960 + (i % 2 ? 1 : -1) * 440, y: 560 + (i < 2 ? -232 : 232), w: 790, h: 444 });
  const gatherOut = ramp(f, 2076, 2096, EASE.inOut);
  const tools = f >= 2080;
  return (
    <Iris p={iris} rim="190,210,255">
      <Aura f={f} tone="light" />
      {capO > 0 && (
        <AbsoluteFill style={{ opacity: capO }}>
          {/* The Crown, the command wheel, Daily Capture at its centre, and one save. */}
          <Full
            take="capture-flow"
            f={f}
            o={a}
            time={[[1446, 0], [1482, 36], [1522, 76], [1558, 112], [1594, 166], [1626, 214]]}
            view={[
              [1446, around(800, 550, 1600, 900)],
              [1474, around(800, 730, 960, 540)],
              [1522, around(800, 720, 960, 540)],
              [1558, around(800, 500, 1100, 619)],
              [1584, around(565, 530, 960, 540)],
            ]}
          />
          <Full
            take="capture-flow"
            f={f}
            o={b}
            time={[[1616, 331], [1648, 371], [1692, 437], [1716, 467], [1742, 495], [1790, 543], [1846, 599], [1934, 669]]}
            view={[
              [1616, around(565, 540, 960, 540)],
              [1642, around(1056, 470, 960, 540)],
              [1690, around(1056, 480, 960, 540)],
              [1708, around(800, 640, 1100, 619)],
              [1734, around(960, 700, 1100, 619)],
              [1772, around(880, 720, 1000, 563)],
              [1794, around(800, 840, 560, 315)],
              [1838, around(800, 840, 560, 315)],
              [1862, around(1290, 720, 960, 540)],
            ]}
          />
          {/* The Crown closes its ring and reads "Logged". */}
          {f >= 1796 && f < 1846 && <Tag f={f} at={1814} out={1840} label="The Crown" x={960} y={170} anchor="center" />}
          <Scrim side="left" o={ramp(f, 1852, 1868) * (1 - ramp(f, 1918, 1934))} reach={50} />
          <div style={{ position: "absolute", left: 110, top: 380 }}>
            <Line text="One action." f={f} at={1858} out={1920} size={78} color={PAPER_INK} />
            <div style={{ height: 16 }} />
            <Line text="Connected" f={f} at={1886} out={1920} size={78} weight={700} gradient={INK_GRADIENT} />
            <Line text="progress." f={f} at={1890} out={1920} size={78} weight={700} gradient={INK_GRADIENT} />
          </div>
        </AbsoluteFill>
      )}
      {/* What that one save changed, in four places the app keeps. */}
      {f >= 1924 && gatherOut < 1 && (
        <AbsoluteFill style={{ opacity: 1 - gatherOut }}>
          <Gather
            f={f}
            big={big}
            items={[
              { take: "after-journal", at: 1928, view: { x: 395, y: 96, w: 1170, h: 658 }, label: "Daily Journal", slot: slot(0) },
              { take: "after-subjects", at: 1960, view: { x: 395, y: 96, w: 1170, h: 658 }, label: "Subject Progress", slot: slot(1) },
              { take: "after-goals", at: 1992, view: { x: 395, y: 236, w: 1170, h: 658 }, label: "Short Term Goals", slot: slot(2), time: [[1992, 20]] },
              { take: "after-habits", at: 2024, view: { x: 395, y: 236, w: 1170, h: 658 }, label: "My Habits", slot: slot(3), time: [[2024, 20]] },
            ]}
          />
        </AbsoluteFill>
      )}
      {/* Focus Mode: Choose, Focus (45 minutes as a time-lapse), Accomplish, into the journal. */}
      {tools && (
        <ToolStage f={f} a={2082} b={2392}>
          <Full
            take="focus-flow"
            f={f}
            time={[[2082, 56], [2094, 90], [2112, 112], [2150, 200], [2172, 252], [2200, 304], [2244, 348], [2266, 378], [2282, 400], [2302, 436], [2322, 470], [2350, 534], [2392, 592]]}
            view={[
              [2082, around(800, 660, 1200, 675)],
              [2100, around(800, 660, 1200, 675)],
              [2118, around(800, 480, 1180, 664)],
              [2168, around(800, 480, 1180, 664)],
              [2186, around(800, 440, 900, 506)],
              [2270, around(800, 450, 940, 529)],
              [2300, around(800, 500, 1180, 664)],
              [2330, around(800, 560, 1050, 591)],
              [2372, around(800, 470, 1180, 664)],
            ]}
          />
          <Tag f={f} at={2120} out={2380} label="Focus Mode" x={1860} y={60} anchor="right" dark />
          {f >= 2200 && f < 2272 && <Tag f={f} at={2206} out={2266} label="45 minutes, as a time-lapse" x={1860} y={1012} anchor="right" dark />}
        </ToolStage>
      )}
      {/* Echo, typed: Tell, Review (a permission, then four changes), Done. */}
      {f >= 2378 && (
        <ToolStage f={f} a={2378} b={2752}>
          <Full
            take="echo-flow"
            f={f}
            time={[[2378, 60], [2390, 96], [2402, 122], [2410, 148], [2468, 289], [2488, 335], [2518, 370], [2538, 405], [2596, 470], [2616, 502], [2700, 596], [2752, 606]]}
            view={[
              [2378, around(800, 660, 1200, 675)],
              [2396, around(800, 480, 1100, 619)],
              [2408, around(800, 330, 900, 506)],
              [2470, around(800, 330, 900, 506)],
              [2492, around(800, 450, 1000, 563)],
              [2540, around(800, 450, 1000, 563)],
              [2560, around(800, 470, 1100, 619)],
              [2600, around(820, 560, 1000, 563)],
              [2626, around(800, 480, 1100, 619)],
            ]}
          />
          <Tag f={f} at={2398} out={2720} label="Echo · typed" x={1860} y={60} anchor="right" dark />
        </ToolStage>
      )}
      <Chapter f={f} at={1454} out={2090} n="IV" title="Execute without friction" />
      <Chapter f={f} at={2096} out={2740} n="IV" title="Execute without friction" dark />
    </Iris>
  );
};

/* ── Act V · Make knowledge last (first version's 60.8–78.2 s; here 90.9–108.3 s) ── */

const GAPS = [0, 1, 3, 7, 14, 30, 60];
const gapX = (d: number) => 260 + (1400 * Math.log(1 + d)) / Math.log(61);

const Intervals: React.FC<P> = ({ f }) => {
  const o = vis(f, 1826, 1840, 1898, 1916);
  if (o <= 0) return null;
  const line = ramp(f, 1830, 1884, EASE.inOut);
  const head = lerp(260, 1660, line);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="gap-line" x1="0" x2="1">
            <stop offset="0" stopColor="rgba(108,92,231,0.15)" />
            <stop offset="1" stopColor="rgba(108,92,231,0.85)" />
          </linearGradient>
          <filter id="gap-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={8} />
          </filter>
        </defs>
        <line x1={260} y1={540} x2={head} y2={540} stroke="url(#gap-line)" strokeWidth={4} strokeLinecap="round" />
        <circle cx={head} cy={540} r={16} fill="rgba(124,108,240,0.6)" filter="url(#gap-glow)" opacity={line < 1 ? 1 : 0} />
        {GAPS.map((d, i) => {
          const p = ramp(f, 1832 + i * 8, 1844 + i * 8, EASE.back);
          const x = gapX(d);
          return (
            <g key={d} opacity={Math.min(1, p * 1.4)}>
              <circle cx={x} cy={540} r={26 * p} fill="rgba(124,108,240,0.14)" />
              <circle cx={x} cy={540} r={9 * p} fill={i === 0 ? PAPER_INK : VIOLET} />
              <text x={x} y={486} textAnchor="middle" fontFamily={POPPINS} fontWeight={600} fontSize={28} letterSpacing="0.12em" fill={i === 0 ? PAPER_INK : VIOLET}>
                {i === 0 ? "TODAY" : `DAY ${d}`}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: 604, textAlign: "center", fontFamily: POPPINS, fontWeight: 500, fontSize: 24, letterSpacing: "0.32em", color: "rgba(24,24,40,0.62)", opacity: ramp(f, 1864, 1884) }}>
        REVISION AT GROWING GAPS
      </div>
    </AbsoluteFill>
  );
};

/** A sliding pane of Act V. */
const VPane: React.FC<{ f: number; take: string; enter: number; exit: number; time: Key<number>[]; view: Key<Box>[] | Box }> = ({ f, take, enter, exit, time, view }) => {
  const s = slide(f, enter, exit);
  if (!s.on) return null;
  return (
    <Stage3 perspective={2400}>
      <Place x={s.x} y={-40} ry={s.ry} z={0}>
        <Slab width={1500} height={844} radius={24} sweep={ramp(f, enter + 10, enter + 50, EASE.inOut)}>
          <Shot take={take} f={f} time={time} view={view} width={1500} height={844} />
        </Slab>
      </Place>
    </Stage3>
  );
};

export const ActV: React.FC<P> = ({ f }) => {
  if (f < 1824 || f >= 2372) return null;
  const iris = ramp(f, 1824, 1848, EASE.inOut);
  const dark = ramp(f, 2228, 2320, EASE.inOut);
  const g = ramp(f, 2226, 2250, EASE.out);
  const words = vis(f, 1836, 1850, 2226, 2242);
  return (
    <Iris p={iris} rim="190,210,255">
      <Aura f={f} tone="light" />
      {dark > 0 && (
        <AbsoluteFill style={{ opacity: dark }}>
          <Ink f={f} glow={1.2} />
        </AbsoluteFill>
      )}
      <Intervals f={f} />
      <VPane f={f} take="revision-recall" enter={1896} exit={2004} time={[[1896, 34], [1950, 100], [2022, 172]]} view={around(978, 640, 1260, 709)} />
      <VPane f={f} take="mistakes-open" enter={2004} exit={2086} time={[[2004, 24], [2066, 86], [2104, 124]]} view={around(978, 520, 1260, 709)} />
      <VPane
        f={f}
        take="ca-open"
        enter={2086}
        exit={2172}
        time={[[2086, 36], [2135, 85], [2190, 140]]}
        view={[
          [2086, around(978, 560, 1260, 709)],
          [2132, around(978, 560, 1260, 709)],
          [2152, around(800, 500, 900, 506)],
        ]}
      />
      {f >= 2172 && f < 2250 && (
        <AbsoluteFill style={{ opacity: 1 - ramp(f, 2228, 2248, EASE.soft), transform: `scale(${lerp(1, 0.9, ramp(f, 2226, 2248, EASE.inOut))})` }}>
          <VPane f={f} take="books-build" enter={2172} exit={1e9} time={[[2172, 44]]} view={around(978, 560, 1260, 709)} />
        </AbsoluteFill>
      )}
      {/* The Knowledge Graph: the app's own force layout settling, then Polity & Governance and its links. */}
      {g > 0 && (
        <Stage3 perspective={2000}>
          <Place x={0} y={lerp(30, -20, ramp(f, 2226, 2360))} z={track([[2226, -520], [2290, 0], [2372, 140]], f)} rx={track([[2226, 24], [2300, 8], [2372, 4]], f)} ry={track([[2226, 12], [2300, -2], [2372, -6]], f)} o={g}>
            <Slab width={1440} height={810} radius={26} sweep={ramp(f, 2280, 2340, EASE.inOut)} rim={0.5}>
              <Shot take="graph-settle" f={f} time={[[2226, 8], [2292, 128], [2372, 210]]} view={{ x: 400, y: 90, w: 1160, h: 652 }} width={1440} height={810} />
            </Slab>
          </Place>
        </Stage3>
      )}
      {words > 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 952, display: "flex", justifyContent: "center", opacity: words }}>
          {[
            ["Learn.", 1838],
            ["Retain.", 1934],
            ["Connect.", 2112],
          ].map(([w, at]) => (
            <div key={w as string} style={{ width: 330, display: "flex", justifyContent: "center" }}>
              <Line text={w as string} f={f} at={at as number} size={46} tracking={0.2} color={PAPER_INK} align="center" />
            </div>
          ))}
        </div>
      )}
      <div style={{ position: "absolute", left: 0, right: 0, top: 944 }}>
        <Line text="Knowledge that stays." f={f} at={2266} out={2352} size={62} weight={700} align="center" gradient={VIOLET_GRADIENT} />
      </div>
      <Chapter f={f} at={1832} out={2230} n="V" title="Make knowledge last" />
      <Chapter f={f} at={2244} out={2356} n="V" title="Make knowledge last" dark />
    </Iris>
  );
};

/* ── Act VI · Turn effort into intelligence (first version's 78.2–97.8 s; here 108.3–127.9 s) ── */

/** A dark pane that dissolves in with a slight push. */
const DPane: React.FC<{ f: number; take: string; a: number; b: number; time: Key<number>[]; view: Key<Box>[] | Box; rx?: Key<number>[]; ry?: Key<number>[]; first?: boolean }> = ({ f, take, a, b, time, view, rx, ry, first }) => {
  // The first pane of the act is already there when the iris opens on it.
  const o = first ? Math.min(1, 1 - ramp(f, b - 14, b, EASE.soft)) * (f >= a ? 1 : 0) : vis(f, a, a + 14, b - 14, b);
  if (o <= 0) return null;
  return (
    <Stage3 perspective={2200}>
      <Place x={0} y={-20} z={lerp(-160, 60, ramp(f, a, b, EASE.inOut))} rx={rx ? track(rx, f) : 3} ry={ry ? track(ry, f) : 0} o={o}>
        <Slab width={1560} height={878} radius={24} dark sweep={ramp(f, a + 6, a + 54, EASE.inOut)}>
          <Shot take={take} f={f} time={time} view={view} width={1560} height={878} />
        </Slab>
      </Place>
    </Stage3>
  );
};

export const ActVI: React.FC<P> = ({ f }) => {
  if (f < 2346 || f >= 2962) return null;
  const iris = ramp(f, 2346, 2370, EASE.inOut);
  const dim = ramp(f, 2880, 2902, EASE.soft);
  return (
    <Iris p={iris} rim="235,235,255">
      <Obsidian f={f} />
      <DPane first f={f} take="mocks-dark-build" a={2346} b={2470} time={[[2346, 0], [2466, 120]]} view={around(978, 560, 1260, 709)} rx={[[2346, 22], [2410, 4], [2470, 2]]} ry={[[2346, -4], [2470, 4]]} />
      <DPane f={f} take="mocks-dark-lower" a={2456} b={2566} time={[[2456, 0], [2566, 110]]} view={[[2456, around(978, 330, 1260, 709)], [2566, around(978, 560, 1260, 709)]]} ry={[[2456, 3], [2566, -3]]} />
      <DPane f={f} take="heatmap-dark-build" a={2552} b={2668} time={[[2552, 30], [2600, 78], [2668, 129]]} view={[[2552, around(840, 540, 900, 506)], [2668, around(1210, 540, 900, 506)]]} rx={[[2552, 24], [2668, 10]]} ry={[[2552, 8], [2668, -8]]} />
      <DPane
        f={f}
        take="review-dark"
        a={2652}
        b={2766}
        time={[[2652, 92], [2681, 121], [2775, 215]]}
        view={[
          [2652, around(978, 450, 1260, 709)],
          [2684, around(978, 450, 1260, 709)],
          [2702, around(800, 360, 880, 495)],
        ]}
      />
      <DPane
        f={f}
        take="coach-dark"
        a={2750}
        b={2962}
        time={[[2750, 82], [2822, 170], [2892, 240], [2932, 280], [2962, 310]]}
        view={[
          [2750, around(978, 500, 1260, 709)],
          [2818, around(800, 480, 1000, 563)],
          [2892, around(978, 640, 1260, 709)],
        ]}
      />
      <Scrim side="bottomLeft" dark o={vis(f, 2366, 2380, 2446, 2462)} />
      <div style={{ position: "absolute", left: 110, top: 880 }}>
        <Line text="Beyond the score." f={f} at={2372} out={2448} size={72} weight={700} gradient={VIOLET_GRADIENT} />
      </div>
      <AbsoluteFill style={{ background: "#000", opacity: dim * 0.62 }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <Line text="Clarity changes" f={f} at={2888} out={2944} size={86} align="center" />
        <div style={{ height: 6 }} />
        <Line text="everything." f={f} at={2894} out={2944} size={86} weight={700} align="center" gradient={VIOLET_GRADIENT} />
      </AbsoluteFill>
      <Chapter f={f} at={2354} out={2878} n="VI" title="Turn effort into intelligence" dark />
    </Iris>
  );
};

/* ── Act VII · Designed around you (127.9–155 s) ──────────────── */

/** Theme switches in theme-cycle, at film frames. */
const THEME_NAMES: [number, string][] = [
  [4201, "Lavender"],
  [4208, "Light"],
  [4234, "Dark"],
  [4261, "Crimson Liquid Glass"],
];
const WALL = { x: [264, 612, 960, 1308, 1656], y: 540, w: 470, h: 294 };
const wallSlot = (i: number): Rect => ({ x: WALL.x[i], y: WALL.y, w: WALL.w, h: WALL.h });

export const ActVII: React.FC<P> = ({ f }) => {
  if (f < 3838 || f >= 4678) return null;
  const iris = ramp(f, 3838, 3864, EASE.inOut);
  const left = 1 - ramp(f, 4190, 4204, EASE.in);
  const themeIn = ramp(f, 4196, 4216, EASE.out);
  const devices = ramp(f, 4336, 4366, EASE.inOut);
  const bgDark = vis(f, 4232, 4240, 4258, 4266);
  const bgCrimson = ramp(f, 4258, 4268, EASE.soft);
  const theme = THEME_NAMES.filter(([t]) => f >= t).pop();
  // The pane for habits, health, sleep and the diary: on the right, beside the words.
  const pane = (take: string, a: number, b: number, time: Key<number>[], view: Key<Box>[] | Box, warm = false) => {
    const o = vis(f, a, a + 12, b - 12, b);
    if (o <= 0) return null;
    return (
      <Stage3 perspective={2400}>
        <Place x={300} y={-10} z={lerp(-120, 40, ramp(f, a, b, EASE.inOut))} ry={-10} rx={2} o={o}>
          {warm && <div style={{ position: "absolute", inset: -120, background: "radial-gradient(closest-side, rgba(255,170,140,0.35), transparent)", filter: "blur(10px)" }} />}
          <Slab width={1240} height={698} radius={24} sweep={ramp(f, a + 6, a + 46, EASE.inOut)}>
            <Shot take={take} f={f} time={time} view={view} width={1240} height={698} />
          </Slab>
        </Place>
      </Stage3>
    );
  };
  return (
    <Iris p={iris} rim="255,214,200">
      <Aura f={f} tone="lavender" />
      {bgDark > 0 && (
        <AbsoluteFill style={{ opacity: bgDark }}>
          <Obsidian f={f} violet={0.3} />
        </AbsoluteFill>
      )}
      {bgCrimson > 0 && f < 4414 && (
        <AbsoluteFill style={{ opacity: bgCrimson * (1 - ramp(f, 4394, 4414)) }}>
          <Aura f={f} tone="crimson" />
        </AbsoluteFill>
      )}
      {left > 0 && (
        <AbsoluteFill style={{ opacity: left }}>
          {/* My Habits: two check-ins on Today's Rhythm, then a habit's month on the Rhythm Calendar. */}
          {pane("habit-check", 3838, 3930, [[3838, 34], [3930, 214]], around(978, 470, 1260, 709))}
          {pane("habit-journey", 3916, 3990, [[3916, 46], [3990, 140]], around(978, 560, 1260, 709))}
          {/* My Health and Sleep. */}
          {pane("health-build", 3976, 4046, [[3976, 20], [4046, 100]], around(978, 480, 1260, 709))}
          {pane("sleep-build", 4032, 4076, [[4032, 40]], around(978, 560, 1260, 709))}
          {/* The dock's Personal note opens the diary; a new entry, finished and marked. */}
          {pane("diary-note", 4062, 4136, [[4062, 30], [4136, 150]], [[4062, around(800, 600, 1400, 788)], [4090, around(978, 430, 1260, 709)]])}
          {pane("diary-write", 4122, 4204, [[4122, 120], [4142, 188], [4152, 300], [4162, 338], [4204, 424]], [[4122, around(978, 400, 1100, 619)], [4160, around(978, 520, 1260, 709)]], true)}
          <div style={{ position: "absolute", left: 110, top: 400 }}>
            <Line text="Your rhythm." f={f} at={3870} out={1e9} size={54} color={PAPER_INK} />
            <div style={{ height: 12 }} />
            <Line text="Your well-being." f={f} at={3990} out={1e9} size={54} color={PAPER_INK} />
            <div style={{ height: 12 }} />
            <Line text="Your space." f={f} at={4084} out={1e9} size={54} weight={700} gradient={INK_GRADIENT} />
          </div>
        </AbsoluteFill>
      )}
      {/* The real Appearance control, four themes, then Crimson Liquid Glass close. */}
      {themeIn > 0 && f < 4474 && (
        <Stage3 perspective={2400}>
          <Place
            x={lerp(0, -330, devices)}
            y={lerp(10, 70, devices)}
            z={lerp(lerp(-220, 0, themeIn), -620, devices) + 140 * ramp(f, 4280, 4344, EASE.inOut) * (1 - devices)}
            rx={4}
            ry={lerp(0, 14, devices)}
            o={themeIn * (1 - ramp(f, 4398, 4416, EASE.soft))}
          >
            <Slab width={1500} height={937.5} radius={26} sweep={ramp(f, 4290, 4338, EASE.inOut)} reflect={0.14}>
              <Shot take="theme-cycle" f={f} time={[[4201, 12], [4300, 185]]} width={1500} height={937.5} />
              {f >= 4280 && (
                <div style={{ position: "absolute", inset: 0, opacity: ramp(f, 4280, 4296, EASE.soft) }}>
                  <Shot take="dash-crimson-scroll" f={f} time={[[4280, 0], [4450, 170]]} width={1500} height={937.5} />
                </div>
              )}
            </Slab>
          </Place>
          {/* The same app on phones: the responsive web layouts, in three themes. */}
          {devices > 0 &&
            [
              { take: "ph-lav-scroll", x: 260, z: 0, rz: -4, at: 4340 },
              { take: "ph-crimson-scroll", x: 560, z: 160, rz: 0, at: 4348 },
              { take: "ph-dark-scroll", x: 860, z: 0, rz: 4, at: 4356 },
            ].map((p) => {
              const q = ramp(f, p.at, p.at + 26, EASE.out);
              return (
                <Place key={p.take} x={p.x} y={lerp(760, 100, q)} z={p.z} rz={p.rz} ry={-8} o={q * (1 - ramp(f, 4398, 4416, EASE.soft))}>
                  <Phone height={640} dark={p.take.includes("dark")}>
                    <Shot take={p.take} f={f} time={[[p.at, 20]]} width={640 * (390 / 844)} height={640} />
                  </Phone>
                </Place>
              );
            })}
        </Stage3>
      )}
      {theme && f < 4344 && <Tag f={f} at={4201} out={4338} label={theme[1]} x={960} y={44} anchor="center" dark={theme[1] === "Dark"} />}
      <div style={{ position: "absolute", left: 0, right: 0, top: 46 }}>
        <Line text="Beautifully connected." f={f} at={4344} out={4396} size={58} weight={700} align="center" gradient={INK_GRADIENT} />
      </div>
      {/* Everything else, in two rows of the app's own screens. */}
      {f >= 4398 && f < 4540 && (
        <Gather
          f={f}
          hold={8}
          move={12}
          big={{ x: 960, y: 540, w: 1000, h: 625 }}
          items={[
            { take: "palette", at: 4402, view: around(800, 330, 1170, 731), label: "Search every page", slot: wallSlot(0), time: [[4402, 34]] },
            { take: "notifications", at: 4420, view: around(800, 500, 1600, 1000), label: "Notifications", slot: wallSlot(1), time: [[4420, 56]] },
            { take: "account-sync", at: 4440, view: around(640, 360, 1170, 731), label: "Synced", slot: wallSlot(2), time: [[4440, 56]] },
            { take: "settings-data", at: 4460, view: around(850, 330, 900, 562.5), label: "Data & privacy", slot: wallSlot(3) },
            { take: "offline-pill", at: 4480, view: around(800, 330, 1170, 731), label: "Works offline", slot: wallSlot(4), time: [[4480, 40]] },
          ]}
          out={4520}
        />
      )}
      {f >= 4516 && (
        <Gather
          f={f}
          hold={8}
          move={12}
          big={{ x: 960, y: 540, w: 1000, h: 625 }}
          items={[
            { take: "walkthrough-play", at: 4520, view: around(800, 500, 1600, 1000), label: "Interactive guides", slot: wallSlot(0), time: [[4520, 70]] },
            { take: "announcements", at: 4538, view: { x: 395, y: 96, w: 1170, h: 731 }, label: "Announcements", slot: wallSlot(1) },
            { take: "help-feedback", at: 4556, view: around(1100, 480, 1000, 625), label: "Help & feedback", slot: wallSlot(2), time: [[4556, 86]] },
            { take: "goal-complete", at: 4574, view: around(978, 470, 1260, 788), label: "Goals achieved", slot: wallSlot(3), time: [[4574, 150]] },
            { take: "site-consent", at: 4592, view: around(800, 560, 1600, 1000), label: "Cookie choices", slot: wallSlot(4), time: [[4592, 60]] },
          ]}
          out={4640}
        />
      )}
      <Chapter f={f} at={3846} out={4650} n="VII" title="Designed around you" dark={bgDark > 0.5} />
    </Iris>
  );
};

/* ── Act VIII · The final statement (first version's 115.2–132 s; here 155–171.8 s) ── */

const ORBIT = [
  { take: "dash-lav-build", time: 149, view: undefined as Box | undefined, group: "execute" },
  { take: "horizon-journey", time: 180, view: undefined, group: "plan" },
  { take: "after-goals", time: 110, view: undefined, group: "plan" },
  { take: "after-journal", time: 99, view: undefined, group: "execute" },
  { take: "focus-flow", time: [[0, 330], [1e6, 330]] as Key<number>[], view: around(800, 470, 1200, 750) as Box, group: "execute" },
  { take: "revision-recall", time: 160, view: undefined, group: "strengthen" },
  { take: "mocks-dark-build", time: 119, view: undefined, group: "improve" },
  { take: "echo-flow", time: 596, view: around(800, 500, 1200, 750) as Box, group: "execute" },
  { take: "heatmap-dark-build", time: 129, view: undefined, group: "improve" },
  { take: "graph-settle", time: 200, view: { x: 400, y: 90, w: 1160, h: 725 } as Box, group: "strengthen" },
  { take: "ph-lav-wheel", time: 119, view: undefined, group: "all" },
];
const PHRASES: [string, string, number, number][] = [
  ["Plan with purpose.", "plan", 3468, 3512],
  ["Execute with discipline.", "execute", 3516, 3563],
  ["Strengthen what you know.", "strengthen", 3567, 3611],
  ["Improve with clarity.", "improve", 3615, 3660],
];

export type EndTimes = { mark: number; word: number; ambition: number; engineered: number; count: number; cta: number; fade?: number };
export const HERO_END: EndTimes = { mark: 3690, word: 3708, ambition: 3744, engineered: 3777, count: 3816, cta: 3834, fade: 3954 };

/** The end card: the mark, DoOrDie 2.0, the line, the day, and the way in. */
export const EndCard: React.FC<{ f: number; t: EndTimes; vertical?: boolean }> = ({ f, t, vertical }) => {
  if (f < t.mark) return null;
  const cx = vertical ? 540 : 960;
  const rise = ramp(f, t.mark + 6, t.word + 26, EASE.inOut);
  const markY = vertical ? lerp(960, 700, rise) : lerp(540, 318, rise);
  const size = vertical ? lerp(300, 230, rise) : lerp(260, 200, rise);
  const draw = ramp(f, t.mark, t.mark + 36, EASE.inOut);
  const fade = t.fade ? 1 - ramp(f, t.fade, t.fade + 6, EASE.soft) : 1;
  const ripple = (k: number) => {
    const ph = ((f - t.mark) / 60 + k / 3) % 1;
    return { r: size * 0.45 + ph * size * 1.6, o: (1 - ph) * 0.16 * ramp(f, t.mark + 30, t.mark + 60) };
  };
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <svg width={vertical ? 1080 : W} height={vertical ? 1920 : H} style={{ position: "absolute", inset: 0 }}>
        {[0, 1, 2].map((k) => {
          const r = ripple(k);
          return <circle key={k} cx={cx} cy={markY} r={r.r} fill="none" stroke={`rgba(199,184,255,${r.o})`} strokeWidth={1.5} />;
        })}
      </svg>
      <div style={{ position: "absolute", left: cx - size / 2, top: markY - size / 2 }}>
        <Mark size={size} ring={draw} inner={ramp(f, t.mark + 10, t.mark + 40, EASE.inOut)} stem={ramp(f, t.mark + 20, t.mark + 36)} node={ramp(f, t.mark + 2, t.mark + 18, EASE.back)} glow={0.9 + 0.1 * Math.sin(f / 9)} tone="dark" spin={(f - t.mark) * 2.4} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 900 : 486, display: "flex", justifyContent: "center" }}>
        <Wordmark2 size={vertical ? 120 : 112} p={ramp(f, t.word, t.word + 30)} suffix="2.0" suffixColor={LILAC} suffixP={ramp(f, t.word + 16, t.word + 40)} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 1072 : 640, display: "flex", flexDirection: vertical ? "column" : "row", justifyContent: "center", alignItems: "center", gap: vertical ? 6 : 22 }}>
        <Line text="Your ambition." f={f} at={t.ambition} size={vertical ? 50 : 42} weight={600} tracking={0.22} align="center" />
        <Line text="Engineered." f={f} at={t.engineered} size={vertical ? 50 : 42} weight={700} tracking={0.22} align="center" gradient={VIOLET_GRADIENT} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 1240 : 718 }}>
        <Line text="Make every day count." f={f} at={t.count} size={vertical ? 30 : 25} weight={500} tracking={0.42} align="center" color={LILAC} />
      </div>
      {f >= t.cta && (
        <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 1392 : 836, display: "flex", flexDirection: vertical ? "column" : "row", justifyContent: "center", alignItems: "center", gap: vertical ? 28 : 34, opacity: ramp(f, t.cta, t.cta + 16), transform: `translateY(${(1 - ramp(f, t.cta, t.cta + 22)) * 14}px)` }}>
          <div style={{ fontFamily: POPPINS, fontWeight: 500, fontSize: vertical ? 38 : 32, letterSpacing: "0.03em", color: WHITE }}>itsdoordie.site</div>
          <div
            style={{
              padding: vertical ? "20px 44px" : "16px 34px",
              borderRadius: 999,
              background: `linear-gradient(110deg, ${VIOLET}, #9d8cff)`,
              boxShadow: "0 0 0 1px rgba(255,255,255,0.35), 0 16px 40px rgba(108,92,231,0.45)",
              fontFamily: POPPINS,
              fontWeight: 600,
              fontSize: vertical ? 28 : 22,
              letterSpacing: "0.22em",
              color: "#fff",
            }}
          >
            START FOR FREE
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const ActVIII: React.FC<P> = ({ f }) => {
  if (f < 3456) return null;
  const iris = ramp(f, 3456, 3480, EASE.inOut);
  const conv = ramp(f, 3660, 3702, EASE.in);
  const phrase = PHRASES.find(([, , a, b]) => f >= a - 2 && f < b + 6);
  const spin = (f - 3456) * 0.0026;
  return (
    <Iris p={iris} rim="199,184,255">
      <Ink f={f} glow={1.1} />
      {conv < 1 && (
        <AbsoluteFill>
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            {ORBIT.map((_, i) => {
              const th = (i / ORBIT.length) * Math.PI * 2 - Math.PI / 2 + spin;
              const r = 1 - conv;
              const x = 960 + Math.cos(th) * 720 * r;
              const y = 540 + Math.sin(th) * 290 * r;
              const p = ramp(f, 3470 + i * 4, 3496 + i * 4, EASE.inOut);
              return <line key={i} x1={960} y1={540} x2={lerp(960, x, p)} y2={lerp(540, y, p)} stroke="rgba(199,184,255,0.28)" strokeWidth={1.5} />;
            })}
            <circle cx={960} cy={540} r={lerp(7, 18, conv)} fill="#fff" />
            <circle cx={960} cy={540} r={lerp(30, 90, conv)} fill={`rgba(124,108,240,${0.22 + 0.3 * conv})`} />
          </svg>
          {ORBIT.map((it, i) => ({ it, i, th: (i / ORBIT.length) * Math.PI * 2 - Math.PI / 2 + spin }))
            .sort((a, b) => Math.sin(a.th) - Math.sin(b.th))
            .map(({ it, i, th }) => {
              const depth = (Math.sin(th) + 1) / 2;
              const r = 1 - conv;
              const x = 960 + Math.cos(th) * 720 * r;
              const y = 540 + Math.sin(th) * 290 * r;
              const appear = ramp(f, 3462 + i * 5, 3490 + i * 5, EASE.out);
              const phone = it.take.startsWith("ph-");
              const w = (phone ? 140 : 372) * lerp(0.78, 1.12, depth) * lerp(1, 0.25, conv);
              const h = (phone ? 303 : 232.5) * lerp(0.78, 1.12, depth) * lerp(1, 0.25, conv);
              const on = !phrase || it.group === "all" || it.group === phrase[1];
              const lift = phrase && on && it.group !== "all" ? 1 : 0;
              const o = appear * lerp(0.55, 1, depth) * (phrase && !on ? 0.42 : 1) * (1 - ramp(f, 3684, 3702));
              const dark = it.take.includes("dark");
              return (
                <div key={i} style={{ position: "absolute", left: x - w / 2, top: y - h / 2 - lift * 12, opacity: o, transform: `scale(${lerp(0.9, 1, appear)})` }}>
                  {lift > 0 && <div style={{ position: "absolute", inset: -14, borderRadius: 30, boxShadow: "0 0 0 2px rgba(199,184,255,0.7), 0 0 60px rgba(124,108,240,0.55)" }} />}
                  <Slab width={w} height={h} radius={phone ? 22 : 16} dark={dark} shadow={0.9}>
                    <Shot take={it.take} f={f} time={it.time} view={it.view} width={w} height={h} />
                  </Slab>
                </div>
              );
            })}
        </AbsoluteFill>
      )}
      {phrase && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
          <div style={{ padding: "18px 40px", borderRadius: 24, background: "radial-gradient(closest-side, rgba(7,6,13,0.85), rgba(7,6,13,0))" }}>
            <Line text={phrase[0]} f={f} at={phrase[2]} out={phrase[3] - 8} size={58} weight={700} align="center" gradient={phrase[1] === "improve" ? VIOLET_GRADIENT : undefined} />
          </div>
        </AbsoluteFill>
      )}
      <EndCard f={f} t={HERO_END} />
    </Iris>
  );
};

/** Frames by which the first version's Acts V and VI, and VIII, play later in this one. */
export const SHIFT_V = 904;
export const SHIFT_VIII = 1194;
/** The hero's end card, in the film's own frames (Act VIII's are the first version's). */
export const HERO_END_FILM: EndTimes = Object.fromEntries(Object.entries(HERO_END).map(([k, v]) => [k, (v as number) + SHIFT_VIII])) as EndTimes;

/** Every act, layered in order: the film at frame `f`. */
export const HeroFrame: React.FC<P> = ({ f }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <ActI f={f} />
    <ActII f={f} />
    <ActIII f={f} />
    <ActIV f={f} />
    <ActV f={f - SHIFT_V} />
    <ActVI f={f - SHIFT_V} />
    <ActVII f={f} />
    <ActVIII f={f - SHIFT_VIII} />
  </AbsoluteFill>
);

export { clamp, INK, PEACH, BRAND };
