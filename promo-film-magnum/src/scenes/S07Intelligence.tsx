import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, invLerp, lerp } from "../lib/anim";
import { C, FONT } from "../lib/palette";
import { Panel } from "../components/panel";
import { Glow, Vignette } from "../components/light";
import { Super, Eyebrow, words } from "../components/type";
import { mark, take } from "../components/media";
import mock from "../lib/mock.json";

/**
 * 00:53 INTELLIGENCE AND IMPROVEMENT (Graphical Masterpiece 04), in the
 * Obsidian environment (the app's Dark theme). One fictional mock, the
 * account's Prelims GS Mock 10 (src/lib/mock.json, made by demo-data.ts with
 * the app's marking: +2 right, −0.66 wrong), taken apart: attempted, right,
 * wrong, unattempted, the marks negative marking cost, the score, each
 * section's accuracy and the weak areas. Then the Mistake Tracker (a
 * question, its answer revealed) and the Study Coach, whose suggestions come
 * from fixed rules over the student's own records.
 */

const TAU = Math.PI * 2;
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
  return `M${p0[0]},${p0[1]} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p1[0]},${p1[1]}`;
};

export const S07: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const inn = EASE.cine(invLerp(52.6, 53.4, t));
  const split = EASE.inOut(invLerp(CUE.deconstruct, CUE.deconstruct + 1.1, t));
  const toMistake = EASE.inOut(invLerp(CUE.reveal - 1.6, CUE.reveal - 1.0, t));
  const toCoach = EASE.inOut(invLerp(CUE.coach, CUE.coach + 0.55, t));
  const exit = EASE.inOut(invLerp(59.75, 60.3, t));
  const total = 100;
  const right = mock.correct, wrong = mock.wrong, skip = mock.unattempted;
  const count = (v: number, a: number) => Math.round(v * EASE.out(clamp(invLerp(a, a + 1.0, t))));
  const accuracy = Math.round((right / mock.attempted) * 100);
  const cx = 700, cy = 520, R = 250;
  const seg = (from: number, n: number) => [-Math.PI / 2 + (from / total) * TAU, -Math.PI / 2 + ((from + n) / total) * TAU] as const;
  const draw = EASE.inOut(invLerp(53.0, 54.2, t));
  const sections = mock.sections as { name: string; questions: number; attempted: number; correct: number; wrong: number; score: number }[];
  const accs = sections.map((s) => ({ ...s, acc: s.attempted ? s.correct / s.attempted : 0 }));
  const weakest = [...accs].sort((a, b) => a.acc - b.acc).slice(0, 2).map((s) => s.name);
  const mistakeStart = CUE.reveal - mark("D-mistakes-reveal", "reveal") / FPS;

  return (
    <AbsoluteFill style={{ background: C.obsidian }}>
      <AbsoluteFill style={{ background: "radial-gradient(70% 60% at 40% 45%, #17141A 0%, #050507 70%)" }} />
      <Glow x={cx} y={cy} r={620} color="rgba(214,39,64,0.18)" opacity={inn} />
      {toMistake < 1 && (
        <AbsoluteFill style={{ opacity: inn * (1 - toMistake) }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            {/* The paper: 100 questions as a ring. */}
            <circle cx={cx} cy={cy} r={R} fill="none" stroke="#1E1E24" strokeWidth={34} />
            {[
              { from: 0, n: right, color: "#F2F2F5", w: 34 },
              { from: right, n: wrong, color: "#D62740", w: 34 },
              { from: right + wrong, n: skip, color: "#3A3A42", w: 34 },
            ].map((s, i) => {
              const [a0, a1] = seg(s.from, s.n * draw);
              const off = split * (i === 1 ? 28 : i === 2 ? 14 : 0);
              const mid = (a0 + a1) / 2;
              return s.n * draw > 0.01 ? <path key={i} d={arc(cx + Math.cos(mid) * off, cy + Math.sin(mid) * off, R, a0 + 0.012, a1 - 0.012)} fill="none" stroke={s.color} strokeWidth={s.w} strokeLinecap="butt" /> : null;
            })}
            {/* Section accuracy as an inner radial: seven spokes of the paper. */}
            {accs.map((s, i) => {
              const a = -Math.PI / 2 + (i / accs.length) * TAU + 0.2;
              const len = 40 + s.acc * 150 * split;
              const weak = weakest.includes(s.name);
              return (
                <g key={s.name} opacity={split}>
                  <line x1={cx + Math.cos(a) * 36} y1={cy + Math.sin(a) * 36} x2={cx + Math.cos(a) * len} y2={cy + Math.sin(a) * len} stroke={weak ? "#FF667D" : "#9696A0"} strokeWidth={weak ? 10 : 7} strokeLinecap="round" />
                  <circle cx={cx + Math.cos(a) * len} cy={cy + Math.sin(a) * len} r={weak ? 7 : 5} fill={weak ? "#FF667D" : "#F2F2F5"} />
                </g>
              );
            })}
          </svg>
          {accs.map((s, i) => {
            const a = -Math.PI / 2 + (i / accs.length) * TAU + 0.2;
            const len = 40 + s.acc * 150 + 30;
            const weak = weakest.includes(s.name);
            return (
              <div key={s.name} style={{ position: "absolute", left: cx + Math.cos(a) * len - 80, top: cy + Math.sin(a) * len - 12, width: 160, textAlign: "center", fontFamily: FONT.sans, fontSize: 14, fontWeight: weak ? 600 : 400, color: weak ? "#FF8A9C" : "#9696A0", opacity: split * EASE.out(clamp(invLerp(CUE.deconstruct + 0.6, CUE.deconstruct + 1.2, t))) }}>
                {s.name} {Math.round(s.acc * 100)}%
              </div>
            );
          })}
          {/* The score in the centre. */}
          <div style={{ position: "absolute", left: cx - 200, top: cy - 70, width: 400, textAlign: "center", fontFamily: FONT.sans, color: C.data }}>
            <div style={{ fontSize: 16, letterSpacing: "0.28em", color: C.dataSoft }}>{mock.name.toUpperCase()}</div>
            <div style={{ fontSize: 88, fontWeight: 300, lineHeight: 1.05, letterSpacing: "-0.02em" }}>
              {(mock.score * EASE.out(clamp(invLerp(53.1, 54.3, t)))).toFixed(1)}
              <span style={{ fontSize: 34, color: C.dataSoft }}> / 200</span>
            </div>
          </div>
          {/* The breakdown, as the app counts it. */}
          <div style={{ position: "absolute", left: 1160, top: 250, width: 620, fontFamily: FONT.sans, color: C.data }}>
            {[
              ["Attempted", `${count(mock.attempted, 53.4)} of 100`, "#F2F2F5"],
              ["Right", `${count(right, 53.55)}  ·  +${(count(right, 53.55) * 2).toFixed(0)} marks`, "#F2F2F5"],
              ["Wrong", `${count(wrong, 53.7)}  ·  −${(count(wrong, 53.7) * 0.66).toFixed(1)} marks`, "#FF667D"],
              ["Unattempted", `${count(skip, 53.85)}`, "#9696A0"],
              ["Accuracy", `${count(accuracy, 54.0)}%`, "#F2F2F5"],
              ["Weak areas", weakest.join(" · "), "#FF8A9C"],
            ].map(([k, v, col], i) => {
              const p = EASE.out(clamp(invLerp(53.35 + i * 0.15, 53.95 + i * 0.15, t)));
              return (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "16px 0", borderBottom: "1px solid #28282C", opacity: p, transform: `translateX(${(1 - p) * 30}px)` }}>
                  <span style={{ fontSize: 17, letterSpacing: "0.2em", textTransform: "uppercase", color: C.dataSoft }}>{k}</span>
                  <span style={{ fontSize: 30, fontWeight: 400, color: col as string }}>{v}</span>
                </div>
              );
            })}
            <div style={{ marginTop: 18, fontSize: 16, color: "#6E6E78", opacity: EASE.out(clamp(invLerp(54.6, 55.2, t))) }}>UPSC Prelims GS marking: +2 for a right answer, −0.66 for a wrong one.</div>
          </div>
          {/* The real Mock Analytics behind it, in Dark. */}
          <Panel name="D-mocks-build" frame={Math.min(take("D-mocks-build").frames - 1, (t - 54.4) * FPS)} x={lerp(1960, 1150, EASE.cine(invLerp(54.4, 55.2, t)))} y={720} width={700} crop={{ x: 230, y: 330, w: 1370, h: 570 }} dark opacity={EASE.out(invLerp(54.4, 55.0, t))} />
        </AbsoluteFill>
      )}
      {/* The Mistake Tracker: the question, then its answer, revealed. */}
      {toMistake > 0 && toCoach < 1 && (
        <Panel name="D-mistakes-reveal" frame={clamp((t - mistakeStart) * FPS, 0, take("D-mistakes-reveal").frames - 1)} x={lerp(400, 330, toMistake)} y={64} width={1260} dark scale={lerp(0.95, 1, toMistake)} opacity={toMistake * (1 - toCoach)} />
      )}
      {/* The Study Coach: today's briefing from fixed rules over the student's records. */}
      {toCoach > 0 && (
        <Panel name="D-coach-build" frame={Math.min(take("D-coach-build").frames - 1, (t - CUE.coach) * FPS)} x={330} y={lerp(130, 90, toCoach)} width={1260} dark opacity={toCoach * (1 - exit)} />
      )}
      <Vignette strength={0.5} />
      <Super t={t} at={56.0} out={CUE.coach + 0.1} lines={[words("Every mistake has something"), words("to *teach* you.")]} size={50} weight={300} color="#F4F4F6" style={{ left: 0, right: 0, top: 862 }} shadow="0 4px 30px rgba(0,0,0,0.9)" />
      <Eyebrow t={t} at={CUE.coach + 0.4} out={60.2} text="Study Coach · suggestions from fixed rules over your own records" color="rgba(242,242,245,0.7)" size={17} style={{ left: 0, right: 0, top: 930, textAlign: "center" }} />
    </AbsoluteFill>
  );
};
