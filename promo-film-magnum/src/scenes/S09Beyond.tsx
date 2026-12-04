import React from "react";
import { AbsoluteFill, Img, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, drift, invLerp, lerp } from "../lib/anim";
import { C, FONT } from "../lib/palette";
import { Panel } from "../components/panel";
import { Glow } from "../components/light";
import { Super, Eyebrow, words } from "../components/type";
import { mark, render, take } from "../components/media";

/**
 * 01:06 BEYOND THE EXAMINATION (Graphical Masterpiece 07). Environment D,
 * Solace: late light on a cream wall, leaves moving in it, champagne and a
 * little lavender (the app's Lavender theme is filmed here). My Health and
 * the night's sleep as the account records them (11:03 PM to 6:17 AM, the
 * usual bedtime and wake-up the Sleep page shows), then a handwritten page
 * that becomes the Personal Diary, written in the app.
 */

export const S09: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const dawn = EASE.inOut(invLerp(65.5, 66.6, t));
  const health = EASE.cine(invLerp(66.3, 67.3, t));
  const toSleep = EASE.inOut(invLerp(CUE.sleep - 0.2, CUE.sleep + 0.5, t));
  const toPage = EASE.inOut(invLerp(CUE.diary - 0.1, CUE.diary + 0.6, t));
  const toDiary = EASE.inOut(invLerp(73.6, 74.4, t));
  const exit = EASE.inOut(invLerp(76.7, 77.3, t));
  const sway = drift(t, 2, 0.35);
  const diaryStart = 73.7 - mark("L-diary-write", "write") / FPS + 0.2;

  // The sleep arc: bedtime 11:03 PM to wake-up 6:17 AM on a 24-hour dial.
  const toAng = (h: number) => ((h / 24) * 360 - 90) * (Math.PI / 180);
  const bed = toAng(23 + 3 / 60), wake = toAng(24 + 6 + 17 / 60);
  const arcP = EASE.inOut(invLerp(CUE.sleep + 0.2, CUE.sleep + 1.4, t));
  const a1 = bed + (wake - bed) * arcP;
  const R = 230, cx = 520, cy = 560;
  const pt = (a: number, r = R) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

  // Morning light arrives from the left, like a sunrise across the frame.
  const sun = EASE.inOut(invLerp(65.3, 66.4, t));
  const wipe = `linear-gradient(100deg, #000 ${sun * 125 - 25}%, transparent ${sun * 125}%)`;
  return (
    <AbsoluteFill style={{ background: C.cream, WebkitMaskImage: sun < 1 ? wipe : undefined, maskImage: sun < 1 ? wipe : undefined }}>
      {/* The wall, the window light and the leaves. */}
      <AbsoluteFill style={{ opacity: dawn * (1 - exit) }}>
        <Img src={render("solace/wall.jpg")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: `scale(${lerp(1.04, 1.0, invLerp(65.8, 77, t))})` }} />
        <Img src={render("solace/leaves.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.45, transform: `translate(${sway * 14}px, ${drift(t, 5, 0.3) * 8}px) rotate(${sway * 0.6}deg)`, transformOrigin: "80% 20%" }} />
        <Glow x={1500} y={420} r={900} color="rgba(255,226,176,0.45)" />
      </AbsoluteFill>
      {/* My Health, in Lavender. */}
      {toPage < 1 && (
        <AbsoluteFill style={{ opacity: (1 - toPage) * dawn }}>
          <Panel name="L-health-build" frame={Math.min(take("L-health-build").frames - 1, (t - 66.4) * FPS)} x={lerp(980, 900, health)} y={lerp(170, 140, health)} width={lerp(860, 900, health)} crop={{ x: 230, y: 40, w: 1370, h: 860 }} rotY={-6} opacity={health * (1 - toSleep)} />
          <Panel name="L-sleep-build" frame={Math.min(take("L-sleep-build").frames - 1, (t - CUE.sleep) * FPS)} x={lerp(1000, 900, toSleep)} y={140} width={900} crop={{ x: 230, y: 40, w: 1370, h: 860 }} rotY={-6} opacity={toSleep} />
          {/* The night, drawn as the Sleep page measures it. */}
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: toSleep }}>
            <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(108,92,231,0.16)" strokeWidth={22} />
            {arcP > 0.01 && <path d={`M${pt(bed).join(",")} A${R},${R} 0 ${a1 - bed > Math.PI ? 1 : 0} 1 ${pt(a1).join(",")}`} fill="none" stroke="#B9AEF5" strokeWidth={22} strokeLinecap="round" />}
            {arcP > 0.01 && <path d={`M${pt(bed).join(",")} A${R},${R} 0 ${a1 - bed > Math.PI ? 1 : 0} 1 ${pt(a1).join(",")}`} fill="none" stroke="#6C5CE7" strokeWidth={6} strokeLinecap="round" />}
            {[0, 6, 12, 18].map((h) => {
              const [x, y] = pt(toAng(h), R + 48);
              return (
                <text key={h} x={x} y={y + 7} textAnchor="middle" fontFamily="Poppins" fontSize={18} fill="#8A7FA6">
                  {h === 0 ? "midnight" : h === 12 ? "noon" : `${h}:00`}
                </text>
              );
            })}
          </svg>
          <div style={{ position: "absolute", left: cx - 200, top: cy - 64, width: 400, textAlign: "center", fontFamily: FONT.sans, opacity: toSleep }}>
            <div style={{ fontSize: 16, letterSpacing: "0.26em", color: "#7B6FC2", fontWeight: 600 }}>LAST 7 NIGHTS</div>
            <div style={{ fontSize: 64, fontWeight: 300, color: "#2B2540" }}>7h 17m</div>
            <div style={{ fontSize: 18, color: "#6E6585" }}>usually 11:03 PM → 6:17 AM</div>
          </div>
          <Eyebrow t={t} at={66.8} out={CUE.sleep} text="My Health · only what you choose to track" color="rgba(70,58,110,0.7)" size={17} style={{ left: 980, top: 102 }} />
        </AbsoluteFill>
      )}
      {/* A handwritten page, then the same thoughts in the Personal Diary. */}
      {toPage > 0 && (
        <AbsoluteFill style={{ opacity: toPage * (1 - exit) }}>
          <AbsoluteFill style={{ opacity: 1 - toDiary, transform: `scale(${lerp(1.06, 1.12, invLerp(CUE.diary, 74.4, t))}) rotate(${lerp(-2, -1, toDiary)}deg)` }}>
            <Img src={render("solace/page.jpg")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <Glow x={1300} y={300} r={900} color="rgba(255,228,180,0.5)" />
          </AbsoluteFill>
          {toDiary > 0 && (
            <Panel name="L-diary-write" frame={clamp((t - diaryStart) * FPS, 0, take("L-diary-write").frames - 1)} x={210} y={lerp(150, 120, toDiary)} width={1500} scale={lerp(1.08, 1, toDiary)} opacity={toDiary} />
          )}
          <Eyebrow t={t} at={74.6} out={77.0} text="Private writing · not read by your reviews, the coach, your habits or reminders" color="rgba(70,58,110,0.75)" size={16} style={{ left: 0, right: 0, top: 1030, textAlign: "center" }} />
        </AbsoluteFill>
      )}
      <Super t={t} at={66.4} out={CUE.sleep - 0.1} lines={[words("More than preparation.")]} size={54} weight={300} color="#2B2540" style={{ left: 120, top: 200 }} align="left" />
      <Super t={t} at={67.4} out={CUE.sleep - 0.1} lines={[words("More than an *examination*.")]} size={54} weight={300} color="#2B2540" style={{ left: 120, top: 274 }} align="left" />
    </AbsoluteFill>
  );
};
