import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUE, EASE, FPS, clamp, drift, invLerp, lerp, rng } from "../lib/anim";
import { FONT } from "../lib/palette";
import { Orb, type Ripple } from "../components/orb";
import { Panel } from "../components/panel";
import { Glow, Vignette } from "../components/light";
import { Super, Eyebrow, Tag, words } from "../components/type";
import { mark, take } from "../components/media";

/**
 * 01:17 ECHO. The day is done and every record is still to be filled in:
 * the forms gather and multiply. Silence. They dissolve, and the orb
 * arrives: Echo's glass, lit from within.
 *
 * TELL: the student's own sentence, typed in the real Echo (filmed on a
 * signed-in demonstration account against the mock), flows into the orb as
 * light; each word sends a ripple across it.
 * The words become the four records Echo recognised, with the app's own
 * field names: Study time (Polity & Governance, 3 h) and Revision sessions
 * (Fundamental Rights) for the Daily Journal; Walked (2 km) and Time asleep
 * (7 h) for My Health, which waits for the student's permission.
 * REVIEW: the real review, after "Allow health readings": four changes,
 * each one ticked and inspectable.
 * DONE: the press of "Confirm and save 4 changes", the real "Your progress
 * is recorded" with each change verified in the account, then the pages
 * that changed: My Habits and My Health.
 *
 * Availability, as the product describes it: Echo is built into the live
 * app, rolling out to accounts in stages, and open to everyone in the
 * interactive demo (checked on itsdoordie.site, 4 December 2026).
 */

export const SENTENCE = "Today I studied Polity for three hours, revised Fundamental Rights, walked two kilometres and slept for seven hours.";
const FORMS: [string, string][] = [
  ["Study · Subject", "Polity & Governance"],
  ["Study · Hours", "3"],
  ["Revision", "Fundamental Rights ☐"],
  ["Walked", "2 km"],
  ["Time asleep", "7 h"],
  ["Topics completed", "—"],
  ["Mood", "○ ○ ○ ○ ○"],
  ["Water", "litres"],
  ["Habits", "4 of 7"],
  ["Weekly targets", "Check off"],
  ["Bedtime", "11:00 PM"],
  ["Wake-up", "6:00 AM"],
  ["Focus", "○ ○ ○ ○ ○"],
  ["Screen time", "min"],
  ["Highlight", "One line that captures the day"],
  ["Revision queue", "9 topics due"],
  ["Pages read", "Spectrum · page"],
  ["Weekly objective", "Mark done"],
  ["Goal reading", "36 of 50 h"],
  ["Diary", "Write something"],
  ["Exercise", "minutes"],
  ["Meditation", "minutes"],
];
const RECORDS = [
  { field: "Study time", detail: "Polity & Governance", value: "3 h", module: "Daily Journal", private: false },
  { field: "Revision sessions", detail: "Fundamental Rights", value: "Revised", module: "Daily Journal", private: false },
  { field: "Walked", detail: "Today", value: "2 km", module: "My Health", private: true },
  { field: "Time asleep", detail: "Last night", value: "7 h", module: "My Health", private: true },
];
// Where in the sentence each record comes from (character ranges, for the light that carries it).
const SPANS: [number, number][] = [[6, 38], [40, 66], [68, 89], [94, 116]];

