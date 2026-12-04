import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, drift, invLerp, lerp, rng } from "../lib/anim";
import { FONT } from "../lib/palette";
import { Plate } from "../components/plate";
import { Vignette } from "../components/light";
import { Super, words } from "../components/type";
import { wideCam } from "./S01Journey";

/**
 * 00:13 THE PROBLEM. The desk's scattered records lift off it and multiply
 * into a storm: timetables, revision guesses, mock scores, unfinished
 * targets, a paused timer. It freezes on "Managing it shouldn't be.", the
 * pieces fall into order, and the order turns to light.
 */

type Kind = "paper" | "sticky" | "screen" | "score" | "check";
const ITEMS: { kind: Kind; title: string; body?: string; accent?: string }[] = [
  { kind: "paper", title: "Revise FR", body: "last revised ???" },
  { kind: "score", title: "Mock 10", body: "100.8 / 200" },
  { kind: "check", title: "Answer writing × 2", body: "GS2" },
  { kind: "sticky", title: "MOCK", body: "THURSDAY", accent: "#F7E26B" },
  { kind: "screen", title: "00:41:07", body: "timer · paused" },
  { kind: "paper", title: "syllabus done", body: "~40% ?" },
  { kind: "screen", title: "study-log.xlsx", body: "Polity  3.5 h  ?" },
  { kind: "check", title: "Economy: WPI vs CPI", body: "not started" },
  { kind: "sticky", title: "Sleep by", body: "11 !!", accent: "#ACE2C4" },
  { kind: "score", title: "Negative marks", body: "−20.5" },
  { kind: "paper", title: "Day 1 → 3 → 7", body: "→ 14 ?" },
  { kind: "screen", title: "Calendar", body: "December" },
  { kind: "check", title: "Revise Art & Culture", body: "tomorrow?" },
  { kind: "paper", title: "hours yesterday?", body: "6? 7?" },
  { kind: "sticky", title: "Revise FR", body: "again ...", accent: "#F4A6C1" },
  { kind: "screen", title: "Current affairs.pdf", body: "38 pages" },
  { kind: "check", title: "CSAT — 20 Qs", body: "comprehension" },
  { kind: "paper", title: "weekly test Thu", body: "still behind" },
  { kind: "score", title: "CSAT Mock 03", body: "accuracy ?" },
  { kind: "screen", title: "To-do", body: "8 items" },
  { kind: "paper", title: "what do I revise", body: "first??" },
  { kind: "check", title: "Ethics", body: "not started" },
  { kind: "sticky", title: "PRELIMS", body: "170 days", accent: "#F7E26B" },
  { kind: "screen", title: "Notes", body: "repo rate?" },
  { kind: "paper", title: "Geography", body: "monsoon (again)" },
  { kind: "score", title: "Mains GS II", body: "101 / 250" },
  { kind: "check", title: "Walk 2 km", body: "skipped" },
  { kind: "paper", title: "Sociology", body: "Durkheim / Weber" },
  { kind: "screen", title: "Timetable v4", body: "rewrite?" },
  { kind: "check", title: "The Hindu + 2 editorials", body: "done" },
  { kind: "paper", title: "Polity ch 22–24", body: "Parliament" },
  { kind: "screen", title: "Bookmarks (213)", body: "sort later" },
];

const Card: React.FC<{ kind: Kind; title: string; body?: string; accent?: string; order: number }> = ({ kind, title, body, accent, order }) => {
  const paper = kind === "paper" || kind === "check";
  const base: React.CSSProperties = {
    width: kind === "sticky" ? 170 : 250,
    minHeight: kind === "sticky" ? 150 : 104,
    padding: "16px 20px",
    borderRadius: kind === "screen" || kind === "score" ? 14 : 4,
    boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
    background: kind === "sticky" ? accent : paper ? "#F2ECE1" : "#FBFBFD",
    color: "#1D2340",
    fontFamily: paper || kind === "sticky" ? "Kalam, cursive" : FONT.sans,
  };
  const ordered = order > 0;
  return (
    <div style={{ ...base, filter: ordered ? `saturate(${1 - order})` : undefined }}>
      {kind === "screen" && <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>{["#EC605A", "#F0BE46", "#62C45C"].map((c) => <span key={c} style={{ width: 9, height: 9, borderRadius: 9, background: c }} />)}</div>}
      <div style={{ fontSize: kind === "sticky" ? 30 : 24, fontWeight: kind === "screen" || kind === "score" ? 600 : 700, lineHeight: 1.15, display: "flex", gap: 10, alignItems: "center" }}>
        {kind === "check" && <span style={{ width: 20, height: 20, border: "2.5px solid #1D2340", borderRadius: 3, display: "inline-block" }} />}
        {title}
      </div>
      {body && <div style={{ marginTop: 6, fontSize: kind === "sticky" ? 30 : 21, color: kind === "score" ? "#C0303A" : "#4A4F66", fontWeight: kind === "score" ? 600 : 400 }}>{body}</div>}
    </div>
  );
};

