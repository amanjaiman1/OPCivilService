import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, invLerp, lerp } from "../lib/anim";
import { FONT } from "../lib/palette";
import { camera, mix3, spline, svgPath, type V3 } from "../lib/space";
import { Porcelain } from "../components/porcelain";
import { Panel } from "../components/panel";
import { Glow } from "../components/light";
import { Super, words } from "../components/type";
import { take } from "../components/media";

/**
 * 00:27 THE ARCHITECTURE OF AMBITION (Graphical Masterpiece 01). A distant
 * dream on the horizon becomes a year, the year twelve gates, December five
 * weeks, and this week today's actions: the Roadmap's own plans (the
 * demonstration account's year, month and week, scripts/capture/demo-data.ts).
 * The path lands on the real Roadmap, whose own drawing is a path.
 */

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const gateZ = (i: number) => 34 + i * 20.5;
const pathX = (z: number) => 5.5 * Math.sin(z * 0.011) - 2.2 * Math.sin(z * 0.03 + 1.1);
const WEEK_Z = [272, 278, 284, 290, 296];
const WEEKS = ["30 Nov", "7 Dec", "14 Dec", "21 Dec", "28 Dec"];
// This week's plan items (demo-data.ts roadmap(): the week plan).
const ACTIONS: [string, "done" | "doing" | "todo"][] = [
  ["Revise Parliament and its committees", "done"],
  ["Monetary policy notes from the RBI review", "done"],
  ["Prelims GS Mock 11, with analysis", "doing"],
  ["Ten GS Paper II answers, timed", "doing"],
  ["Sociology: Durkheim and Weber compared", "todo"],
];

const KEYS: { t: number; pos: V3; target: V3; fov: number }[] = [
  { t: 27.1, pos: [0, 30, -48], target: [0, 5, 250], fov: 38 },
  { t: 29.9, pos: [0, 24, -10], target: [0, 4, 260], fov: 38 },
  { t: 31.7, pos: [3, 10, 205], target: [0, 2, 285], fov: 42 },
  { t: 33.2, pos: [1.5, 5.2, 258], target: [0.5, 1.2, 290], fov: 44 },
  { t: 34.0, pos: [1.2, 4.6, 264], target: [0.4, 2.4, 292], fov: 40 },
];
function camAt(t: number) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const p = EASE.inOut(clamp((t - a.t) / (b.t - a.t)));
  return camera({ pos: mix3(a.pos, b.pos, p), target: mix3(a.target, b.target, p), fov: lerp(a.fov, b.fov, p) });
}