export const S10: React.FC<{ t0: number }> = ({ t0 }) => {
  const t = t0 + useCurrentFrame() / FPS;
  const r = rng(303);
  const flow = take("C-echo-flow");
  const tm = (k: string) => mark("C-echo-flow", k) / FPS;

  // The take's clock: typing lines up with TELL, the review with REVIEW, the save with CONFIRM.
  const tellOffset = CUE.echoTell - tm("typing");
  const reviewOffset = CUE.echoReview - tm("allowed");
  const confirmOffset = CUE.echoConfirm - tm("confirm");
  const flowTime = t < CUE.echoRecords ? t - tellOffset : t < CUE.echoConfirm - 0.6 ? t - reviewOffset : t - confirmOffset;
  const flowFrame = clamp(flowTime * FPS, 0, flow.frames - 1);

  // Phase A: the burden. Forms multiply until the silence.
  const burden = EASE.out(invLerp(77.0, 78.2, t));
  const dissolve = EASE.inOut(invLerp(CUE.echoSilence + 0.15, CUE.orb + 0.6, t));
  const orbForm = EASE.cine(invLerp(CUE.orb - 0.1, CUE.orb + 1.3, t));
  const orbX = lerp(960, 600, EASE.inOut(invLerp(85.3, 86.3, t)));
  const orbR = lerp(250, 200, EASE.inOut(invLerp(85.3, 86.3, t))) * lerp(1, 0.75, EASE.inOut(invLerp(CUE.echoReview - 0.4, CUE.echoReview + 0.3, t)));
  const orbY = 520;
  const tell = EASE.inOut(invLerp(CUE.echoTell - 0.2, CUE.echoTell + 0.6, t));
  const records = EASE.inOut(invLerp(CUE.echoRecords, CUE.echoRecords + 0.8, t));
  const review = EASE.inOut(invLerp(CUE.echoReview - 0.35, CUE.echoReview + 0.35, t));
  const done = EASE.inOut(invLerp(CUE.echoDone, CUE.echoDone + 0.5, t));
  const after = EASE.inOut(invLerp(93.9, 94.6, t));
  const exit = EASE.inOut(invLerp(95.6, 96.1, t));

  // Typed characters as the real take types them (3 characters every 4 frames from its typing mark + 0.5 s).
  const typedChars = clamp(Math.floor(((t - CUE.echoTell - 0.5) * FPS) / 4) * 3, 0, SENTENCE.length);
  const wordEnds = [...SENTENCE.matchAll(/\S+/g)].map((m) => ({ end: (m.index ?? 0) + m[0].length, word: m[0] }));
  const ripples: Ripple[] = wordEnds
    .map((w, i) => {
      const at = CUE.echoTell + 0.5 + Math.ceil(w.end / 3) * (4 / FPS) + 0.25;
      const a = i * 2.39996;
      return { x: Math.cos(a) * 0.55, y: Math.sin(a) * 0.55, t0: at, amp: 0.9 };
    })
    .filter((q) => q.t0 <= t && t - q.t0 < 2.5);
  if (t > CUE.echoConfirm && t < CUE.echoConfirm + 2.5) ripples.push({ x: 0, y: 0, t0: CUE.echoConfirm, amp: 1.6 });

  const orbOpacity = clamp(orbForm * 1.5) * (1 - EASE.inOut(invLerp(CUE.echoDone + 0.2, CUE.echoDone + 0.9, t)) * 0.65) * (1 - exit);

  return (
    <AbsoluteFill style={{ background: "#060406" }}>
      <AbsoluteFill style={{ background: "radial-gradient(70% 70% at 50% 48%, #1A0D12 0%, #070406 62%, #030203 100%)" }} />
      <Glow x={orbX} y={orbY} r={900 * orbForm + 1} color="rgba(214,39,64,0.22)" opacity={orbForm * (1 - exit)} />

      {/* A: the forms of a whole day, still to fill in. */}
      {dissolve < 1 && (
        <AbsoluteFill style={{ perspective: 1400, opacity: burden }}>
          {FORMS.map(([label, value], i) => {
            const born = 77.1 + Math.sqrt(i) * 0.74;
            const p = EASE.out(clamp((t - born) / 0.7));
            if (p <= 0) return null;
            const a = r() * Math.PI * 2;
            const ring = 300 + (i % 5) * 80 + r() * 60;
            const x = 960 + Math.cos(a + i) * ring * 1.45;
            const y = 520 + Math.sin(a + i) * ring * 0.72;
            const z = -40 - (i % 3) * 110;
            // Dissolving: the field drifts into the centre as light.
            const d = clamp((t - (CUE.echoSilence + 0.15 + (i % 5) * 0.06)) / 0.8);
            const dd = EASE.inOut(d);
            const xx = lerp(x, 960, dd), yy = lerp(y, 520, dd);
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  transform: `translate3d(${xx - 180}px, ${yy - 46}px, ${lerp(z, 0, dd) + lerp(0, 160, EASE.inOut(invLerp(77.0, CUE.echoSilence, t)))}px) rotateY(${(960 - x) * 0.012}deg) scale(${1 - dd * 0.85})`,
                  width: 360,
                  padding: "16px 20px",
                  borderRadius: 18,
                  background: "rgba(255,255,255,0.11)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
                  fontFamily: FONT.sans,
                  color: "rgba(255,255,255,0.86)",
                  opacity: p * (1 - dd),
                  filter: dd > 0.05 ? `blur(${(dd * 8).toFixed(1)}px)` : undefined,
                }}
              >
                <div style={{ fontSize: 15, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,170,186,0.95)" }}>{label}</div>
                <div style={{ marginTop: 6, fontSize: 24, padding: "8px 12px", borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>{value}</div>
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 0, right: 0, top: 960, textAlign: "center", fontFamily: FONT.sans, fontSize: 20, letterSpacing: "0.16em", color: "rgba(255,255,255,0.6)", opacity: burden * (1 - dissolve) }}>
            {FORMS.filter((_, i) => t >= 77.1 + Math.sqrt(i) * 0.74).length} FIELDS · 5 PAGES · STILL TO FILL IN
          </div>
        </AbsoluteFill>
      )}

      {/* The orb. */}
      {orbForm > 0 && <Orb x={orbX} y={orbY} r={orbR} t={t} form={orbForm} glow={lerp(0.6, 1.15, orbForm) + 0.35 * EASE.out(clamp(1 - Math.abs(t - CUE.echoConfirm) * 2))} dark={1} ripples={ripples} opacity={orbOpacity} />}

      {/* TELL: the real Echo, typing the student's own words. */}
      {tell > 0 && review < 1 && (
        <Panel name="C-echo-flow" frame={flowFrame} x={lerp(1150, 1030, tell)} y={160} width={780} crop={{ x: 400, y: 30, w: 800, h: 740 }} dark radius={30} rotY={lerp(-14, -8, tell)} opacity={tell * (1 - records)} />
      )}
      {/* The words in light, under the orb. */}
      {tell > 0 && (
        <div style={{ position: "absolute", left: 140, right: 140, top: 868, textAlign: "center", fontFamily: FONT.sans, fontWeight: 300, fontSize: 34, lineHeight: 1.35, color: "rgba(255,240,242,0.95)", opacity: tell * (1 - review), textShadow: "0 0 26px rgba(214,39,64,0.55)" }}>
          {SENTENCE.split("").map((ch, i) => {
            const shown = i < typedChars;
            const span = SPANS.findIndex(([a, b]) => i >= a && i <= b);
            const lift = span >= 0 ? records : 0;
            return (
              <span key={i} style={{ opacity: shown ? 1 - lift * 0.75 : 0, color: span >= 0 && records > 0 ? "#FF9AAB" : undefined }}>
                {ch}
              </span>
            );
          })}
        </div>
      )}
      {/* The four records Echo recognised. */}
      {records > 0 && review < 1 && (
        <AbsoluteFill style={{ opacity: 1 - review }}>
          {RECORDS.map((rec, i) => {
            const p = EASE.out(clamp((t - (CUE.echoRecords + 0.12 + i * 0.22)) / 0.6));
            const x = 1060, y = 220 + i * 150;
            const from = { x: orbX + 40, y: orbY - 20 + i * 16 };
            return (
              <div
                key={rec.field}
                style={{
                  position: "absolute",
                  left: lerp(from.x, x, p),
                  top: lerp(from.y, y, p),
                  width: 660,
                  padding: "18px 24px",
                  borderRadius: 22,
                  background: "linear-gradient(135deg, rgba(255,255,255,0.12), rgba(255,255,255,0.04))",
                  border: "1px solid rgba(255,190,200,0.32)",
                  boxShadow: "0 20px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.18)",
                  fontFamily: FONT.sans,
                  color: "#FFF4F6",
                  opacity: p,
                  transform: `scale(${lerp(0.4, 1, p)})`,
                  transformOrigin: "0% 50%",
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, letterSpacing: "0.24em", textTransform: "uppercase", color: "#FF9AAB" }}>{rec.module}{rec.private ? " · asks first" : ""}</div>
                  <div style={{ fontSize: 30, fontWeight: 500, marginTop: 4 }}>{rec.field}</div>
                  <div style={{ fontSize: 19, color: "rgba(255,240,242,0.7)" }}>{rec.detail}</div>
                </div>
                <div style={{ fontSize: 40, fontWeight: 300, color: "#FFFFFF" }}>{rec.value}</div>
              </div>
            );
          })}
        </AbsoluteFill>
      )}
      {/* REVIEW and DONE: the real Echo review, then the confirmed save. */}
      {review > 0 && after < 1 && (
        <Panel name="C-echo-flow" frame={flowFrame} x={lerp(1080, 930, review)} y={lerp(150, 105, review)} width={lerp(820, 900, review)} crop={{ x: 400, y: 30, w: 800, h: 840 }} dark radius={30} rotY={lerp(-10, -4, review)} opacity={review * (1 - after)} />
      )}
      {/* The pages the save changed: My Habits and My Health. */}
      {after > 0 && (
        <AbsoluteFill style={{ opacity: after * (1 - exit) }}>
          <Panel name="C-echo-habits" frame={Math.min(take("C-echo-habits").frames - 1, (t - 93.95 + 1.3) * FPS)} x={lerp(1100, 860, after)} y={110} width={980} crop={{ x: 230, y: 250, w: 1370, h: 650 }} rotY={-6} />
          <Panel name="C-echo-health" frame={Math.min(take("C-echo-health").frames - 1, (t - 94.2) * FPS)} x={lerp(1200, 960, after)} y={620} width={880} crop={{ x: 230, y: 120, w: 1370, h: 330 }} rotY={-6} />
        </AbsoluteFill>
      )}

      {/* Tell. Review. Done. */}
      {t > CUE.echoTell - 0.2 && (
        <div style={{ position: "absolute", left: orbX - 300, width: 600, top: orbY + orbR + 40, display: "flex", justifyContent: "center", gap: 26, fontFamily: FONT.sans, fontSize: 22, letterSpacing: "0.22em", opacity: EASE.out(invLerp(CUE.echoTell, CUE.echoTell + 0.6, t)) * (1 - after) * (t < CUE.echoTell ? 0 : 1) * (tell > 0 && review < 1 ? 0 : 1) }}>
          {["TELL", "REVIEW", "DONE"].map((s, i) => {
            const active = (i === 0 && t < CUE.echoReview) || (i === 1 && t >= CUE.echoReview && t < CUE.echoDone) || (i === 2 && t >= CUE.echoDone);
            return (
              <span key={s} style={{ color: active ? "#FF9AAB" : "rgba(255,255,255,0.35)", fontWeight: active ? 600 : 400 }}>
                {s}
                {i < 2 ? <span style={{ color: "rgba(255,255,255,0.25)", marginLeft: 26 }}>·</span> : null}
              </span>
            );
          })}
        </div>
      )}
      <Vignette strength={0.55} />
      <Super t={t} at={CUE.meetEcho + 0.02} out={85.5} lines={[words("Meet *Echo*.")]} size={96} weight={300} color="#FFF4F6" style={{ left: 0, right: 0, top: 830 }} shadow="0 0 40px rgba(214,39,64,0.6)" />
      <Tag t={t} at={84.5} out={95.6} dark style={{ left: 64, top: 52 }}>
        Echo · rolling out to accounts · try it in the interactive demo
      </Tag>
      <Super t={t} at={CUE.echoRecords + 0.35} out={CUE.echoReview + 0.05} lines={[words("Your words. Your *progress*.")]} size={48} weight={300} color="#FFF4F6" style={{ left: 120, top: 120 }} align="left" />
      <Super t={t} at={CUE.echoReview + 0.1} out={CUE.echoDone + 0.75} lines={[words("Tell. Review. *Done*.")]} size={48} weight={300} color="#FFF4F6" style={{ left: 120, top: 120 }} align="left" />
      <Super t={t} at={94.15} out={95.9} lines={[words("Less logging."), words("More *studying*.")]} size={62} weight={300} color="#FFF4F6" style={{ left: 120, top: 300 }} align="left" />
      <Eyebrow t={t} at={CUE.echoReview + 0.3} out={CUE.echoDone} text="Nothing is saved until you confirm" color="rgba(255,200,210,0.75)" size={16} style={{ left: 124, top: 196 }} />
      {/* Echo stops the moment the dissolve begins: a breath of black before the orb. */}
      <AbsoluteFill style={{ background: "#000", opacity: 0.35 * EASE.inOut(clamp(1 - Math.abs(t - (CUE.echoSilence + 0.35)) / 0.45)) }} />
      <AbsoluteFill style={{ opacity: 0 * drift(t) }} />
    </AbsoluteFill>
  );
};
