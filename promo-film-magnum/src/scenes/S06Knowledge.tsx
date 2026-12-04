import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, invLerp, lerp } from "../lib/anim";
import { FONT } from "../lib/palette";
import { Porcelain } from "../components/porcelain";
import { Panel } from "../components/panel";
import { Super, Eyebrow, words } from "../components/type";
import { mark, take } from "../components/media";

/**
 * 00:46 KNOWLEDGE AND MEMORY (Graphical Masterpiece 03). The syllabus as a
 * structure of topics, then the Memory Architecture: revision as rings in
 * time at the app's real intervals (src/lib/revision.ts: 1, 3, 7, 14, 30
 * and 60 days). A recalled topic moves out to its next ring; a forgotten
 * one would return to the first. Overdue topics glow at the threshold.
 * Then the real Revision page: Monsoon System, three days overdue, Recalled.
 * Current Affairs closes it: notes tagged and linked to the syllabus.
 */

const INTERVALS = [1, 3, 7, 14, 30, 60];
// The account's queue, by its next interval (demo-data.ts revisions, with Monsoon System overdue).
const TOPICS: { name: string; ring: number; overdue?: boolean; a: number }[] = [
  { name: "Monsoon System", ring: 1, overdue: true, a: -2.3 },
  { name: "Advent of Europeans", ring: 1, overdue: true, a: -1.2 },
  { name: "Indus Valley", ring: 0, overdue: true, a: 2.7 },
  { name: "Fundamental Rights", ring: 3, a: -0.4 },
  { name: "Federalism", ring: 1, a: 0.8 },
  { name: "Welfare Schemes", ring: 0, a: 1.9 },
  { name: "Agriculture", ring: 2, a: 2.4 },
  { name: "Parliament", ring: 4, a: 1.2 },
  { name: "Constitutional Framework", ring: 5, a: -1.6 },
  { name: "Money & Banking", ring: 2, a: -2.8 },
  { name: "Climatology", ring: 3, a: 2.0 },
  { name: "Gandhian Era", ring: 4, a: -0.9 },
];

// Subject Progress, as the account's syllabus stands (demo-data.ts progress plan): untouched, learning, revised, mastered.
const STATUS: Record<string, string> = { u: "#EDE4E2", l: "#F5B9C3", r: "#E5677C", m: "#C21F38" };
const GRID = [
  "mmrmrrlrl", "rrlrllull", "rluarllu", "rrrmrllu", "lrlulluu", "llulullll", "rllluluu", "rlrlu", "llrllu", "luuulu", "lluulu", "luluu", "luulu", "uuuuul", "luulul",
].map((row) => row.replace(/a/g, "l"));

