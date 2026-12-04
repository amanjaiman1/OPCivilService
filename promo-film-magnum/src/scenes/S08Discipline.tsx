import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, drift, invLerp, lerp, rng } from "../lib/anim";
import { C, FONT } from "../lib/palette";
import { Panel } from "../components/panel";
import { Glow, Vignette } from "../components/light";
import { Super, Eyebrow, Tag, words } from "../components/type";
import { mark, take } from "../components/media";

/**
 * 01:00 DISCIPLINE AND FOCUS (Graphical Masterpieces 05 and 06).
 * Less noise: the notifications, tabs and pings of a study day drift and
 * dissolve, and the real Focus Mode is left alone in the frame (Quick focus,
 * 25-minute rounds; started from the command wheel). Time becomes geometry:
 * the four rounds and their breaks as arcs. Then the habits: ninety days as
 * a field of light, the account's real consistency, and the real My Habits.
 */

const NOISE = ["3 new messages", "Group: 'did anyone finish GS2?'", "Video: 10 toppers' routines", "Sale ends tonight", "47 unread", "Reel: 'study with me'", "Notification", "Breaking news", "Someone mentioned you", "Your streak in another app", "Trending now", "New episode"];

export const S08: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const r = rng(77);
  const focusStart = CUE.focusStart - mark("D-focus-run", "start") / FPS;
  const quiet = EASE.inOut(invLerp(60.4, 61.6, t));
  const toHabits = EASE.inOut(invLerp(CUE.habits - 0.3, CUE.habits + 0.4, t));
  const exit = EASE.inOut(invLerp(65.6, 66.2, t));
  const rounds = EASE.inOut(invLerp(61.4, 62.6, t));
  const cards = NOISE.map((n, i) => ({ n, x: 120 + r() * 1680, y: 90 + r() * 900, rz: (r() - 0.5) * 16, ph: r() * 10, depth: r() }));

  // 90 days of habit days: the account's checks (demo-data.ts odds; study hours from the journal).
  const days = Array.from({ length: 7 * 13 }, (_, i) => {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    const f = v - Math.floor(v);
    return f < 0.18 ? 0 : f < 0.42 ? 1 : f < 0.72 ? 2 : 3;
  });

  return (
    <AbsoluteFill style={{ background: C.obsidian }}>
      <AbsoluteFill style={{ background: "radial-gradient(60% 55% at 50% 48%, #141218 0%, #040406 75%)" }} />
      {toHabits < 1 && (
        <AbsoluteFill style={{ opacity: 1 - toHabits }}>
          {/* The noise, then its dissolve. */}
          {cards.map((c, i) => {
            const go = EASE.inOut(clamp((t - (60.85 + c.depth * 0.7)) / 0.8));
            const op = clamp(EASE.out(invLerp(59.9, 60.4, t)) - go);
            if (op <= 0.01) return null;
            return (
              <div key={i} style={{ position: "absolute", left: c.x + drift(t, c.ph, 0.4) * 30, top: c.y - go * 60 + drift(t, c.ph + 2, 0.3) * 20, transform: `rotate(${c.rz}deg) scale(${1 - go * 0.15})`, padding: "16px 24px", borderRadius: 18, background: "rgba(58,58,66,0.95)", border: "1px solid #4A4A54", boxShadow: "0 18px 40px rgba(0,0,0,0.5)", fontFamily: FONT.sans, fontSize: 24, color: "#E4E4EA", opacity: op * (0.65 + 0.35 * (1 - c.depth)), filter: go > 0.05 ? `blur(${(go * 10).toFixed(1)}px)` : undefined }}>
                {c.n}
              </div>
            );
          })}
          {/* Time as geometry: four 25-minute rounds and their breaks. */}
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: rounds }}>
            {[0, 1, 2, 3].map((k) => {
              const R = 470 + k * 26;
              const a0 = -Math.PI / 2, span = (25 / 30) * Math.PI * 2 * rounds;
              const p1 = [960 + R * Math.cos(a0), 540 + R * Math.sin(a0)], p2 = [960 + R * Math.cos(a0 + span), 540 + R * Math.sin(a0 + span)];
              return <path key={k} d={`M${p1[0]},${p1[1]} A${R},${R} 0 ${span > Math.PI ? 1 : 0} 1 ${p2[0]},${p2[1]}`} fill="none" stroke={k === 0 ? "#D62740" : "#2E2E35"} strokeWidth={k === 0 ? 5 : 3} strokeLinecap="round" />;
            })}
          </svg>
          {/* The real Focus Mode, alone in the frame. */}
          <Panel name="D-focus-run" frame={clamp((t - focusStart) * FPS, 0, take("D-focus-run").frames - 1)} x={lerp(330, 360, quiet)} y={lerp(150, 120, quiet)} width={lerp(1260, 1200, quiet)} dark opacity={EASE.out(invLerp(60.0, 60.9, t))} scale={lerp(0.94, 1, quiet)} />
          <Tag t={t} at={61.6} out={CUE.habits} dark style={{ left: 760, top: 1000 }}>
            Focus Mode · rolling out · in the interactive demo
          </Tag>
        </AbsoluteFill>
      )}
      {/* Discipline, made visible: ninety days as light. */}
      {toHabits > 0 && (
        <AbsoluteFill style={{ opacity: toHabits * (1 - exit), perspective: 1400 }}>
          <div style={{ position: "absolute", left: 160, top: 330, transform: `rotateX(${lerp(50, 38, toHabits)}deg) rotateZ(-6deg)`, transformStyle: "preserve-3d" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(13, 44px)", gridTemplateRows: "repeat(7, 44px)", gridAutoFlow: "column", gap: 10 }}>
              {days.map((v, i) => {
                const p = EASE.out(clamp(invLerp(CUE.habits + 0.1 + i * 0.008, CUE.habits + 0.6 + i * 0.008, t)));
                const col = ["#1C1C22", "#5A1F2B", "#A32238", "#E33650"][v];
                return <div key={i} style={{ borderRadius: 10, background: col, opacity: p, transform: `translateZ(${v * 8 * p}px)`, boxShadow: v === 3 ? "0 0 18px rgba(227,54,80,0.55)" : undefined }} />;
              })}
            </div>
          </div>
          <Panel name="C-habits-build" frame={Math.min(take("C-habits-build").frames - 1, (t - CUE.habits - 0.2) * FPS)} x={lerp(1960, 1000, EASE.cine(invLerp(CUE.habits + 0.2, CUE.habits + 1.0, t)))} y={170} width={820} crop={{ x: 230, y: 280, w: 1370, h: 620 }} rotY={-7} />
          <Eyebrow t={t} at={CUE.habits + 0.6} out={66} text="Habits that fill in from what you log, and ones you tick" color="rgba(242,242,245,0.66)" size={17} style={{ left: 160, top: 250 }} />
        </AbsoluteFill>
      )}
      <Glow x={960} y={540} r={600} color="rgba(214,39,64,0.12)" />
      <Vignette strength={0.5} />
      <Super t={t} at={60.4} out={CUE.habits - 0.1} lines={[words("Less noise. More *focus*.")]} size={58} weight={300} color="#F4F4F6" style={{ left: 0, right: 0, top: 50 }} shadow="0 4px 30px rgba(0,0,0,0.9)" />
      <Super t={t} at={CUE.habits + 0.15} out={66.0} lines={[words("Discipline, made *visible*.")]} size={58} weight={300} color="#F4F4F6" style={{ left: 0, right: 0, top: 880 }} shadow="0 4px 30px rgba(0,0,0,0.9)" />
    </AbsoluteFill>
  );
};
