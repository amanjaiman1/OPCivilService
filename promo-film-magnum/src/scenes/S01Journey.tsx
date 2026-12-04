import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, invLerp, lerp, ramp } from "../lib/anim";
import { Plate } from "../components/plate";
import { Dust, Glow, Vignette } from "../components/light";
import { Super, words } from "../components/type";

/**
 * 00:00 THE UNSEEN JOURNEY. Darkness, a clock, then the lamp: the unfinished
 * plan for today, the early morning, the late night, the pages, the desk.
 * Environment A (Blender, scripts/blender/desk.py), dust drifting in the beam.
 */

/** The clock plates are face-on with the pivot at the centre (85 mm at 0.62 m in desk.py). */
const HAND = { len: 327, tail: 53, w: 7 };

/** A quartz second hand: it snaps to each second with a small overshoot. Ticks at k + 0.25 s. */
export function secondAngle(t: number, startSec: number) {
  const u = t - 0.25;
  const base = Math.floor(u);
  const f = u - base;
  const snap = f < 0.05 ? EASE.out(f / 0.05) * 1.1 : f < 0.12 ? 1.1 - 0.1 * EASE.inOut((f - 0.05) / 0.07) : 1;
  return (startSec + base + snap) * 6;
}

const SecondHand: React.FC<{ angle: number; color: string }> = ({ angle, color }) => (
  <div
    style={{
      position: "absolute",
      left: 960 - HAND.w / 2,
      top: 540 - HAND.len,
      width: HAND.w,
      height: HAND.len + HAND.tail,
      borderRadius: HAND.w,
      background: color,
      transformOrigin: `50% ${HAND.len}px`,
      transform: `rotate(${angle}deg)`,
      boxShadow: "5px 9px 9px rgba(0,0,0,0.28)",
    }}
  />
);

/** The wide shot's camera, shared with S02 so the cut between them is invisible. */
export const wideCam = (t: number) => ({ scale: lerp(1.16, 1.0, EASE.cine(invLerp(CUE.wideCut - 0.1, 13.2, t))), y: lerp(-30, 0, EASE.cine(invLerp(CUE.wideCut, 13.2, t))) });

const beam = (x: number, y: number) => {
  // The lamp's cone, from the upper left across the page.
  const d = Math.abs((x - 260) * 0.88 - (y + 120) * 0.47);
  return Math.exp(-((d / 430) ** 2)) * (1 - y / 1500);
};

export const S01: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;

  // The lamp comes on: a flicker, then a warm settle.
  const lamp = t < CUE.lampOn ? 0 : t < CUE.lampOn + 0.06 ? 0.55 : t < CUE.lampOn + 0.13 ? 0.18 : 0.18 + 0.82 * EASE.soft(invLerp(CUE.lampOn + 0.13, CUE.lampOn + 1.1, t));

  let shot: React.ReactNode = null;
  if (t < CUE.dawnCut) {
    const p = invLerp(0.4, CUE.dawnCut, t);
    shot = (
      <>
        <Plate name="desk/notebook" scale={lerp(1.0, 1.07, EASE.cine(p))} x={lerp(26, -14, EASE.cine(p))} exposure={0.04 + lamp * 0.98} soft={1 - EASE.inOut(invLerp(0.9, 2.1, t))} />
        <Glow x={360} y={120} r={760} color={`rgba(255,168,92,${0.32 * lamp})`} />
        <Dust t={t} seed={3} count={80} beam={beam} opacity={lamp} />
        <AbsoluteFill style={{ background: `rgba(0,0,0,${0.6 * ramp(t, CUE.dawnCut - 0.25, CUE.dawnCut)})` }} />
      </>
    );
  } else if (t < CUE.nightCut) {
    // The early mornings: the same clock in the first blue light.
    const p = invLerp(CUE.dawnCut, CUE.nightCut, t);
    const s = lerp(1.0, 1.03, EASE.cine(p));
    shot = (
      <>
        <Plate name="desk/clock_dawn" scale={s} exposure={lerp(0.2, 1, EASE.out(invLerp(CUE.dawnCut, CUE.dawnCut + 0.35, t)))}>
          <SecondHand angle={secondAngle(t, 31)} color="rgb(176,44,48)" />
        </Plate>
        <Glow x={1720} y={260} r={820} color="rgba(150,185,255,0.22)" />
      </>
    );
  } else if (t < CUE.textbookCut) {
    // The late nights: a match cut, the hands jump, the light turns warm.
    const p = invLerp(CUE.nightCut, CUE.textbookCut, t);
    const pop = 1 + 0.22 * (1 - EASE.out(invLerp(CUE.nightCut, CUE.nightCut + 0.3, t)));
    shot = (
      <>
        <Plate name="desk/clock_night" scale={lerp(1.03, 1.06, EASE.cine(p))} exposure={pop}>
          <SecondHand angle={secondAngle(t, 18)} color="rgb(196,48,32)" />
        </Plate>
        <Glow x={300} y={300} r={700} color="rgba(255,160,80,0.25)" />
      </>
    );
  } else if (t < CUE.wideCut) {
    // The pages that never seem to end: across the highlighted Articles 20 and 21.
    const p = invLerp(CUE.textbookCut - 0.3, CUE.wideCut, t);
    const fadeIn = EASE.inOut(invLerp(CUE.textbookCut, CUE.textbookCut + 0.35, t));
    shot = (
      <>
        <Plate name="desk/clock_night" scale={1.06} opacity={1 - fadeIn} />
        <Plate name="desk/textbook" scale={lerp(1.05, 1.12, EASE.cine(p))} x={lerp(70, -70, EASE.cine(p))} y={lerp(10, -16, p)} soft={0.7 * (1 - EASE.inOut(invLerp(CUE.textbookCut + 0.1, CUE.textbookCut + 1.0, t)))} opacity={fadeIn} />
        <Dust t={t} seed={11} count={40} beam={beam} opacity={0.6 * fadeIn} />
      </>
    );
  } else {
    // The whole desk, late: am I moving forward?
    const fadeIn = EASE.inOut(invLerp(CUE.wideCut - 0.05, CUE.wideCut + 0.45, t));
    const cam = wideCam(t);
    shot = (
      <>
        <Plate name="desk/textbook" scale={1.12} x={-70} y={-16} opacity={1 - fadeIn} />
        <Plate name="desk/wide" scale={cam.scale} y={cam.y} opacity={fadeIn} exposure={0.97} />
        <Glow x={280} y={210} r={520} color="rgba(255,170,90,0.22)" />
        <Dust t={t} seed={21} count={50} beam={(x, y) => Math.exp(-(((x - 330) / 520) ** 2 + ((y - 380) / 420) ** 2))} opacity={0.7 * fadeIn} size={[1.5, 6]} />
      </>
    );
  }

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {shot}
      <Vignette strength={0.62} />
      <Super
        t={t}
        at={0.95}
        out={4.55}
        lines={[words("Every *extraordinary* dream"), words("begins with an *ordinary* day.")]}
        size={64}
        weight={300}
        align="left"
        color="#FFF2E4"
        style={{ left: 150, top: 132 }}
        shadow="0 2px 34px rgba(0,0,0,0.55)"
      />
      {/* The first second is darkness and the clock. */}
      <AbsoluteFill style={{ background: "#000", opacity: clamp(1 - lamp * 3) * (t < CUE.dawnCut ? 1 : 0) }} />
    </AbsoluteFill>
  );
};