export const S06: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const synIn = EASE.cine(invLerp(46.2, 47.0, t));
  const toRings = EASE.inOut(invLerp(48.3, 49.0, t));
  const toPage = EASE.inOut(invLerp(50.6, 51.0, t));
  const toCA = EASE.inOut(invLerp(CUE.currentAffairs + 0.05, CUE.currentAffairs + 0.6, t));
  const exit = EASE.inOut(invLerp(52.75, 53.25, t));

  // The Revision take: its Recalled click lines up with CUE.recalled.
  const revStart = CUE.recalled - mark("C-revision-recall", "recalled") / FPS + 0.2;
  const tilt = lerp(56, 62, invLerp(48.6, 51, t));

  return (
    <AbsoluteFill>
      <Porcelain horizon={0.58} glow={0.7} arcs={0.4} />
      {/* The syllabus: fifteen subjects, every topic a tile coloured by how well it's known. */}
      {toRings < 1 && (
        <AbsoluteFill style={{ opacity: synIn * (1 - toRings), perspective: 1600 }}>
          <div style={{ position: "absolute", left: 360, top: 250, width: 1200, transform: `rotateX(${lerp(48, 34, synIn)}deg) rotateZ(${lerp(-8, -4, synIn)}deg) translateY(${lerp(80, 0, synIn)}px)`, transformStyle: "preserve-3d" }}>
            {GRID.map((row, ri) => (
              <div key={ri} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                {row.split("").map((c, ci) => {
                  const p = EASE.out(clamp(invLerp(46.15 + (ri + ci) * 0.03, 46.65 + (ri + ci) * 0.03, t)));
                  return <div key={ci} style={{ width: 120, height: 26, borderRadius: 6, background: STATUS[c], opacity: p, transform: `translateZ(${(1 - p) * 120 + (c === "m" ? 18 : c === "r" ? 10 : 0)}px)`, boxShadow: c === "m" ? "0 8px 18px rgba(194,31,56,0.35)" : "0 3px 8px rgba(120,40,60,0.08)" }} />;
                })}
              </div>
            ))}
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 860, display: "flex", justifyContent: "center", gap: 36, fontFamily: FONT.sans, fontSize: 18, color: "#5E4E52", opacity: synIn }}>
            {[["u", "Untouched"], ["l", "Learning"], ["r", "Revised"], ["m", "Mastered"]].map(([k, l]) => (
              <span key={k} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <span style={{ width: 22, height: 12, borderRadius: 4, background: STATUS[k] }} />
                {l}
              </span>
            ))}
          </div>
          {/* The real Subject Progress, for a moment, behind its abstraction. */}
          <Panel name="C-subjects-build" frame={Math.min(take("C-subjects-build").frames - 1, (t - 46.2) * FPS)} x={1180} y={92} width={620} crop={{ x: 230, y: 80, w: 1370, h: 520 }} opacity={synIn * 0.96} rotY={-8} />
        </AbsoluteFill>
      )}

      {/* The Memory Architecture: rings in time, at the app's intervals. */}
      {toRings > 0 && toPage < 1 && (
        <AbsoluteFill style={{ opacity: toRings * (1 - toPage), perspective: 1500 }}>
          <div style={{ position: "absolute", left: 960, top: 600, transformStyle: "preserve-3d", transform: `rotateX(${tilt}deg) rotateZ(${(t - 48.5) * 3}deg)` }}>
            {INTERVALS.map((d, i) => {
              const R = 150 + i * 118;
              const p = EASE.out(clamp(invLerp(48.6 + i * 0.08, 49.2 + i * 0.08, t)));
              return (
                <div key={d} style={{ position: "absolute", left: -R, top: -R, width: R * 2, height: R * 2, borderRadius: "50%", border: `${i === 0 ? 4 : 3}px solid rgba(194,31,56,${0.85 - i * 0.09})`, background: `radial-gradient(closest-side, rgba(255,255,255,0) 92%, rgba(255,140,160,${0.18 - i * 0.02}) 100%)`, boxShadow: "0 0 0 12px rgba(255,255,255,0.4) inset, 0 10px 30px rgba(120,40,60,0.08)", opacity: p, transform: `translateZ(${i * 26}px) scale(${lerp(0.85, 1, p)})` }} />
              );
            })}
            {TOPICS.map((tp) => {
              const recalledMove = tp.name === "Monsoon System" ? EASE.inOut(invLerp(49.75, 50.35, t)) : 0;
              const ring = tp.ring + recalledMove; // 7 days → 14 days: its next interval
              const R = 150 + ring * 118;
              const a = tp.a + (t - 48.5) * 0.05;
              const p = EASE.out(clamp(invLerp(49.0, 49.6, t)));
              return (
                <div key={tp.name} style={{ position: "absolute", left: Math.cos(a) * R - 9, top: Math.sin(a) * R - 9, width: 18, height: 18, borderRadius: 18, background: tp.overdue && recalledMove < 0.5 ? "#D62740" : "#FFFFFF", border: "2px solid #C21F38", boxShadow: tp.overdue && recalledMove < 0.5 ? "0 0 22px rgba(214,39,64,0.9)" : "0 4px 10px rgba(120,40,60,0.2)", opacity: p, transform: `translateZ(${ring * 26 + 6}px)` }} />
              );
            })}
          </div>
          {/* Interval labels, flat and readable. */}
          {INTERVALS.map((d, i) => {
            const R = 150 + i * 118;
            const ang = -Math.PI / 2 + (t - 48.5) * ((3 * Math.PI) / 180);
            const x = 960 + Math.cos(ang) * R;
            const y = 600 + Math.sin(ang) * R * Math.cos((tilt * Math.PI) / 180);
            return (
              <div key={d} style={{ position: "absolute", left: x - 60, top: y - 34, width: 120, textAlign: "center", fontFamily: FONT.sans, fontWeight: 600, fontSize: 18, letterSpacing: "0.08em", color: "#B21D35", opacity: EASE.out(clamp(invLerp(48.9 + i * 0.08, 49.4 + i * 0.08, t))) }}>
                {d === 1 ? "1 day" : `${d} days`}
              </div>
            );
          })}
          <Eyebrow t={t} at={49.0} out={50.75} text="Overdue first · Recalled moves out · Forgot starts again" color="rgba(80,30,40,0.7)" size={17} style={{ left: 0, right: 0, top: 120, textAlign: "center" }} />
        </AbsoluteFill>
      )}

      {/* The real Revision page: Monsoon System recalled. */}
      {toPage > 0 && toCA < 1 && (
        <Panel name="C-revision-recall" frame={clamp((t - revStart) * FPS, 0, take("C-revision-recall").frames - 1)} x={330} y={lerp(110, 70, toPage)} width={1260} scale={lerp(1.08, 1, toPage)} opacity={toPage * (1 - toCA)} />
      )}
      {/* Current Affairs: notes with sources and tags, linked to the syllabus. */}
      {toCA > 0 && (
        <Panel name="C-ca-build" frame={Math.min(take("C-ca-build").frames - 1, (t - CUE.currentAffairs) * FPS)} x={lerp(400, 330, toCA)} y={70} width={1260} scale={lerp(0.96, 1, toCA)} opacity={toCA * (1 - exit)} rotY={lerp(4, 0, toCA)} />
      )}
      <Super t={t} at={48.95} out={CUE.recalled + 1.3} lines={[words("Remember what *matters*."), words("When it matters.")]} size={50} weight={300} color="#24181C" style={{ left: 0, right: 0, top: 880 }} />
    </AbsoluteFill>
  );
};
