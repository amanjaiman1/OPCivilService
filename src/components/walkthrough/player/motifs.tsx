"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { Motif as MotifId } from "@/lib/walkthroughs/lumen";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — each feature's picture
   One small, original drawing per lesson, telling the feature's idea in
   a second: an ambition becoming a path (Roadmap), words becoming records
   (Echo), scattered attention settling on one thing (Focus Mode), days
   forming a rhythm (Habits). Plain SVG in the theme's own colours; each
   stroke draws, rises or lights once, in order, by CSS (`.lm-*` in
   globals.css), so it costs no JavaScript while it plays. With reduced
   motion it is drawn finished. `complete` adds the moment of arrival
   for a lesson's end: the path reaching its milestone, the target hit.
   ════════════════════════════════════════════════════════════════ */

const A = "rgb(var(--accent))";
const A2 = "rgb(var(--accent) / 0.35)";
const A1 = "rgb(var(--accent) / 0.16)";
const P = "rgb(var(--paper) / 0.22)";
const P2 = "rgb(var(--paper) / 0.4)";
const CARD = "rgb(var(--card))";
const LINE = "rgb(var(--line))";

const at = (d: number, t?: number): CSSProperties => ({ ["--d" as string]: `${d}s`, ...(t ? { ["--t" as string]: `${t}s` } : {}) });

function Draw({ d, delay, dur, stroke = A, width = 2.5, dash }: { d: string; delay: number; dur?: number; stroke?: string; width?: number; dash?: string }) {
  return <path className="lm-draw" d={d} pathLength={1} stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" style={at(delay, dur)} strokeDasharray={dash} />;
}

function Node({ cx, cy, r = 6, delay, fill = A, ring = true }: { cx: number; cy: number; r?: number; delay: number; fill?: string; ring?: boolean }) {
  return (
    <g>
      {ring && <circle className="lm-glow" cx={cx} cy={cy} r={r * 2.2} fill={A1} style={at(delay + 0.1, 1.4)} />}
      <circle className="lm-pop" cx={cx} cy={cy} r={r} fill={fill} style={at(delay)} />
    </g>
  );
}

function Card({ x, y, w, h, delay, r = 10 }: { x: number; y: number; w: number; h: number; delay: number; r?: number }) {
  return <rect className="lm-rise" x={x} y={y} width={w} height={h} rx={r} fill={CARD} stroke={LINE} strokeWidth={1.5} style={at(delay)} />;
}

function Bar({ x, y, w, delay, stroke = P, width = 4 }: { x: number; y: number; w: number; delay: number; stroke?: string; width?: number }) {
  return <Draw d={`M${x} ${y}h${w}`} delay={delay} dur={0.6} stroke={stroke} width={width} />;
}

