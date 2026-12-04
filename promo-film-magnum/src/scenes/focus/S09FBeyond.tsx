import React from "react";
import { AbsoluteFill, Img, useCurrentFrame } from "remotion";
import { EASE, FPS, clamp, drift, invLerp, lerp } from "../../lib/anim";
import { FCUE, fsection } from "../../lib/focus";
import { C } from "../../lib/palette";
import { Panel } from "../../components/panel";
import { Glow } from "../../components/light";
import { Super, Eyebrow, words } from "../../components/type";
import { mark, render, take } from "../../components/media";

/**
 * Focus Edition, BEYOND THE EXAMINATION: S09 (Solace) re-timed for the
 * edition. The same light on the cream wall, My Health in Lavender and the
 * handwritten page that becomes the Personal Diary; the night's sleep (and
 * its line, "It's about taking care of yourself") gives its time to Focus
 * Mode. Times are seconds into the section (v).
 */
export const S09F: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const S = fsection("S09F");
  const len = S.to - S.from;
  const v = t - S.from;
  const P = FCUE.diary - S.from;
  const dawn = EASE.inOut(invLerp(-0.3, 0.8, v));
  const health = EASE.cine(invLerp(0.5, 1.5, v));
  const toPage = EASE.inOut(invLerp(P - 0.1, P + 0.6, v));
  const toDiary = EASE.inOut(invLerp(P + 1.4, P + 2.2, v));
  const exit = EASE.inOut(invLerp(len - 0.3, len + 0.3, v));
  const sway = drift(t, 2, 0.35);
  const diaryStart = P + 1.5 - mark("L-diary-write", "write") / FPS + 0.2;

  // Morning light arrives from the left, like a sunrise across the frame.
  const sun = EASE.inOut(invLerp(-0.5, 0.6, v));
  const wipe = `linear-gradient(100deg, #000 ${sun * 125 - 25}%, transparent ${sun * 125}%)`;
  return (
    <AbsoluteFill style={{ background: C.cream, WebkitMaskImage: sun < 1 ? wipe : undefined, maskImage: sun < 1 ? wipe : undefined }}>
      {/* The wall, the window light and the leaves. */}
      <AbsoluteFill style={{ opacity: dawn * (1 - exit) }}>
        <Img src={render("solace/wall.jpg")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: `scale(${lerp(1.04, 1.0, invLerp(0, len, v))})` }} />
        <Img src={render("solace/leaves.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.45, transform: `translate(${sway * 14}px, ${drift(t, 5, 0.3) * 8}px) rotate(${sway * 0.6}deg)`, transformOrigin: "80% 20%" }} />
        <Glow x={1500} y={420} r={900} color="rgba(255,226,176,0.45)" />
      </AbsoluteFill>
      {/* My Health, in Lavender. */}
      {toPage < 1 && (
        <AbsoluteFill style={{ opacity: (1 - toPage) * dawn }}>
          <Panel name="L-health-build" frame={Math.min(take("L-health-build").frames - 1, (v - 0.6) * FPS)} x={lerp(980, 900, health)} y={lerp(170, 140, health)} width={lerp(860, 900, health)} crop={{ x: 230, y: 40, w: 1370, h: 860 }} rotY={-6} opacity={health} />
          <Eyebrow t={v} at={1.0} out={P} text="My Health · only what you choose to track" color="rgba(70,58,110,0.7)" size={17} style={{ left: 980, top: 102 }} />
        </AbsoluteFill>
      )}
      {/* A handwritten page, then the same thoughts in the Personal Diary. */}
      {toPage > 0 && (
        <AbsoluteFill style={{ opacity: toPage * (1 - exit) }}>
          <AbsoluteFill style={{ opacity: 1 - toDiary, transform: `scale(${lerp(1.06, 1.12, invLerp(P, P + 2.2, v))}) rotate(${lerp(-2, -1, toDiary)}deg)` }}>
            <Img src={render("solace/page.jpg")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <Glow x={1300} y={300} r={900} color="rgba(255,228,180,0.5)" />
          </AbsoluteFill>
          {toDiary > 0 && (
            <Panel name="L-diary-write" frame={clamp((v - diaryStart) * FPS, 0, take("L-diary-write").frames - 1)} x={210} y={lerp(150, 120, toDiary)} width={1500} scale={lerp(1.08, 1, toDiary)} opacity={toDiary} />
          )}
          <Eyebrow t={v} at={P + 2.4} out={len} text="Private writing · not read by your reviews, the coach, your habits or reminders" color="rgba(70,58,110,0.75)" size={16} style={{ left: 0, right: 0, top: 1030, textAlign: "center" }} />
        </AbsoluteFill>
      )}
      <Super t={v} at={0.6} out={P - 0.1} lines={[words("More than preparation.")]} size={54} weight={300} color="#2B2540" style={{ left: 120, top: 200 }} align="left" />
      <Super t={v} at={1.6} out={P - 0.1} lines={[words("More than an *examination*.")]} size={54} weight={300} color="#2B2540" style={{ left: 120, top: 274 }} align="left" />
    </AbsoluteFill>
  );
};
