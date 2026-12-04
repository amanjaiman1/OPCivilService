import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { EASE, FPS, clamp, invLerp, lerp } from "../../lib/anim";
import { FCUE, fsection } from "../../lib/focus";
import { FONT } from "../../lib/palette";
import { Porcelain } from "../../components/porcelain";
import { Plate } from "../../components/plate";
import { Footage, take } from "../../components/media";
import { Glow, Sheen } from "../../components/light";
import { Super, Eyebrow, words } from "../../components/type";

/**
 * Focus Edition, THE PRICE REVELATION: S11 re-timed. The curved wall of the
 * real app assembles faster (Focus Mode's tile is the new hero take), with
 * "Less managing. More preparing." under "An entire ecosystem." in place of
 * "Designed around your journey."; then the same silence and the same ₹0 in
 * glass (scripts/blender/studio.py). Times are seconds into the section (v).
 *
 * The claim is the product's own: "Free: no ads, no paid plan"
 * (src/content/home.ts). Nothing here promises it forever.
 */

const WALL: { name: string; frame: number }[] = [
  { name: "C-dashboard-build", frame: 191 },
  { name: "C-roadmap-build", frame: 179 },
  { name: "C-goals-build", frame: 155 },
  { name: "C-capture-log", frame: 330 },
  { name: "C-subjects-build", frame: 155 },
  { name: "C-revision-recall", frame: 224 },
  { name: "C-ca-build", frame: 143 },
  { name: "D-mocks-build", frame: 179 },
  { name: "D-mistakes-reveal", frame: 230 },
  { name: "D-coach-build", frame: 155 },
  { name: "D-focus-flow", frame: 440 },
  { name: "C-habits-build", frame: 155 },
  { name: "L-health-build", frame: 155 },
  { name: "L-sleep-build", frame: 143 },
  { name: "L-diary-write", frame: 492 },
  { name: "C-echo-flow", frame: 791 },
  { name: "V-theme-lavender", frame: 0 },
  { name: "V-theme-light", frame: 0 },
  { name: "V-theme-dark", frame: 0 },
  { name: "V-theme-crimson-liquid-glass", frame: 0 },
];

