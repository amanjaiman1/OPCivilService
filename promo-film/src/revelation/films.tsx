/*
 * PROJECT REVELATION — the DoOrDie 2.0 deliverables.
 *
 *   RevelationHero        the film, 171.8 s (version 2, on main after PRs #104–#112), at 1920 × 1080
 *   Revelation30          a 30 s commercial edited from the film's moments, with its own end card
 *   RevelationVertical15  a 15 s teaser composed for 9:16 (1080 × 1920)
 *   RevelationThumbnail   thumbnails A (primary), B and C, for owner review
 *   RevelationCover       the website poster: the end card without its call to action
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Phone } from "../components/kit";
import { EASE, lerp, ramp } from "../lib/anim";
import { CRIMSON, LILAC, PAPER_INK, VIOLET } from "./look";
import { Aura, around, Desk, Floor, Ink, INK_GRADIENT, Iris, Line, Mark, Obsidian, Place, Shot, Slab, Stage3, VIOLET_GRADIENT, Wordmark2 } from "./kit";
import { EndCard, HERO_END, HeroFrame } from "./scenes";

export const REVELATION_FRAMES = 5154;
export const R30_FRAMES = 900;
export const V15_FRAMES = 450;

export const RevelationHero: React.FC = () => {
  const f = useCurrentFrame();
  return <HeroFrame f={f} />;
};

/* ── the 30-second commercial ─────────────────────────────────── */

/** [film from, film to, film frame it starts at]. Neighbours overlap by 6 frames and dissolve. */
export const CUT30: [number, number, number][] = [
  [0, 86, 64], // the desk: AMBITION.
  [80, 134, 246], // down onto the ringed date: DIRECTION.
  [128, 244, 312], // the ring becomes the mark, the Liquid Ripple, DoOrDie 2.0
  [238, 410, 432], // the dashboard, the countdown, YOUR ENTIRE PREPARATION. CONNECTED.
  [404, 560, 1100], // "Study 40 hours this week": typed, understood, then Finish in the Goal Studio
  [554, 610, 1476], // the Crown and its command wheel (Echo, Focus, Help, Daily Capture)
  [604, 674, 1848], // one save: what it changed. ONE ACTION. CONNECTED PROGRESS.
  [668, 744, 3256], // Mock Analytics: BEYOND THE SCORE.
];
export const END30 = { mark: 722, word: 734, ambition: 772, engineered: 796, count: 816, cta: 824, fade: 894 };

