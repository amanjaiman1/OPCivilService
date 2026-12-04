import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, invLerp, lerp } from "../lib/anim";
import { Plate } from "../components/plate";
import { Panel } from "../components/panel";
import { Glow } from "../components/light";
import { Mark, Wordmark } from "../components/mark";
import { Eyebrow, Super, words } from "../components/type";
import { take } from "../components/media";

/**
 * 00:19 THE GRAND REVELATION. Out of the white, the DoOrDie mark in optical
 * glass on the porcelain stage (scripts/blender/studio.py): light draws the
 * ring, the crimson node ignites, the name arrives. Then the real Home
 * screen (Crimson Liquid Glass) rises into the space and builds itself.
 */

// Where the ring sits in the mark plate (studio.py's camera): centre and radius in composition px.
const RING = { x: 960, y: 418, r: 298 };

export const S03: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const ringDraw = EASE.inOut(invLerp(CUE.markRing, CUE.markNode + 0.1, t));
  const node = EASE.out(invLerp(CUE.markNode, CUE.markNode + 0.6, t));
  const glass = EASE.inOut(invLerp(CUE.markRing + 0.25, CUE.markNode + 0.5, t));
  const settle = EASE.cine(invLerp(CUE.flood, CUE.dashboardRise + 0.6, t));
  const toSpace = EASE.inOut(invLerp(CUE.dashboardRise - 0.3, CUE.dashboardRise + 0.7, t));
  const rise = EASE.cine(invLerp(CUE.dashboardRise, CUE.dashboardRise + 1.4, t));
  const dashFrame = Math.max(0, (t - CUE.dashboardRise - 0.15) * FPS);
  const dash = take("C-dashboard-build");
  const hold = invLerp(CUE.dashboardRise + 1.4, 27.8, t);
  const fromWhite = 1 - EASE.inOut(invLerp(CUE.flood + 0.15, CUE.flood + 0.9, t));

  return (
    <AbsoluteFill style={{ background: "#F6F1EF" }}>
      {/* The glass mark on its stage; it softens into the space the product rises into. */}
      <Plate name="studio/mark_full" scale={lerp(1.08, 1.0, settle) * lerp(1, 1.12, toSpace)} y={lerp(0, -40, toSpace)} soft={toSpace * 0.9} exposure={lerp(1, 1.04, toSpace)}>
        {/* Light draws the ring before the glass is fully there. */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            WebkitMaskImage: `conic-gradient(from 0deg at ${(RING.x / 1920) * 100}% ${(RING.y / 1080) * 100}%, #000 ${ringDraw * 360}deg, transparent ${ringDraw * 360 + 0.5}deg)`,
            maskImage: `conic-gradient(from 0deg at ${(RING.x / 1920) * 100}% ${(RING.y / 1080) * 100}%, #000 ${ringDraw * 360}deg, transparent ${ringDraw * 360 + 0.5}deg)`,
          }}
        />
      </Plate>
      {/* Until the glass is there, the porcelain covers it; the ring's line of light leads. */}
      <AbsoluteFill style={{ background: "#F6F1EF", opacity: 1 - glass }} />
      <Mark size={RING.r * 2 * (40 / 25)} draw={ringDraw} ink="#D62740" accent="#FF667D" style={{ position: "absolute", left: RING.x - RING.r * 1.6, top: RING.y - RING.r * 1.6, opacity: (1 - glass) * 0.55 }} />
      <Glow x={RING.x} y={RING.y - RING.r} r={170 * node} color="rgba(214,39,64,0.55)" opacity={node * (1 - toSpace)} blend="multiply" />
      <Glow x={RING.x} y={RING.y - RING.r} r={90 * node} color="rgba(255,120,140,0.9)" opacity={node * (1 - toSpace) * 0.8} />

      {/* The name, on the porcelain floor beneath the mark. */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 800, display: "flex", justifyContent: "center", opacity: 1 - toSpace }}>
        <Wordmark size={92} p={invLerp(19.75, 21.0, t)} color="#1C1417" />
      </div>
      <Eyebrow t={t} at={19.55} out={CUE.dashboardRise} text="Introducing" color="rgba(60,40,46,0.62)" size={19} style={{ left: 0, right: 0, top: 764, textAlign: "center" }} />

      {/* The real Home screen rises into the porcelain space and builds itself. */}
      {t > CUE.dashboardRise - 0.1 && (
        <Panel
          name="C-dashboard-build"
          frame={Math.min(dash.frames - 1, dashFrame)}
          x={lerp(250, 210, hold)}
          y={lerp(1180, 268, rise)}
          width={1500}
          rotX={lerp(16, 3, rise)}
          rotY={lerp(0, -2.5, hold)}
          scale={lerp(0.95, 1.0, rise) * lerp(1, 1.035, EASE.inOut(hold))}
          radius={28}
          shadow={rise}
        />
      )}
      {t > CUE.dashboardRise && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 70, display: "flex", justifyContent: "center", alignItems: "center", gap: 22, opacity: EASE.out(invLerp(CUE.dashboardRise + 0.2, CUE.dashboardRise + 0.9, t)) * (1 - EASE.inOut(invLerp(27.2, 27.75, t))) }}>
          <Mark size={58} ink="#1C1417" />
          <Wordmark size={40} color="#1C1417" />
        </div>
      )}
      <Super t={t} at={22.55} out={27.6} lines={[words("Your civil services preparation, *connected*.")]} size={50} weight={300} color="#2A1D21" style={{ left: 0, right: 0, top: 160 }} />
      <AbsoluteFill style={{ background: "#FFFAF8", opacity: fromWhite }} />
    </AbsoluteFill>
  );
};
