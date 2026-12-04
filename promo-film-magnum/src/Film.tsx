import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { FPS, section } from "./lib/anim";
import { S01 } from "./scenes/S01Journey";
import { S02 } from "./scenes/S02Problem";
import { S03 } from "./scenes/S03Reveal";
import { S04 } from "./scenes/S04Ambition";
import { S05 } from "./scenes/S05Ecosystem";
import { S06 } from "./scenes/S06Knowledge";
import { S07 } from "./scenes/S07Intelligence";
import { S08 } from "./scenes/S08Discipline";
import { S09 } from "./scenes/S09Beyond";
import { S10 } from "./scenes/S10Echo";
import { S11 } from "./scenes/S11Price";
import { S12 } from "./scenes/S12Final";

/** Each scene runs a little before and after its section, so transitions can overlap. Later scenes draw on top. */
const SCENES: { id: string; C: React.FC<{ t0: number }>; pre: number; post: number; fade?: boolean }[] = [
  { id: "S01", C: S01, pre: 0, post: 0 },
  { id: "S02", C: S02, pre: 0.6, post: 0.5 },
  { id: "S03", C: S03, pre: 0.4, post: 0.6 },
  { id: "S04", C: S04, pre: 0.2, post: 0.5 },
  { id: "S05", C: S05, pre: 0.3, post: 0.5 },
  { id: "S06", C: S06, pre: 0.3, post: 0.5 },
  { id: "S07", C: S07, pre: 0.3, post: 0.4 },
  { id: "S08", C: S08, pre: 0.3, post: 0.5 },
  { id: "S09", C: S09, pre: 0.5, post: 0.5, fade: false },
  { id: "S10", C: S10, pre: 0.3, post: 0.5 },
  { id: "S11", C: S11, pre: 0.2, post: 0.6 },
  { id: "S12", C: S12, pre: 0.4, post: 0 },
];

const FadeIn: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const f = useCurrentFrame();
  const p = frames <= 0 ? 1 : Math.min(1, f / frames);
  const e = p * p * (3 - 2 * p);
  return <AbsoluteFill style={{ opacity: e }}>{children}</AbsoluteFill>;
};

export const Film: React.FC = () => (
  <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
    {SCENES.map(({ id, C, pre, post, fade }) => {
      const s = section(id);
      const from = Math.max(0, Math.round((s.from - pre) * FPS));
      const to = Math.min(7200, Math.round((s.to + post) * FPS));
      return (
        <Sequence key={id} from={from} durationInFrames={to - from} name={`${id} ${s.name}`}>
          <FadeIn frames={fade === false ? 0 : Math.round(pre * FPS)}>
            <C t0={from / FPS} />
          </FadeIn>
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