export const S04: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const cam = camAt(t);
  const fog = (z: number) => clamp(Math.exp(-Math.max(0, z - cam.project([0, 0, 0]).z) / 260) * 1.2);
  const draw = EASE.inOut(invLerp(27.35, 29.6, t));
  const path = spline(
    Array.from({ length: 16 }, (_, i) => {
      const z = 6 + i * 22;
      return [pathX(z), 0.02, z] as V3;
    }),
    24,
  );
  const shown = path.slice(0, Math.max(2, Math.floor(path.length * draw)));
  const P = shown.map(cam.project);
  // The road as a ribbon in perspective: its two edges, projected.
  const ribbon = (half: number) => {
    const L = shown.map((p) => cam.project([p[0] - half, p[1], p[2]]));
    const R = shown.map((p) => cam.project([p[0] + half, p[1], p[2]]));
    const pts = [...L, ...R.reverse()].filter((p) => p.visible);
    return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  };
  const dream = cam.project([pathX(340), 7, 340]);
  const toFootage = EASE.inOut(invLerp(CUE.roadmapMatch - 0.2, CUE.roadmapMatch + 0.5, t));
  const exit = EASE.inOut(invLerp(35.55, 36.1, t));

  const gates = MONTHS.map((m, i) => {
    const z = gateZ(i);
    const x = pathX(z);
    const up = EASE.back(invLerp(27.9 + i * 0.12, 28.6 + i * 0.12, t));
    const arch: V3[] = Array.from({ length: 25 }, (_, k) => {
      const a = Math.PI * (k / 24);
      return [x + Math.cos(a) * 7.4, Math.sin(a) * 9.6 * up, z];
    });
    const legs: V3[][] = [
      [[x - 5.2, 0, z], [x - 5.2, 0.01, z]],
      [[x + 5.2, 0, z], [x + 5.2, 0.01, z]],
    ];
    const pts = arch.map(cam.project);
    const lab = cam.project([x, 11.2 * up, z]);
    return { m, i, z, pts, lab, up, legs, current: i === 11 };
  });
  const weekOpen = EASE.out(invLerp(CUE.weekOpen, CUE.weekOpen + 0.9, t));
  const actionsP = (k: number) => EASE.out(invLerp(32.3 + k * 0.14, 33.0 + k * 0.14, t));

  return (
    <AbsoluteFill>
      <Porcelain horizon={0.52} glow={0.8} arcs={0.6} />
      <AbsoluteFill style={{ opacity: 1 - toFootage }}>
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <linearGradient id="pathg" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#D62740" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#FF667D" stopOpacity="0.55" />
            </linearGradient>
            <radialGradient id="dream">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="30%" stopColor="#FF8CA0" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#D62740" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* The year's path, drawn from here to the horizon. */}
          <polygon points={ribbon(2.6)} fill="#D62740" opacity={0.07} />
          <polygon points={ribbon(0.9)} fill="url(#pathg)" opacity={0.9} />
          <path d={svgPath(P)} fill="none" stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={2} strokeLinecap="round" />
          {/* Gates: the months of the year; the past ones quiet, December lit. */}
          {gates
            .slice()
            .sort((a, b) => b.z - a.z)
            .map((g) => {
              if (g.up <= 0) return null;
              const near = g.pts[12];
              if (!near.visible) return null;
              const w = Math.max(1.5, near.s * 0.42);
              const op = fog(g.z) * clamp(g.up * 2);
              const base = [cam.project([g.pts.length ? 0 : 0, 0, 0])];
              void base;
              return (
                <g key={g.m} opacity={op}>
                  <path d={`${svgPath(g.pts)} Z`} fill={g.current ? "rgba(255,102,125,0.10)" : "rgba(255,255,255,0.55)"} stroke="none" />
                  <path d={svgPath(g.pts)} fill="none" stroke={g.current ? "#D62740" : "#A8948F"} strokeWidth={w * (g.current ? 1.3 : 1)} strokeLinecap="round" />
                  <path d={svgPath(g.pts)} fill="none" stroke="#FFFFFF" strokeOpacity={0.8} strokeWidth={Math.max(1, w * 0.25)} strokeLinecap="round" transform="translate(-1,-1)" />
                  {g.current && <path d={svgPath(g.pts)} fill="none" stroke="#FF667D" strokeOpacity={0.22} strokeWidth={w * 5} strokeLinecap="round" />}
                </g>
              );
            })}
          {/* December's five weeks, and this one. */}
          {WEEK_Z.map((z, k) => {
            const x = pathX(z);
            const q = [cam.project([x - 2.2, 0, z - 2]), cam.project([x + 2.2, 0, z - 2]), cam.project([x + 2.2, 0, z + 2]), cam.project([x - 2.2, 0, z + 2])];
            if (q.some((p) => !p.visible)) return null;
            const op = weekOpen * clamp(1.4 - k * 0.18);
            return <polygon key={z} points={q.map((p) => `${p.x},${p.y}`).join(" ")} fill={k === 0 ? "rgba(214,39,64,0.85)" : "rgba(255,255,255,0.9)"} stroke={k === 0 ? "#FF667D" : "#D8CCC8"} strokeWidth={1.5} opacity={op} />;
          })}
          {dream.visible && <circle cx={dream.x} cy={dream.y} r={Math.max(10, dream.s * 2.2) * (0.6 + 0.4 * draw)} fill="url(#dream)" />}
        </svg>
        {/* Labels live in the DOM, crisp at any size. */}
        {gates.map((g) =>
          g.lab.visible && g.up > 0.2 ? (
            <div key={g.m} style={{ position: "absolute", left: g.lab.x - 100, top: g.lab.y - 30, width: 200, textAlign: "center", fontFamily: FONT.sans, fontWeight: g.current ? 600 : 500, fontSize: clamp(g.lab.s * 1.5, 12, 40), letterSpacing: "0.18em", color: g.current ? "#C21F38" : "#7A6A66", opacity: fog(g.z) * clamp(g.up * 1.5) }}>
              {g.m}
            </div>
          ) : null,
        )}
        {dream.visible && (
          <div style={{ position: "absolute", left: dream.x - 300, top: dream.y - 86, width: 600, textAlign: "center", fontFamily: FONT.sans, opacity: draw * (1 - EASE.inOut(invLerp(30.4, 31.2, t))) }}>
            <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "0.3em", color: "#C21F38" }}>THE DREAM</div>
            <div style={{ fontSize: 26, fontWeight: 400, color: "#3A2B2F", marginTop: 4 }}>Prelims · 23 May 2027</div>
          </div>
        )}
        {WEEK_Z.map((z, k) => {
          const p = cam.project([pathX(z), 0, z - 2.6]);
          if (!p.visible || weekOpen <= 0) return null;
          return (
            <div key={z} style={{ position: "absolute", left: p.x - 90, top: p.y + 4, width: 180, textAlign: "center", fontFamily: FONT.sans, fontSize: clamp(p.s * 0.7, 9, 22), fontWeight: k === 0 ? 600 : 400, color: k === 0 ? "#C21F38" : "#9A8B87", opacity: weekOpen * clamp(1.2 - k * 0.2) }}>
              {k === 0 ? "This week · 30 Nov" : WEEKS[k]}
            </div>
          );
        })}
        {/* Today's actions rise out of this week. */}
        {actionsP(0) > 0 && (
          <div style={{ position: "absolute", left: 1210, top: 300, fontFamily: FONT.sans, fontSize: 16, fontWeight: 600, letterSpacing: "0.26em", color: "#C21F38", opacity: actionsP(0) * (1 - toFootage) }}>THIS WEEK · TODAY'S ACTIONS</div>
        )}
        {ACTIONS.map(([label, st], k) => {
          const p = actionsP(k);
          if (p <= 0) return null;
          return (
            <div
              key={label}
              style={{
                position: "absolute",
                left: 1200,
                top: 340 + k * 74 + (1 - p) * 24,
                width: 560,
                padding: "12px 16px",
                borderRadius: 14,
                background: "rgba(255,255,255,0.92)",
                border: "1px solid rgba(214,39,64,0.18)",
                boxShadow: "0 14px 34px rgba(120,40,60,0.14)",
                display: "flex",
                gap: 12,
                alignItems: "center",
                fontFamily: FONT.sans,
                fontSize: 21,
                color: "#2A1D21",
                opacity: p,
              }}
            >
              <span style={{ width: 20, height: 20, borderRadius: 20, flex: "none", background: st === "done" ? "#D62740" : "transparent", border: `2px solid ${st === "todo" ? "#C9BDB9" : "#D62740"}`, boxShadow: st === "doing" ? "inset 8px 0 0 #D62740" : undefined }} />
              {label}
            </div>
          );
        })}
      </AbsoluteFill>
      {/* The real Roadmap: its own path, This week, This month, This year. Then Short Term Goals. */}
      {toFootage > 0 && (
        <Panel name="C-roadmap-build" frame={Math.min(take("C-roadmap-build").frames - 1, (t - CUE.roadmapMatch + 0.25) * FPS)} x={lerp(160, 210, toFootage)} y={lerp(120, 150, toFootage)} width={1500} scale={lerp(1.25, 1, toFootage) * (1 - 0.06 * exit)} opacity={toFootage * (1 - exit)} rotY={lerp(0, -2, invLerp(33.4, 35.6, t))} />
      )}
      {t > 34.55 && (
        <Panel name="C-goals-build" frame={Math.min(take("C-goals-build").frames - 1, (t - 34.55) * FPS)} x={lerp(1960, 930, EASE.cine(invLerp(34.55, 35.3, t)))} y={300} width={940} crop={{ x: 230, y: 100, w: 1370, h: 800 }} rotY={-6} opacity={1 - exit} />
      )}
      <Glow x={960} y={560} r={900} color="rgba(255,255,255,0.5)" opacity={0.4 * (1 - toFootage)} />
      <Super t={t} at={28.05} out={31.75} lines={[words("A distant *dream*.")]} size={60} weight={300} color="#24181C" style={{ left: 0, right: 0, top: 96 }} />
      <Super t={t} at={30.2} out={31.75} lines={[words("A clear *direction*.")]} size={60} weight={300} color="#24181C" style={{ left: 0, right: 0, top: 178 }} />
    </AbsoluteFill>
  );
};