export const S11F: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const S = fsection("S11F");
  const v = t - S.from;
  const len = S.to - S.from;
  const cost = FCUE.costQuestion - S.from;
  const silence = FCUE.silence - S.from;
  const rupee = FCUE.rupee - S.from;
  const free = FCUE.free - S.from;
  const build = (i: number) => EASE.out(clamp((v - (0.05 + i * 0.06)) / 0.75));
  const pull = EASE.cine(invLerp(0, cost, v));
  const simplify = EASE.inOut(invLerp(cost - 0.05, cost + 1.0, v));
  const dark = EASE.inOut(invLerp(silence - 0.35, silence + 0.25, v));
  const rim = EASE.out(invLerp(rupee, rupee + 0.9, v));
  const full = EASE.inOut(invLerp(free + 0.1, free + 1.4, v));
  const push = EASE.cine(invLerp(rupee, len + 0.5, v));
  const exit = EASE.inOut(invLerp(len - 0.15, len + 0.5, v));
  const sweep = invLerp(rupee + 0.15, rupee + 1.5, v);

  // The wall: 4 rows × 5 columns on a curve, the camera pulling back to see it whole.
  const cols = 5, rows = 4, cw = 340, ch = 191;
  const arrive = EASE.inOut(invLerp(-0.2, 0.7, v));
  const reveal = `radial-gradient(circle at 50% 52%, #000 ${arrive * 110}%, transparent ${arrive * 110 + 18}%)`;
  return (
    <AbsoluteFill style={{ background: "#000", WebkitMaskImage: arrive < 1 ? reveal : undefined, maskImage: arrive < 1 ? reveal : undefined }}>
      {dark < 1 && (
        <AbsoluteFill style={{ opacity: 1 - dark }}>
          <Porcelain horizon={0.66} glow={1} arcs={0.6} />
          <AbsoluteFill style={{ perspective: 1500, perspectiveOrigin: "50% 46%" }}>
            <div style={{ position: "absolute", left: 960, top: 590, transformStyle: "preserve-3d", transform: `translateZ(${lerp(380, -260, pull) - simplify * 900}px) rotateX(${lerp(10, 4, pull)}deg) rotateY(${lerp(-14, 0, pull)}deg)` }}>
              {WALL.map((w, i) => {
                const c = i % cols, rr = Math.floor(i / cols);
                const ang = (c - (cols - 1) / 2) * 0.34;
                const R = 1250;
                const x = Math.sin(ang) * R, z = (1 - Math.cos(ang)) * R * -1 + 0;
                const y = (rr - (rows - 1) / 2) * (ch + 26);
                const p = build(i);
                const fold = EASE.inOut(clamp((simplify - (Math.abs(c - 2) + Math.abs(rr - 1.5)) * 0.08) * 1.6));
                return (
                  <div
                    key={w.name}
                    style={{
                      position: "absolute",
                      left: -cw / 2,
                      top: -ch / 2,
                      width: cw,
                      height: ch,
                      transform: `translate3d(${x * (1 - fold)}px, ${y * (1 - fold) + (1 - p) * 120}px, ${z - (1 - p) * 300}px) rotateY(${(-ang * 180) / Math.PI}deg) scale(${1 - fold * 0.6})`,
                      opacity: p * (1 - fold),
                      borderRadius: 14,
                      overflow: "hidden",
                      boxShadow: "0 18px 40px rgba(120,40,60,0.18)",
                      border: "1.5px solid rgba(255,255,255,0.9)",
                    }}
                  >
                    <Footage name={w.name} frame={Math.min(w.frame, take(w.name).frames - 1)} width={cw} />
                  </div>
                );
              })}
            </div>
          </AbsoluteFill>
          {/* The phone, the same account in a pocket. */}
          <div style={{ position: "absolute", left: lerp(1720, 1590, pull), top: lerp(600, 430, pull), width: 200, height: 432, borderRadius: 34, overflow: "hidden", border: "6px solid #1A1418", boxShadow: "0 30px 60px rgba(60,20,30,0.3)", opacity: build(21) * (1 - simplify) }}>
            <Footage name="P-dashboard-scroll" frame={Math.min(take("P-dashboard-scroll").frames - 1, (v - 0.7) * FPS)} width={188} />
          </div>
          <Super t={v} at={0.35} out={cost - 0.05} lines={[words("An entire *ecosystem*.")]} size={56} weight={300} color="#24181C" style={{ left: 0, right: 0, top: 70 }} />
          <Super t={v} at={0.6} out={cost - 0.05} lines={[words("Less managing. More preparing.")]} size={40} weight={300} color="#5A4A4F" style={{ left: 0, right: 0, top: 150 }} />
          <Super t={v} at={cost + 0.45} out={silence + 0.2} lines={[words("And what does all of this *cost*?")]} size={62} weight={300} color="#24181C" style={{ left: 0, right: 0, top: 470 }} />
        </AbsoluteFill>
      )}
      {/* Silence, then ₹0 by its rim light, then in full light. */}
      {v > silence - 0.4 && (
        <AbsoluteFill style={{ opacity: dark * (1 - exit) }}>
          <Plate name="studio/rupee_rim" scale={lerp(1.14, 1.22, push)} y={lerp(-70, -110, push)} opacity={rim} origin="50% 62%" />
          <Plate name="studio/rupee_full" scale={lerp(1.14, 1.22, push)} y={lerp(-70, -110, push)} opacity={full} exposure={1.1} origin="50% 62%" />
          {/* A line of light runs across the glass as it appears. */}
          <div style={{ position: "absolute", left: 480, top: 260, width: 960, height: 640, WebkitMaskImage: "radial-gradient(closest-side, #000, transparent)", maskImage: "radial-gradient(closest-side, #000, transparent)", opacity: rim * (1 - full) }}>
            <Sheen p={sweep} color="rgba(255,210,220,0.65)" width={0.12} angle={105} />
          </div>
          <Glow x={960} y={600} r={560} color="rgba(214,39,64,0.25)" opacity={rim * (1 - full) * 0.8} />
          <Super t={v} at={free} lines={[words("Free.")]} size={70} weight={300} color={full > 0.5 ? "#24181C" : "#FFF4F6"} style={{ left: 0, right: 0, top: 70 }} />
          <Eyebrow t={v} at={free + 1.4} text="No ads · No paid plan" color={full > 0.5 ? "rgba(60,30,40,0.7)" : "rgba(255,230,235,0.7)"} size={19} style={{ left: 0, right: 0, top: 168, textAlign: "center" }} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 64, textAlign: "center", fontFamily: FONT.sans, fontSize: 17, color: "rgba(60,30,40,0.6)", opacity: full * EASE.out(invLerp(rupee + 3.05, rupee + 3.85, v)) }}>
            Nothing in DoOrDie is behind a paywall. Echo and Focus Mode are being turned on for accounts in stages.
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
