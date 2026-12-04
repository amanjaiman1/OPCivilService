import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, drift, invLerp, lerp, rng } from "../lib/anim";
import { FONT } from "../lib/palette";
import { camera, spline, svgPath, type V3 } from "../lib/space";
import { Porcelain } from "../components/porcelain";
import { Panel } from "../components/panel";
import { Glow } from "../components/light";
import { Super, Eyebrow, words } from "../components/type";
import { mark, take } from "../components/media";

/**
 * 00:36 THE LIVING ECOSYSTEM (Graphical Masterpiece 02). The real Daily
 * Capture, opened from the dock's command wheel: Economy, two and a half
 * hours, Industry & Infra finished, saved. The save becomes a pulse of light
 * that travels a network of glass to the modules that save actually reaches,
 * each showing what changed for this account.
 *
 * What each connection is, from the app's own walkthrough contracts
 * (src/lib/walkthroughs/outcomes.ts studyOutcomes, weeklyTargetOutcomes):
 *   Subject Progress  automatic  a finished topic becomes at least Learning
 *   Revision          conditional  queued for tomorrow ("Put this topic on the revision queue", on by default)
 *   My Habits         automatic  study-hour habits count the day
 *   Short Term Goals  derived    an hours goal recounts itself (the save's own message: 36 of 50 hours)
 *   Daily Journal     automatic  the day's entry is the record
 *   Performance Review derived   the period's figures include the day
 *   Roadmap           explicit   only when a weekly target is ticked; not this save, so its path stays dim
 */

interface Node {
  id: string;
  label: string;
  value: string;
  kind: "automatic" | "conditional" | "derived" | "explicit";
  pos: V3;
  lit: boolean;
}
const NODES: Node[] = [
  { id: "subjects", label: "Subject Progress", value: "Industry & Infra · Learning", kind: "automatic", pos: [-9.5, 3.4, 5], lit: true },
  { id: "revision", label: "Revision", value: "First revision due tomorrow", kind: "conditional", pos: [-7.0, -4.2, 3], lit: true },
  { id: "habits", label: "My Habits", value: "Daily study · 2.5 of 6 h", kind: "automatic", pos: [6.8, -4.4, 3], lit: true },
  { id: "goals", label: "Short Term Goals", value: "Study 50 hours this week · 36 of 50", kind: "derived", pos: [9.6, 3.0, 6], lit: true },
  { id: "journal", label: "Daily Journal", value: "Friday · 2h 30m recorded", kind: "automatic", pos: [0.2, 6.4, 8], lit: true },
  { id: "review", label: "Performance Review", value: "This week's figures include today", kind: "derived", pos: [-3.8, -0.6, 14], lit: true },
  { id: "roadmap", label: "Roadmap", value: "Moves only when you tick a weekly target", kind: "explicit", pos: [4.6, 0.2, 16], lit: false },
];
const ORDER = ["journal", "subjects", "revision", "habits", "goals", "review"];