function Check({ cx, cy, delay, size = 1 }: { cx: number; cy: number; delay: number; size?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${size})`}>
      <circle className="lm-pop" r={13} fill={A} style={at(delay)} />
      <path className="lm-draw" d="m-5.5 0.5 3.8 3.8 7.4-8" pathLength={1} stroke="rgb(var(--accent-fg))" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" style={at(delay + 0.25, 0.5)} />
    </g>
  );
}

/** Where each picture arrives, for the completion's check. */
const FOCAL: Record<MotifId, [number, number]> = {
  horizon: [236, 70],
  connected: [160, 90],
  attention: [160, 90],
  words: [252, 92],
  days: [258, 70],
  target: [252, 66],
  rhythm: [262, 132],
  path: [262, 46],
  layers: [254, 48],
  memory: [266, 92],
  pulse: [252, 64],
  night: [262, 58],
  insight: [250, 46],
  news: [246, 120],
  books: [228, 148],
  lesson: [190, 90],
  page: [218, 132],
  reflect: [258, 44],
  evidence: [248, 92],
  web: [160, 90],
  message: [262, 54],
  stars: [160, 132],
};

export function Motif({ id, play = true, complete = false, className, label }: { id: MotifId; play?: boolean; complete?: boolean; className?: string; label?: string }) {
  const [fx, fy] = FOCAL[id];
  return (
    <svg
      viewBox="0 0 320 180"
      className={cn("h-auto w-full overflow-visible", play && "lm-play", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <ellipse cx="160" cy="96" rx="150" ry="74" fill={A1} opacity="0.55" />
      {DRAWINGS[id]()}
      {complete && (
        <g>
          <circle className="lm-glow" cx={fx} cy={fy} r={34} fill={A2} style={at(1.6, 1.6)} />
          <Check cx={fx} cy={fy} delay={1.5} size={1.1} />
        </g>
      )}
    </svg>
  );
}

const DRAWINGS: Record<MotifId, () => React.ReactNode> = {
  horizon: () => (
    <g>
      <Draw d="M24 128h272" delay={0} dur={1} stroke={P} width={2} />
      <Draw d="M196 128a40 40 0 0 1 80 0" delay={0.4} dur={1.1} stroke={A2} width={3} />
      <Draw d="M40 160c40-6 60-22 92-30s56-24 104-60" delay={0.7} dur={1.4} width={3} />
      {[64, 100, 136, 172].map((x, i) => (
        <circle key={x} className="lm-pop" cx={x} cy={166} r={3} fill={P2} style={at(0.3 + i * 0.12)} />
      ))}
      <Node cx={236} cy={70} r={7} delay={1.9} />
    </g>
  ),
  connected: () => (
    <g>
      {[
        [64, 44],
        [256, 44],
        [64, 136],
        [256, 136],
      ].map(([x, y], i) => (
        <g key={i}>
          <Draw d={`M160 90L${x} ${y}`} delay={0.6 + i * 0.18} dur={0.7} stroke={A2} width={2} />
          <Node cx={x} cy={y} r={9} delay={1 + i * 0.18} />
        </g>
      ))}
      <Card x={122} y={66} w={76} h={48} delay={0.1} r={12} />
      <Bar x={134} y={82} w={40} delay={0.4} stroke={A} />
      <Bar x={134} y={96} w={52} delay={0.5} />
    </g>
  ),
  attention: () => (
    <g>
      {[
        [56, 42, "-40px", "-30px"],
        [260, 40, "40px", "-30px"],
        [44, 132, "-46px", "26px"],
        [274, 138, "44px", "30px"],
        [110, 24, "-10px", "-36px"],
        [214, 160, "16px", "34px"],
      ].map(([x, y, dx, dy], i) => (
        <rect key={i} className="lm-scatter" x={Number(x) - 14} y={Number(y) - 6} width={28} height={12} rx={6} fill={P} style={{ ...at(0.5 + i * 0.12, 1.3), ["--x" as string]: dx, ["--y" as string]: dy }} />
      ))}
      <circle cx="160" cy="90" r="46" stroke={P} strokeWidth={6} fill="none" />
      <Draw d="M160 44a46 46 0 1 1 -0.1 0" delay={1.2} dur={1.6} width={6} />
      <Node cx={160} cy={90} r={8} delay={1.8} />
    </g>
  ),
  words: () => (
    <g>
      <Card x={30} y={50} w={130} h={74} delay={0} r={16} />
      <path className="lm-rise" d="M52 124l-8 16 22-16" fill={CARD} stroke={LINE} strokeWidth={1.5} style={at(0)} />
      {[66, 82, 98].map((y, i) => (
        <rect key={y} className="lm-gather" x={46} y={y - 4} width={[96, 80, 60][i]} height={8} rx={4} fill={i === 0 ? A2 : P} style={{ ...at(1.1 + i * 0.1, 0.8), ["--x" as string]: "150px", ["--y" as string]: `${[-24, 0, 24][i]}px` }} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} className="lm-pop" x={60 + i * 12} y={144 - [8, 16, 22, 12, 6][i]} width={6} height={[8, 16, 22, 12, 6][i] * 2} rx={3} fill={A2} style={at(0.2 + i * 0.08)} />
      ))}
      <Card x={196} y={52} w={104} h={34} delay={1.5} />
      <Card x={196} y={96} w={104} h={34} delay={1.7} />
      <Bar x={208} y={69} w={54} delay={1.8} stroke={A} />
      <Bar x={208} y={113} w={42} delay={2} stroke={A} />
    </g>
  ),
  days: () => (
    <g>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} className="lm-pop" x={24 + i * 34} y={106} width={26} height={26} rx={7} fill={[1, 2, 4, 5].includes(i) ? A2 : "none"} stroke={i === 6 ? A : P} strokeWidth={2} style={at(0.1 + i * 0.1)} />
      ))}
      <Draw d="M269 106c0-18 0-26-11-36" delay={0.9} dur={0.6} stroke={A2} width={2} />
      <Card x={206} y={26} w={96} h={60} delay={1.1} />
      <Bar x={218} y={44} w={52} delay={1.3} stroke={A} />
      <Bar x={218} y={58} w={70} delay={1.4} />
      <Bar x={218} y={70} w={44} delay={1.5} />
    </g>
  ),
  target: () => (
    <g>
      {[30, 21, 12].map((r, i) => (
        <circle key={r} className="lm-pop" cx={252} cy={66} r={r} fill="none" stroke={i === 2 ? A : A2} strokeWidth={i === 2 ? 4 : 3} style={at(0.1 + i * 0.15)} />
      ))}
      <Draw d="M36 150c38 0 52-14 76-26s48-6 70-24 38-24 52-28" delay={0.6} dur={1.4} width={3} dash="0.02 0.035" />
      {[
        [70, 147],
        [128, 121],
        [182, 100],
      ].map(([x, y], i) => (
        <Node key={i} cx={x} cy={y} r={6} delay={0.9 + i * 0.3} ring={i === 0} />
      ))}
      <path className="lm-pop" d="M64 147v-26l20 7-20 7" fill={A} style={at(1.6)} />
    </g>
  ),
  rhythm: () => (
    <g>
      {Array.from({ length: 14 }, (_, i) => {
        const col = i % 7;
        const row = Math.floor(i / 7);
        const x = 40 + col * 36;
        const y = 54 + row * 40;
        const kind = i === 6 || i === 13 ? "rest" : i === 9 ? "pause" : i === 3 ? "partly" : "kept";
        return (
          <g key={i} className="lm-pop" style={at(0.1 + i * 0.07)}>
            <rect x={x} y={y} width={28} height={28} rx={8} fill={kind === "kept" ? A : kind === "partly" ? A2 : "none"} stroke={kind === "kept" ? A : P} strokeWidth={2} />
            {kind === "rest" && <path d={`M${x + 9} ${y + 14}h10`} stroke={P2} strokeWidth={2.5} strokeLinecap="round" />}
            {kind === "pause" && <path d={`M${x + 11} ${y + 9}v10M${x + 17} ${y + 9}v10`} stroke={P2} strokeWidth={2.5} strokeLinecap="round" />}
          </g>
        );
      })}
      <Draw d="M40 150c30-10 60 10 90 0s60-10 90 0 30 4 44 0" delay={1.3} dur={1.2} stroke={A2} width={3} />
    </g>
  ),
  path: () => (
    <g>
      <Draw d="M30 156c40-4 58-30 92-36s52 10 76-12 28-50 64-62" delay={0.2} dur={1.6} stroke={P} width={8} />
      <Draw d="M30 156c40-4 58-30 92-36s52 10 76-12 28-50 64-62" delay={0.4} dur={1.8} width={3} />
      {[
        [30, 156],
        [122, 120],
        [198, 108],
      ].map(([x, y], i) => (
        <Node key={i} cx={x} cy={y} r={7} delay={0.6 + i * 0.45} ring={i > 0} />
      ))}
      <path className="lm-pop" d="M262 46v-30l24 9-24 9" fill={A} style={at(2)} />
      <circle className="lm-pop" cx={262} cy={46} r={6} fill={A} style={at(2)} />
    </g>
  ),
  layers: () => (
    <g>
      {[
        [44, 0.82],
        [76, 0.55],
        [108, 0.68],
        [140, 0.3],
      ].map(([y, f], i) => (
        <g key={i}>
          <rect className="lm-rise" x={40} y={y - 9} width={240} height={18} rx={9} fill={P} opacity={0.5} style={at(i * 0.1)} />
          <Draw d={`M49 ${y}h${(240 - 18) * f}`} delay={0.5 + i * 0.18} dur={0.9} width={12} stroke={i === 0 ? A : A2} />
        </g>
      ))}
    </g>
  ),
  memory: () => (
    <g>
      <Draw d="M24 128h276" delay={0} dur={1} stroke={P} width={2} />
      {[
        [40, "1"],
        [70, "3"],
        [112, "7"],
        [168, "14"],
        [232, "30"],
        [292, "60"],
      ].map(([x, l], i) => (
        <g key={x} className="lm-fade" style={at(0.2 + i * 0.08)}>
          <path d={`M${x} 122v12`} stroke={P2} strokeWidth={2} strokeLinecap="round" />
          <text x={Number(x)} y={152} textAnchor="middle" fontSize="11" fontWeight={600} fill={P2}>
            {l}
          </text>
        </g>
      ))}
      <Draw d="M40 122c4-26 26-26 30 0" delay={0.8} dur={0.5} stroke={A2} width={2.5} />
      <Draw d="M70 122c6-34 36-34 42 0" delay={1.2} dur={0.55} stroke={A2} width={2.5} />
      <Draw d="M112 122c8-46 48-46 56 0" delay={1.6} dur={0.6} width={3} />
      <Node cx={168} cy={122} r={7} delay={2.1} />
    </g>
  ),
  pulse: () => (
    <g>
      <Draw d="M24 100h70l14-30 18 60 16-44 12 14h142" delay={0.2} dur={1.8} width={3} />
      <circle className="lm-glow" cx={252} cy={64} r={30} fill={A1} style={at(1.6, 1.6)} />
      <path className="lm-pop" d="M252 76c-14-9-20-16-20-23a9 9 0 0 1 17-4l3 4 3-4a9 9 0 0 1 17 4c0 7-6 14-20 23z" fill={A} style={at(1.4)} />
    </g>
  ),
  night: () => (
    <g>
      {[
        [80, 40],
        [120, 26],
        [168, 46],
        [60, 74],
      ].map(([x, y], i) => (
        <circle key={i} className="lm-pop" cx={x} cy={y} r={2.5} fill={P2} style={at(0.1 + i * 0.1)} />
      ))}
      <path className="lm-pop" d="M64 128a24 24 0 1 1 22-34 18 18 0 1 0 0 30 24 24 0 0 1-22 4z" fill={A2} style={at(0.2)} />
      <Draw d="M74 128c40-80 140-96 188-70" delay={0.6} dur={1.6} width={3} dash="0.03 0.03" />
      <Draw d="M24 140h272" delay={0} dur={1} stroke={P} width={2} />
      <circle className="lm-pop" cx={262} cy={58} r={14} fill={A} style={at(1.9)} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
        <path key={deg} className="lm-fade" d="M262 34v-7" transform={`rotate(${deg} 262 58)`} stroke={A} strokeWidth={2.5} strokeLinecap="round" style={at(2 + i * 0.03)} />
      ))}
    </g>
  ),
  insight: () => (
    <g>
      {[
        [56, 50, "-6px", "20px"],
        [96, 40, "8px", "30px"],
        [140, 56, "-4px", "18px"],
        [70, 82, "10px", "8px"],
      ].map(([x, y, dx, dy], i) => (
        <text key={i} className="lm-gather" x={Number(x)} y={Number(y)} fontSize="16" fontWeight={700} fill={P2} style={{ ...at(0.4 + i * 0.1, 0.9), ["--x" as string]: dx, ["--y" as string]: dy }}>
          {["+108", "−18", "82", "54"][i]}
        </text>
      ))}
      <Draw d="M40 150h240" delay={0} dur={0.8} stroke={P} width={2} />
      {[
        [64, 50],
        [104, 70],
        [144, 58],
        [184, 84],
        [224, 96],
      ].map(([x, h], i) => (
        <rect key={x} className="lm-rise" x={x} y={150 - h} width={24} height={h} rx={6} fill={i === 4 ? A : A2} style={at(1.1 + i * 0.12)} />
      ))}
      <Draw d="M66 104c40-6 80-30 120-38s40-8 64-20" delay={1.8} dur={0.9} width={2.5} />
    </g>
  ),
  news: () => (
    <g>
      <Card x={44} y={30} w={190} h={124} delay={0} r={12} />
      <Bar x={60} y={52} w={120} delay={0.3} stroke={P2} width={8} />
      <Draw d="M58 80h150" delay={0.8} dur={0.7} stroke={A2} width={12} />
      <Bar x={60} y={80} w={140} delay={0.5} />
      <Bar x={60} y={96} w={150} delay={0.55} />
      <Bar x={60} y={112} w={110} delay={0.6} />
      {[
        [226, 108, 56],
        [214, 134, 66],
      ].map(([x, y, w], i) => (
        <g key={i} className="lm-pop" style={at(1.3 + i * 0.15)}>
          <rect x={x} y={y} width={w} height={20} rx={10} fill={A} />
          <circle cx={x + 11} cy={y + 10} r={3} fill="rgb(var(--accent-fg))" />
        </g>
      ))}
    </g>
  ),
  books: () => (
    <g>
      <path className="lm-rise" d="M160 46c-26-14-62-14-92-4v92c30-10 66-10 92 4z" fill={CARD} stroke={LINE} strokeWidth={1.5} style={at(0)} />
      <path className="lm-rise" d="M160 46c26-14 62-14 92-4v92c-30-10-66-10-92 4z" fill={CARD} stroke={LINE} strokeWidth={1.5} style={at(0.1)} />
      {[66, 80, 94, 108].map((y, i) => (
        <Bar key={y} x={82} y={y} w={60} delay={0.3 + i * 0.08} width={3} />
      ))}
      {[66, 80, 94].map((y, i) => (
        <Bar key={y} x={176} y={y} w={60} delay={0.5 + i * 0.08} width={3} />
      ))}
      <rect x={68} y={148} width={184} height={8} rx={4} fill={P} opacity={0.5} />
      <Draw d="M72 152h66" delay={1} dur={0.9} width={8} />
    </g>
  ),
  lesson: () => (
    <g>
      <circle cx={130} cy={90} r={36} fill="none" stroke={P} strokeWidth={3} />
      <g className="lm-scatter" style={{ ...at(0.9, 0.8), ["--x" as string]: "-10px", ["--y" as string]: "0px" }}>
        <path d="M116 76l28 28M144 76l-28 28" stroke={P2} strokeWidth={5} strokeLinecap="round" />
      </g>
      <Draw d="M130 54a36 36 0 1 1 -0.1 0" delay={1} dur={1} width={3.5} />
      <Draw d="M116 92l10 10 20-22" delay={1.5} dur={0.5} width={5} />
      <path className="lm-pop" d="M232 70a20 20 0 1 0-28 18v10h16V88a20 20 0 0 0 12-18z" fill={A2} style={at(1.7)} />
      <Draw d="M212 108h16" delay={1.9} dur={0.3} width={3} />
    </g>
  ),
  page: () => (
    <g>
      <Card x={84} y={22} w={152} h={136} delay={0} r={14} />
      {[48, 64, 80, 96, 112].map((y, i) => (
        <Draw key={y} d={`M104 ${y}h${[96, 104, 84, 100, 58][i]}`} delay={0.4 + i * 0.32} dur={0.6} stroke={i === 0 ? A2 : P} width={3} />
      ))}
      <path className="lm-pop" d="M236 112l-26 26-6 2 2-6 26-26z" fill={A} style={at(2)} />
    </g>
  ),
  reflect: () => (
    <g>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} className="lm-rise" x={44 + i * 32} y={150 - [40, 56, 34, 62, 48, 70, 76][i]} width={20} height={[40, 56, 34, 62, 48, 70, 76][i]} rx={6} fill={i >= 5 ? A2 : P} style={at(0.1 + i * 0.08)} />
      ))}
      <Draw d="M46 104c50-4 90-16 130-30s50-20 82-30" delay={1} dur={1.1} width={3} />
      <path className="lm-pop" d="M258 44l-12-2 6 11z" fill={A} style={at(2)} />
    </g>
  ),
  evidence: () => (
    <g>
      {[60, 90, 120].map((y, i) => (
        <g key={y}>
          <Card x={30} y={y - 12} w={92} h={24} delay={0.1 + i * 0.12} r={8} />
          <Bar x={42} y={y} w={[56, 40, 64][i]} delay={0.3 + i * 0.12} width={3} />
          <Draw d={`M122 ${y}C160 ${y} 160 92 196 92`} delay={0.8 + i * 0.15} dur={0.6} stroke={A2} width={2} />
        </g>
      ))}
      <Card x={196} y={64} w={104} h={56} delay={1.2} r={12} />
      <Bar x={208} y={82} w={60} delay={1.5} stroke={A} />
      <Bar x={208} y={98} w={76} delay={1.6} />
      <path className="lm-pop" d="M184 38l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill={A} style={at(0.4)} />
    </g>
  ),
  web: () => {
    const nodes: [number, number][] = [
      [160, 90],
      [70, 46],
      [64, 132],
      [250, 44],
      [258, 134],
      [160, 24],
    ];
    return (
      <g>
        {[
          [0, 1],
          [0, 2],
          [0, 3],
          [0, 4],
          [1, 5],
          [3, 5],
          [2, 4],
        ].map(([a, b], i) => (
          <Draw key={i} d={`M${nodes[a][0]} ${nodes[a][1]}L${nodes[b][0]} ${nodes[b][1]}`} delay={0.5 + i * 0.14} dur={0.6} stroke={i === 6 ? A : A2} width={i === 6 ? 3 : 2} />
        ))}
        {nodes.map(([x, y], i) => (
          <Node key={i} cx={x} cy={y} r={i === 0 ? 11 : 7} delay={0.1 + i * 0.08} ring={i === 0} fill={i === 0 ? A : A2} />
        ))}
      </g>
    );
  },
  message: () => (
    <g>
      <Card x={40} y={56} w={150} h={84} delay={0} r={18} />
      <path className="lm-rise" d="M70 140l-10 18 26-18" fill={CARD} stroke={LINE} strokeWidth={1.5} style={at(0)} />
      <Bar x={60} y={82} w={100} delay={0.3} stroke={A2} />
      <Bar x={60} y={98} w={110} delay={0.4} />
      <Bar x={60} y={114} w={74} delay={0.5} />
      <Draw d="M190 96c30-6 46-24 66-40" delay={1} dur={0.8} stroke={A2} width={2} dash="0.04 0.04" />
      <path className="lm-pop" d="M286 36l-46 16 18 6 6 18z" fill={A} style={at(1.6)} />
    </g>
  ),
  stars: () => (
    <g>
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          className="lm-pop"
          transform={`translate(${72 + i * 44} 62)`}
          d="M0-16l4.7 9.5 10.5 1.5-7.6 7.4 1.8 10.4L0 7.9l-9.4 4.9 1.8-10.4-7.6-7.4 10.5-1.5z"
          fill={i < 4 ? A : A2}
          style={at(0.2 + i * 0.15)}
        />
      ))}
      <Card x={70} y={104} w={180} h={50} delay={1} r={12} />
      <Bar x={86} y={122} w={120} delay={1.3} stroke={A2} />
      <Bar x={86} y={137} w={90} delay={1.4} />
    </g>
  ),
};
