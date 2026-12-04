import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, invLerp, lerp } from "../lib/anim";
import { FONT } from "../lib/palette";
import { Plate } from "../components/plate";
import { Glow } from "../components/light";
import { Mark, Wordmark } from "../components/mark";
import { Super, words } from "../components/type";

/**
 * 01:50 THE FINAL STATEMENT. The glass mark on the porcelain stage again,
 * now resolved: the name, the promise, the address and the call to action,
 * held long enough to read on a phone.
 */
export const S12: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const inn = EASE.inOut(invLerp(109.4, 110.3, t));
  const settle = EASE.cine(invLerp(109.4, 117.5, t));
  const cta = EASE.out(invLerp(CUE.cta, CUE.cta + 0.8, t));
  const lift = EASE.inOut(invLerp(110.9, 111.75, t));
  return (
    <AbsoluteFill style={{ background: "#F5F0EE", opacity: inn }}>
      <Plate name="studio/mark_end" scale={lerp(1.08, 1.0, settle)} y={lerp(40, 0, lift)} exposure={1.12} />
      <Glow x={960} y={300} r={760} color="rgba(255,255,255,0.7)" />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(246,241,239,0) 46%, rgba(246,241,239,0.88) 66%, #F6F1EF 100%)" }} />
      <Glow x={960} y={110} r={120} color="rgba(214,39,64,0.35)" opacity={0.5 + 0.5 * Math.sin(t * 1.4) * 0.3} blend="multiply" />
      {/* The name. */}
      <div style={{ position: "absolute", left: 0, right: 0, top: lerp(780, 560, lift), display: "flex", justifyContent: "center", alignItems: "center", gap: 26 }}>
        <Mark size={lerp(0, 78, EASE.out(invLerp(110.2, 110.9, t)))} ink="#1C1417" />
        <Wordmark size={lerp(96, 84, lift)} p={invLerp(110.25, 111.3, t)} color="#1C1417" />
      </div>
      <Super t={t} at={CUE.ambition} lines={[words("You bring the *ambition*.")]} size={50} weight={300} color="#2A1D21" style={{ left: 0, right: 0, top: 700 }} />
      <Super t={t} at={CUE.system} lines={[words("We bring the *system*.")]} size={50} weight={300} color="#2A1D21" style={{ left: 0, right: 0, top: 770 }} />
      {/* The address and the call to action. */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 880, display: "flex", justifyContent: "center", gap: 22, alignItems: "center", opacity: cta, transform: `translateY(${(1 - cta) * 16}px)` }}>
        <div style={{ fontFamily: FONT.sans, fontWeight: 500, fontSize: 40, letterSpacing: "0.01em", color: "#1C1417" }}>itsdoordie.site</div>
        <div style={{ padding: "14px 30px", borderRadius: 999, background: "#D62740", color: "#fff", fontFamily: FONT.sans, fontWeight: 600, fontSize: 30, boxShadow: "0 14px 34px rgba(214,39,64,0.35), inset 0 1px 0 rgba(255,255,255,0.35)" }}>Start for free</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 34, textAlign: "center", fontFamily: FONT.sans, fontSize: 16, color: "rgba(60,30,40,0.55)", opacity: EASE.out(invLerp(CUE.cta + 0.6, CUE.cta + 1.3, t)) }}>
        Echo and Focus Mode are rolling out and may not be on every account yet; both can be tried in the interactive demo. Shown with a made-up demonstration account.
      </div>
      <AbsoluteFill style={{ background: "#FFFFFF", opacity: 0.0 * clamp(t) }} />
    </AbsoluteFill>
  );
};