export const S02: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const r = rng(91);
  const cam = wideCam(t);

  // The storm's own clock: it speeds up, then stops dead on "Managing it shouldn't be."
  const stormT = (x: number) => {
    const a = 12.4, peak = CUE.chaosPeak;
    if (x < a) return 0;
    if (x < peak) return (x - a) ** 1.7 * 0.55;
    return (peak - a) ** 1.7 * 0.55 + EASE.out(clamp((x - peak) / 0.6)) * 0.35;
  };
  const st = stormT(t);
  const order = EASE.inOut(invLerp(CUE.align, CUE.flood - 0.05, t));
  const flood = EASE.inOut(invLerp(CUE.flood - 0.1, CUE.flood + 0.55, t));
  const dim = EASE.inOut(invLerp(12.9, 14.0, t));

  const cards = ITEMS.map((it, i) => {
    const seed = { a: r() * Math.PI * 2, rad: 0.42 + r() * 0.55, z: -500 + r() * 900, sp: 0.6 + r() * 0.8, tilt: (r() - 0.5) * 40, born: 12.4 + (i % 16) * 0.09 + Math.floor(i / 16) * 1.1, desk: { x: 300 + r() * 1320, y: 760 + r() * 260 } };
    const life = EASE.out(invLerp(seed.born, seed.born + 0.9, t));
    const ang = seed.a + st * seed.sp * 0.9;
    const R = seed.rad * (560 + 90 * drift(st, i, 0.4));
    const ox = 960 + Math.cos(ang) * R * 1.5;
    const oy = 520 + Math.sin(ang) * R * 0.8;
    const oz = seed.z + 220 * Math.sin(st * 0.5 + i);
    // Keep clear of the line of text across the middle while it's on screen.
    const band = clamp(1 - Math.abs(oy - 520) / 170) * clamp(invLerp(13.2, 13.8, t)) * (1 - clamp(invLerp(CUE.align, CUE.align + 0.3, t)));
    const push = (oy < 520 ? -1 : 1) * band * 210;
    const x0 = lerp(seed.desk.x, ox, life);
    const y0 = lerp(seed.desk.y, oy + push, life);
    const z0 = lerp(-200, oz, life);
    // In order: a calm grid.
    const col = i % 8, row = Math.floor(i / 8);
    const gx = 960 + (col - 3.5) * 214, gy = 540 + (row - 1.5) * 168;
    const x = lerp(x0, gx, order), y = lerp(y0, gy, order), z = lerp(z0, 0, order);
    const rx = lerp(lerp(70, 8 * Math.sin(st + i), life), 0, order);
    const rz = lerp(seed.tilt + 25 * Math.sin(st * 0.7 + i * 1.3), 0, order);
    const blur = clamp(Math.abs(z) / 260, 0, 3) * (1 - order);
    return { i, it, x, y, z, rx, rz, life, blur };
  }).sort((a, b) => a.z - b.z);

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Plate name="desk/wide" scale={cam.scale} y={cam.y} exposure={lerp(0.97, 0.42, dim)} soft={dim} />
      <AbsoluteFill style={{ perspective: 1300, perspectiveOrigin: "50% 50%" }}>
        {cards.map(({ i, it, x, y, z, rx, rz, life, blur }) =>
          life <= 0.001 ? null : (
            <div
              key={i}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                transform: `translate3d(${x - 125}px, ${y - 60}px, ${z}px) rotateX(${rx}deg) rotateZ(${rz}deg)`,
                opacity: clamp(life * 1.4) * (1 - flood),
                filter: blur > 0.4 ? `blur(${blur.toFixed(1)}px)` : undefined,
              }}
            >
              <Card kind={it.kind} title={it.title} body={it.body} accent={it.accent} order={order} />
            </div>
          ),
        )}
      </AbsoluteFill>
      <Vignette strength={0.55} />
      <AbsoluteFill style={{ background: "radial-gradient(46% 16% at 50% 50%, rgba(0,0,0,0.55), rgba(0,0,0,0))", opacity: clamp(invLerp(13.3, 13.9, t)) * (1 - flood) }} />
      <Super t={t} at={13.5} out={16.3} lines={[words("Preparation is already *difficult*.")]} size={78} color="#FFFFFF" style={{ left: 0, right: 0, top: 470 }} shadow="0 4px 40px rgba(0,0,0,0.6)" />
      <Super t={t} at={16.72} out={CUE.flood + 0.25} lines={[words("Managing it *shouldn't* be.")]} size={78} color="#FFFFFF" style={{ left: 0, right: 0, top: 470 }} shadow="0 4px 40px rgba(0,0,0,0.6)" />
      {/* Order becomes light: a white bloom from the centre into the Porcelain Universe. */}
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, rgba(255,250,248,${flood}) ${flood * 70}%, rgba(255,250,248,${flood * flood}) ${20 + flood * 110}%)` }} />
    </AbsoluteFill>
  );
};
