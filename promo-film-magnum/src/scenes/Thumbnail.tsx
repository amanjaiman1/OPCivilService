import React from "react";
import { AbsoluteFill } from "remotion";
import { FONT } from "../lib/palette";
import { Plate } from "../components/plate";
import { Panel } from "../components/panel";
import { Mark, Wordmark } from "../components/mark";

/** The YouTube thumbnail: the glass ₹0, the real Echo result and three words, readable at phone size. */
export const Thumbnail: React.FC = () => (
  <AbsoluteFill style={{ background: "#F5F0EE" }}>
    <Plate name="studio/rupee_full" scale={1.25} x={420} y={70} />
    <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(246,241,239,0.98) 0%, rgba(246,241,239,0.9) 36%, rgba(246,241,239,0) 62%)" }} />
    <div style={{ position: "absolute", left: 96, top: 92, display: "flex", alignItems: "center", gap: 18 }}>
      <Mark size={84} ink="#1C1417" />
      <Wordmark size={60} color="#1C1417" />
    </div>
    <div style={{ position: "absolute", left: 96, top: 250, fontFamily: FONT.sans, fontWeight: 700, fontSize: 112, lineHeight: 1.02, letterSpacing: "-0.03em", color: "#1C1417" }}>
      Your UPSC prep,
      <br />
      <span style={{ color: "#D62740" }}>connected.</span>
    </div>
    <div style={{ position: "absolute", left: 100, top: 560, fontFamily: FONT.sans, fontWeight: 500, fontSize: 46, color: "#3A2B2F" }}>Free · no ads · no paid plan</div>
    <Panel name="C-echo-flow" frame={791} x={150} y={680} width={560} crop={{ x: 400, y: 120, w: 800, h: 420 }} radius={26} />
  </AbsoluteFill>
);