export const Revelation30: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {CUT30.map(([a, b, h], i) => {
        if (f < a || f >= b) return null;
        const o = i === 0 ? 1 : ramp(f, a, a + 6, EASE.soft);
        return (
          <AbsoluteFill key={i} style={{ opacity: o }}>
            <HeroFrame f={h + (f - a)} />
          </AbsoluteFill>
        );
      })}
      {f >= END30.mark - 8 && (
        <AbsoluteFill style={{ opacity: ramp(f, END30.mark - 8, END30.mark + 4, EASE.soft) }}>
          <Ink f={f + 3000} glow={1.1} />
          <EndCard f={f} t={END30} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

/* ── the 15-second vertical teaser ────────────────────────────── */

const VW = 1080;
const VH = 1920;
/** The hand-drawn ring in the desk's last frame, with the desk filling a 9:16 picture. */
const VRING = { x: 540, y: 960, r: 287 };
export const END15 = { mark: 306, word: 316, ambition: 342, engineered: 366, count: 384, cta: 390, fade: 444 };

export const RevelationVertical15: React.FC = () => {
  const f = useCurrentFrame();
  const desk = Math.min(299, 234 + f);
  const lit = ramp(f, 66, 78, EASE.out);
  const iris = ramp(f, 84, 120, EASE.inOut);
  const markS = lerp(1, 0.22, ramp(f, 88, 124, EASE.inOut));
  const markO = 1 - ramp(f, 110, 128, EASE.soft);
  const toLight = ramp(f, 80, 92, EASE.soft);
  const phones = ramp(f, 150, 176, EASE.inOut);
  const endO = ramp(f, END15.mark - 10, END15.mark + 4, EASE.soft);
  const mark = (tone: "dark" | "light", o: number) =>
    o <= 0 ? null : (
      <div style={{ position: "absolute", left: VRING.x - (919 * markS) / 2, top: VRING.y - (919 * markS) / 2, opacity: o * markO * lit }}>
        <Mark size={919 * markS} ring={1} inner={ramp(f, 72, 96, EASE.inOut)} stem={ramp(f, 70, 84)} node={ramp(f, 66, 80, EASE.back)} tone={tone} spin={(f - 66) * 3} />
      </div>
    );
  const screens = [
    { take: "ph-lav-dash", a: 150, b: 232, time: [[150, 0]] as [number, number][] },
    { take: "ph-crimson-scroll", a: 226, b: 286, time: [[226, 20], [286, 120]] as [number, number][] },
    { take: "ph-lav-wheel", a: 280, b: 312, time: [[280, 40]] as [number, number][] },
  ];
  return (
    <AbsoluteFill style={{ background: "#000", width: VW, height: VH }}>
      {iris < 1 && (
        <AbsoluteFill>
          <Desk f={desk} />
          <svg width={VW} height={VH} style={{ position: "absolute", inset: 0 }}>
            <circle cx={VRING.x} cy={VRING.y} r={VRING.r} fill="none" stroke={`rgba(167,139,250,${0.8 * lit})`} strokeWidth={30} style={{ filter: "blur(12px)" }} />
            <circle cx={VRING.x} cy={VRING.y} r={VRING.r} fill="none" stroke={`rgba(255,255,255,${0.9 * lit})`} strokeWidth={6} />
          </svg>
          <div style={{ position: "absolute", left: 0, right: 0, top: 380 }}>
            <Line text="Direction." f={f} at={16} out={62} size={110} weight={600} tracking={0.16} align="center" color="#2a2272" />
          </div>
        </AbsoluteFill>
      )}
      <Iris p={iris} cx={VRING.x} cy={VRING.y} r0={VRING.r} max={2000} rim="210,198,255">
        <Aura f={f} tone="lavender" />
        <Shot take="boot-lavender" f={f} time={[[84, 20], [264, 200]]} view={[[84, around(800, 420, 470, 836)], [150, around(800, 440, 520, 924)]]} width={VW} height={VH} style={{ position: "absolute", inset: 0, maskImage: "linear-gradient(to bottom, #000 0%, #000 56%, transparent 63%)", WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 56%, transparent 63%)" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 1300, display: "flex", justifyContent: "center", opacity: 1 - ramp(f, 150, 164, EASE.in) }}>
          <Wordmark2 size={120} p={ramp(f, 104, 134)} color={PAPER_INK} suffix="2.0" suffixColor={VIOLET} suffixP={ramp(f, 118, 142)} />
        </div>
        {phones > 0 && (
          <AbsoluteFill style={{ opacity: phones }}>
            <Aura f={f} tone="lavender" />
            <Floor y={88} opacity={0.12} />
            <Stage3 perspective={2600} origin="50% 52%">
              {screens.map((s) => {
                const enter = ramp(f, s.a, s.a + 16, EASE.inOut);
                const exit = ramp(f, s.b - 8, s.b + 8, EASE.inOut);
                if (f < s.a || f > s.b + 8) return null;
                return (
                  <Place key={s.take} x={lerp(700, 0, enter) + lerp(0, -700, exit)} y={90} ry={lerp(-24, 0, enter) + lerp(0, 24, exit)} z={0}>
                    <Phone height={1180} dark={s.take.includes("dark")}>
                      <Shot take={s.take} f={f} time={s.time} width={1180 * (390 / 844)} height={1180} />
                    </Phone>
                  </Place>
                );
              })}
            </Stage3>
            <div style={{ position: "absolute", left: 0, right: 0, top: 250 }}>
              <Line text="Your entire preparation." f={f} at={168} out={300} size={58} align="center" color={PAPER_INK} />
              <div style={{ height: 6 }} />
              <Line text="Connected." f={f} at={236} out={300} size={84} weight={700} align="center" gradient={INK_GRADIENT} />
            </div>
          </AbsoluteFill>
        )}
      </Iris>
      {mark("dark", 1 - toLight)}
      {mark("light", toLight)}
      {endO > 0 && (
        <AbsoluteFill style={{ opacity: endO }}>
          <Ink f={f + 3000} glow={1.1} />
          <EndCard f={f} t={END15} vertical />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

/* ── thumbnails and the poster ────────────────────────────────── */

const TitleBlock: React.FC<{ dark?: boolean; accent?: string; x?: number; y?: number }> = ({ dark = true, accent = LILAC, x = 120, y = 330 }) => (
  <div style={{ position: "absolute", left: x, top: y }}>
    <Mark size={150} tone={dark ? "dark" : "light"} />
    <div style={{ height: 26 }} />
    <Wordmark2 size={136} color={dark ? "#f7f6ff" : PAPER_INK} suffix="2.0" suffixColor={accent} />
    <div style={{ height: 30 }} />
    <div style={{ display: "flex", gap: 18 }}>
      <Line text="Your ambition." f={100} at={0} size={42} tracking={0.2} color={dark ? "#f7f6ff" : PAPER_INK} />
      <Line text="Engineered." f={100} at={0} size={42} weight={700} tracking={0.2} gradient={dark ? VIOLET_GRADIENT : INK_GRADIENT} />
    </div>
  </div>
);

export const RevelationThumbnail: React.FC<{ variant?: "A" | "B" | "C" }> = ({ variant = "A" }) => {
  if (variant === "B") {
    return (
      <AbsoluteFill>
        <Obsidian f={0} violet={1} />
        <Stage3 perspective={2200} origin="70% 50%">
          <Place x={520} y={150} z={-380} rx={8} ry={-22}>
            <Slab width={1300} height={812} radius={24} dark>
              <Shot take="heatmap-dark-build" f={0} time={129} width={1300} height={812} />
            </Slab>
          </Place>
          <Place x={420} y={-40} z={-60} rx={6} ry={-20}>
            <Slab width={1300} height={812} radius={24} dark>
              <Shot take="mocks-dark-build" f={0} time={119} width={1300} height={812} />
            </Slab>
          </Place>
        </Stage3>
        <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(2,2,3,0.94) 0%, rgba(2,2,3,0.7) 36%, rgba(2,2,3,0) 58%)" }} />
        <TitleBlock />
      </AbsoluteFill>
    );
  }
  if (variant === "C") {
    return (
      <AbsoluteFill>
        <Aura f={0} tone="crimson" strength={1.2} />
        <Stage3 perspective={2200} origin="70% 50%">
          <Place x={430} y={10} z={-260} rx={6} ry={-20}>
            <Slab width={1300} height={812} radius={24} reflect={0.14}>
              <Shot take="dash-crimson-build" f={0} time={149} width={1300} height={812} />
            </Slab>
          </Place>
          <Place x={600} y={130} z={200} ry={-14} rz={3}>
            <Phone height={620}>
              <Shot take="ph-crimson-scroll" f={0} time={40} width={620 * (390 / 844)} height={620} />
            </Phone>
          </Place>
        </Stage3>
        <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(253,248,249,0.96) 0%, rgba(253,248,249,0.75) 36%, rgba(253,248,249,0) 58%)" }} />
        <TitleBlock dark={false} accent={CRIMSON} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <Ink f={0} glow={1.3} />
      <Stage3 perspective={2200} origin="70% 50%">
        <Place x={450} y={20} z={-220} rx={7} ry={-21}>
          <Slab width={1340} height={837.5} radius={26} reflect={0.16}>
            <Shot take="dash-lav-build" f={0} time={149} width={1340} height={837.5} />
          </Slab>
        </Place>
      </Stage3>
      <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(7,6,13,0.95) 0%, rgba(7,6,13,0.72) 36%, rgba(7,6,13,0) 58%)" }} />
      <TitleBlock />
    </AbsoluteFill>
  );
};

export const RevelationCover: React.FC = () => (
  <AbsoluteFill>
    <Ink f={0} glow={1.1} />
    <EndCard f={4200} t={{ ...HERO_END, cta: 1e9, fade: undefined }} />
  </AbsoluteFill>
);