export const S05: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const cap = take("C-capture-log");
  // The take starts with the wheel; its save mark lines up with CUE.captureSave.
  const saveF = mark("C-capture-log", "save");
  const takeStart = CUE.captureSave - saveF / FPS;
  const capFrame = (t - takeStart) * FPS;

  // Phase 1 (35.7 → 41.3): the real Daily Capture, full and readable, the camera easing in on the save.
  const pIn = EASE.cine(invLerp(35.5, 36.4, t));
  const push = EASE.inOut(invLerp(39.3, CUE.captureSave + 0.3, t));
  const toNet = EASE.inOut(invLerp(CUE.pulse - 0.2, CUE.pulse + 0.7, t));

  // Phase 2: the network.
  const orbit = (t - CUE.pulse) * 0.16;
  const cam = camera({ pos: [Math.sin(orbit) * 4 - 1, 1.2 + Math.sin(orbit * 0.7) * 0.8, -15 + (t - CUE.pulse) * 0.6], target: [0, 0.4, 6.5], fov: 50 });
  const src: V3 = [0, 0, 0];
  const nodeAt = (n: Node) => n.pos;
  const arrival = (i: number) => CUE.pulse + 0.55 + i * 0.32;
  const r = rng(5);
  const filaments = Array.from({ length: 36 }, () => {
    const a = r() * Math.PI * 2, b = r() * Math.PI, rad = 6 + r() * 10;
    return [Math.cos(a) * Math.sin(b) * rad, Math.cos(b) * rad * 0.55, 7 + Math.sin(a) * Math.sin(b) * rad * 0.8] as V3;
  });

  const netOpacity = toNet;
  const exit = EASE.inOut(invLerp(46.3, 46.9, t));

  return (
    <AbsoluteFill>
      <Porcelain horizon={0.6} glow={0.6 + 0.4 * toNet} arcs={0.5} drift={lerp(0, -3, toNet)} />
      {/* Phase 1: the app. */}
      {toNet < 1 && (
        <AbsoluteFill style={{ opacity: (1 - toNet) * pIn }}>
          <Panel
            name="C-capture-log"
            frame={clamp(capFrame, 0, cap.frames - 1)}
            x={lerp(420, 380, push)}
            y={lerp(150, 70, push)}
            width={lerp(1080, 1160, push)}
            crop={(() => {
              const k = EASE.inOut(invLerp(CUE.captureSave + 0.3, CUE.captureSave + 1.0, t));
              return { x: lerp(250, 760, k), y: lerp(30, 262, k), w: lerp(1100, 820, k), h: lerp(846, 631, k) };
            })()}
            rotX={lerp(8, 0, pIn)}
            scale={lerp(0.96, 1.0, pIn) * lerp(1, 1.12, push)}
            radius={28}
          />
          <Eyebrow t={t} at={36.3} out={CUE.captureSave + 0.2} text="Daily Capture · from the dock's command wheel" color="rgba(80,30,40,0.7)" size={17} style={{ left: 0, right: 0, top: 58, textAlign: "center" }} />
          <Eyebrow t={t} at={CUE.captureSave + 0.9} out={CUE.pulse + 0.2} text="The save tells you what it moved" color="rgba(80,30,40,0.7)" size={17} style={{ left: 0, right: 0, top: 58, textAlign: "center" }} />
        </AbsoluteFill>
      )}

      {/* Phase 2: the save becomes a pulse through the ecosystem. */}
      {netOpacity > 0 && (
        <AbsoluteFill style={{ opacity: netOpacity * (1 - exit) }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            <defs>
              <radialGradient id="glassnode" cx="38%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="45%" stopColor="#FBEFF1" />
                <stop offset="80%" stopColor="#E9C9CF" />
                <stop offset="100%" stopColor="#D9A9B2" />
              </radialGradient>
              <radialGradient id="litnode" cx="38%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="35%" stopColor="#FF9AAB" />
                <stop offset="100%" stopColor="#C21F38" />
              </radialGradient>
            </defs>
            {/* Fine glass filaments: the rest of the system, quiet. */}
            {filaments.map((f, i) => {
              const a = cam.project(f), b = cam.project(filaments[(i * 7 + 3) % filaments.length]);
              if (!a.visible || !b.visible) return null;
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#C9B3B7" strokeOpacity={0.22} strokeWidth={1} />;
            })}
            {NODES.map((n) => {
              const i = ORDER.indexOf(n.id);
              const mid: V3 = [n.pos[0] * 0.45, n.pos[1] * 0.45 + 1.2 * Math.sign(n.pos[1] || 1), n.pos[2] * 0.5];
              const pts = spline([src, mid, nodeAt(n)], 32).map(cam.project);
              const arrive = i < 0 ? 1e9 : arrival(i);
              const k = clamp((t - (arrive - 0.55)) / 0.55);
              const shown = pts.slice(0, Math.max(2, Math.floor(pts.length * (n.lit ? EASE.inOut(k) : 1))));
              const lit = n.lit && t > arrive;
              const head = shown[shown.length - 1];
              return (
                <g key={n.id}>
                  <path d={svgPath(pts)} fill="none" stroke={n.lit ? "#E8C3CA" : "#D9CFCD"} strokeWidth={n.lit ? 3 : 2} strokeDasharray={n.kind === "explicit" ? "6 9" : n.kind === "derived" ? "2 6" : undefined} strokeLinecap="round" opacity={0.9} />
                  {n.lit && k > 0 && (
                    <>
                      <path d={svgPath(shown)} fill="none" stroke="#FF667D" strokeOpacity={0.25} strokeWidth={16} strokeLinecap="round" />
                      <path d={svgPath(shown)} fill="none" stroke="#D62740" strokeWidth={3.5} strokeLinecap="round" />
                      {k < 1 && head.visible && <circle cx={head.x} cy={head.y} r={9} fill="#FFFFFF" stroke="#FF667D" strokeWidth={4} />}
                    </>
                  )}
                  {(() => {
                    const p = cam.project(nodeAt(n));
                    if (!p.visible) return null;
                    const rad = clamp(p.s * 0.55, 10, 60);
                    const bloom = lit ? EASE.out(clamp((t - arrive) / 0.5)) : 0;
                    return (
                      <>
                        {lit && <circle cx={p.x} cy={p.y} r={rad * (1.6 + bloom * 0.8)} fill="#FF667D" opacity={0.14 * (1.4 - bloom * 0.6)} />}
                        <circle cx={p.x} cy={p.y} r={rad} fill={lit ? "url(#litnode)" : "url(#glassnode)"} stroke="rgba(255,255,255,0.9)" strokeWidth={2} />
                        <ellipse cx={p.x - rad * 0.3} cy={p.y - rad * 0.38} rx={rad * 0.32} ry={rad * 0.18} fill="#FFFFFF" opacity={0.85} />
                      </>
                    );
                  })()}
                </g>
              );
            })}
            {(() => {
              const p = cam.project(src);
              const beat = EASE.out(clamp((t - CUE.pulse) / 0.6));
              return p.visible ? (
                <>
                  <circle cx={p.x} cy={p.y} r={p.s * 1.3 * (1 + beat * 1.4)} fill="none" stroke="#D62740" strokeOpacity={0.5 * (1 - beat)} strokeWidth={3} />
                  <circle cx={p.x} cy={p.y} r={clamp(p.s * 0.75, 20, 70)} fill="url(#litnode)" stroke="#fff" strokeWidth={3} />
                </>
              ) : null;
            })()}
          </svg>
          {/* The source: today's saved entry. */}
          {(() => {
            const p = cam.project(src);
            return (
              <div style={{ position: "absolute", left: p.x - 200, top: p.y + clamp(p.s * 0.75, 20, 70) + 14, width: 400, textAlign: "center", fontFamily: FONT.sans }}>
                <div style={{ fontSize: 15, letterSpacing: "0.26em", fontWeight: 600, color: "#C21F38" }}>SAVED ONCE</div>
                <div style={{ fontSize: 22, color: "#2A1D21", marginTop: 4 }}>Economy · 2h 30m · Industry & Infra</div>
              </div>
            );
          })()}
          {/* Labels for each module, with the value the app shows after the save. */}
          {NODES.map((n) => {
            const i = ORDER.indexOf(n.id);
            const p = cam.project(nodeAt(n));
            if (!p.visible) return null;
            const show = n.lit ? EASE.out(clamp((t - arrival(i) + 0.05) / 0.5)) : EASE.out(clamp((t - (CUE.pulse + 2.6)) / 0.6)) * 0.85;
            if (show <= 0) return null;
            const rad = clamp(p.s * 0.55, 10, 60);
            const right = n.pos[0] >= 0;
            const below = false;
            return (
              <div
                key={n.id}
                style={{
                  position: "absolute",
                  left: p.x - 300,
                  width: 600,
                  top: below ? p.y + rad + 14 : p.y - rad - 74,
                  textAlign: "center",
                  fontFamily: FONT.sans,
                  opacity: show,
                  transform: `translateY(${(1 - show) * (below ? -10 : 10)}px)`,
                  whiteSpace: "nowrap",
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", color: n.lit ? "#C21F38" : "#9A8C88" }}>{n.label}</div>
                <div style={{ fontSize: 23, fontWeight: 400, color: n.lit ? "#2A1D21" : "#8E807C", marginTop: 3 }}>{n.value}</div>
              </div>
            );
          })}
          <Glow x={960} y={520} r={700} color="rgba(255,255,255,0.4)" opacity={0.5} />
        </AbsoluteFill>
      )}
      <Super t={t} at={CUE.networkResolve - 1.1} out={46.6} lines={[words("One entry. *Connected* progress.")]} size={54} weight={300} color="#24181C" style={{ left: 0, right: 0, top: 948 }} />
      {/* A small legend, so the dotted lines read correctly. */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1040, display: "flex", justifyContent: "center", gap: 34, fontFamily: FONT.sans, fontSize: 15, color: "#7E6F6B", opacity: netOpacity * (1 - exit) * EASE.out(invLerp(CUE.pulse + 2.4, CUE.pulse + 3.1, t)) }}>
        <span>— updates with the save</span>
        <span>··· recalculates from it</span>
        <span>- - only when you tick it</span>
      </div>
      <AbsoluteFill style={{ pointerEvents: "none", opacity: drift(t, 3) * 0 }} />
    </AbsoluteFill>
  );
};
