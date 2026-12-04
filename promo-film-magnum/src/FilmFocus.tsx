import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { FPS } from "./lib/anim";
import { fsection } from "./lib/focus";
import { S01 } from "./scenes/S01Journey";
import { S02 } from "./scenes/S02Problem";
import { S03 } from "./scenes/S03Reveal";
import { S04 } from "./scenes/S04Ambition";
import { S05 } from "./scenes/S05Ecosystem";
import { S06 } from "./scenes/S06Knowledge";
import { S07 } from "./scenes/S07Intelligence";
import { S10 } from "./scenes/S10Echo";
import { S08F } from "./scenes/focus/S08FFocus";
import { S09F } from "./scenes/focus/S09FBeyond";
import { S11F } from "./scenes/focus/S11FPrice";
import { S12F } from "./scenes/focus/S12FFinal";

/**
 * THE UNSEEN JOURNEY, Focus Edition: the same 120 s, with THE ART OF FOCUS
 * (S08F, about 17 s of Focus Mode) in the middle of the day.
 *
 * The original scenes (S01-S07, S10 Echo) are untouched: each runs on its
 * own clock offset from timeline-focus.json, so it is drawn exactly as in the
 * original film, just earlier or later (and S03, S04, S05 and S07 end a
 * little sooner). Its time is passed as t0, the moment its Sequence starts
 * on the original film's clock. S08F, S09F, S11F and S12F are the edition's
 * own and run on its clock. Later scenes draw on top; pre- and post-roll as
 * in Film.tsx (scripts/render/focus_reuse.py uses the same table).
 */
const SCENES: { id: string; C: React.FC<{ t0: number }>; pre: number; post: number; fade?: boolean }[] = [
  { id: "S01", C: S01, pre: 0, post: 0 },
  { id: "S02", C: S02, pre: 0.6, post: 0.5 },
  { id: "S03", C: S03, pre: 0.4, post: 0.6 },
  { id: "S04", C: S04, pre: 0.2, post: 0.5 },
  { id: "S05", C: S05, pre: 0.3, post: 0.5 },
  { id: "S06", C: S06, pre: 0.3, post: 0.5 },
  { id: "S07", C: S07, pre: 0.3, post: 0.4 },
  { id: "S08F", C: S08F, pre: 0.3, post: 0.65 },
  { id: "S09F", C: S09F, pre: 0.5, post: 0.5, fade: false },
  { id: "S10", C: S10, pre: 0.3, post: 0.5 },
  { id: "S11F", C: S11F, pre: 0.2, post: 0.6 },
  { id: "S12F", C: S12F, pre: 0.4, post: 0 },
];

const FadeIn: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const f = useCurrentFrame();
  const p = frames <= 0 ? 1 : Math.min(1, f / frames);
  const e = p * p * (3 - 2 * p);
  return <AbsoluteFill style={{ opacity: e }}>{children}</AbsoluteFill>;
};

export const FilmFocus: React.FC = () => (
  <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
    {SCENES.map(({ id, C, pre, post, fade }) => {
      const s = fsection(id);
      const from = Math.max(0, Math.round((s.from - pre) * FPS));
      const to = Math.min(7200, Math.round((s.to + post) * FPS));
      const shift = Math.round((s.offset ?? 0) * FPS);
      return (
        <Sequence key={id} from={from} durationInFrames={to - from} name={`${id} ${s.name}`}>
          <FadeIn frames={fade === false ? 0 : Math.round(pre * FPS)}>
            <C t0={(from + shift) / FPS} />
          </FadeIn>
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
