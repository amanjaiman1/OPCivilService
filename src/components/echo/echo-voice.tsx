"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Pause, Play, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import { cn } from "@/lib/utils";
import type { EchoController, EchoViewState, Meter } from "./controller";
import { duration } from "./labels";
import type { OrbState } from "./presentation";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Echo's orb, its waveform and its meter
   The orb is Echo's identity and, while voice is in use, its one
   control: it enables voice, starts a recording, stops it, resumes it.
   It is glass made of layered gradients and a lit rim, tinted by the
   theme's accent; its core and halo follow the microphone's measured
   level (controller.onMeter), drawn straight to the page so nothing
   re-renders a dozen times a second. With the microphone off nothing
   in it moves, and with reduced motion only the brightness does.
   ════════════════════════════════════════════════════════════════ */

/** -60 dBFS and below is silence, -12 and above is loud: the level between, as 0–1. */
const levelOf = (rmsDb: number) => Math.max(0, Math.min(1, (rmsDb + 60) / 48));

const GLYPH: Partial<Record<OrbState, typeof Mic>> = { dormant: Mic, ready: Mic, requesting: Mic, listening: Square, paused: MicOff, error: MicOff };

/**
 * The orb, as a button with its label beneath it, or a still picture when `onPress` is
 * absent. Disabled while something is being worked out: it never offers what can't start.
 */
export function EchoOrb({
  controller,
  state,
  label,
  onPress,
  size = "hero",
  testId = "echo-orb",
}: {
  controller: EchoController;
  state: OrbState;
  /** What pressing it does ("Start speaking"), or what's happening ("Checking this device…"). */
  label: string;
  onPress?: () => void;
  size?: "hero" | "compact";
  testId?: string;
}) {
  const root = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let smooth = 0;
    return controller.onMeter((m) => {
      // Eased towards each new reading, and straight back to rest when the microphone is off.
      const target = m.live ? levelOf(m.rmsDb) : 0;
      smooth = m.live ? smooth + (target - smooth) * 0.45 : 0;
      root.current?.style.setProperty("--level", smooth.toFixed(3));
    });
  }, [controller]);
  const busy = state === "working" || state === "requesting";
  const Glyph = GLYPH[state];
  const body = (
    <>
      <span className={styles.sphere} data-state={state} aria-hidden>
        <span className={styles.halo} />
        <span className={styles.glass} />
        <span className={styles.core} />
        <span className={styles.caustic} />
        <span className={styles.rim} />
        <span className={styles.glint} />
        <span className={styles.glyphWrap}>{state === "working" ? <ThreeBody size="standard" /> : Glyph ? <Glyph className={styles.glyph} strokeWidth={1.8} /> : null}</span>
      </span>
      <span className={styles.orbLabel} data-testid="echo-orb-label">
        {label}
      </span>
    </>
  );
  if (!onPress) {
    return (
      <div ref={(el) => void (root.current = el)} className={styles.orb} data-size={size} data-state={state} data-testid={testId} role={busy ? "status" : undefined} aria-busy={busy || undefined}>
        {body}
      </div>
    );
  }
  return (
    <button ref={(el) => void (root.current = el)} type="button" className={styles.orb} data-size={size} data-state={state} data-testid={testId} disabled={busy} aria-busy={busy || undefined} onClick={onPress}>
      {body}
    </button>
  );
}

/** The measured level of each block while recording, newest on the right. Flat and still otherwise. */
export function Waveform({ controller }: { controller: EchoController }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const history: number[] = [];
    let colour = "";
    const draw = (live: boolean) => {
      const ctx = el.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = (el.width = Math.max(1, Math.round(el.clientWidth * dpr)));
      const h = (el.height = Math.max(1, Math.round(el.clientHeight * dpr)));
      if (!colour) colour = `rgb(${getComputedStyle(el).getPropertyValue("--accent").trim() || "120 100 220"})`;
      ctx.clearRect(0, 0, w, h);
      const bars = 48;
      const gap = 3 * dpr;
      const bw = Math.max(1, (w - gap * (bars - 1)) / bars);
      ctx.fillStyle = colour;
      for (let i = 0; i < bars; i++) {
        const v = history[history.length - bars + i] ?? 0;
        const bh = Math.max(2 * dpr, v * h * 0.94);
        ctx.globalAlpha = live ? 0.28 + v * 0.72 : 0.16;
        const x = i * (bw + gap);
        const y = (h - bh) / 2;
        const r = Math.min(bw / 2, bh / 2);
        if (typeof ctx.roundRect === "function") {
          ctx.beginPath();
          ctx.roundRect(x, y, bw, bh, r);
          ctx.fill();
        } else ctx.fillRect(x, y, bw, bh);
      }
    };
    let wasLive = false;
    return controller.onMeter((m: Meter) => {
      if (m.live) {
        history.push(levelOf(m.rmsDb));
        if (history.length > 256) history.splice(0, history.length - 256);
        draw(true);
      } else if (wasLive || history.length === 0) {
        history.length = 0;
        draw(false);
      }
      wasLive = m.live;
    });
  }, [controller]);
  return <canvas ref={canvas} className={styles.wave} aria-hidden data-testid="echo-waveform" />;
}

/** The length so far, and what the meter says about it: silence, clipping, a pause. Changes only when its words do. */
export function MeterReadout({ controller, paused }: { controller: EchoController; paused: boolean }) {
  const [read, setRead] = useState({ seconds: 0, silent: false, clipped: false, live: false });
  useEffect(() => {
    let clipUntil = 0;
    return controller.onMeter((m) => {
      if (m.clipped) clipUntil = performance.now() + 1500;
      const next = { seconds: Math.floor(m.recordedMs / 1000), silent: m.live && m.recordedMs > 3000 && m.speechMs === 0, clipped: m.live && performance.now() < clipUntil, live: m.live };
      setRead((r) => (r.seconds === next.seconds && r.silent === next.silent && r.clipped === next.clipped && r.live === next.live ? r : next));
    });
  }, [controller]);
  const words = paused ? "Paused: the microphone is off" : read.clipped ? "Too loud: move a little further from the microphone" : read.silent ? "No speech heard yet" : read.live ? "Recording on this device" : "";
  return (
    <p className={styles.meterLine} data-testid="echo-meter">
      {(read.live || paused) && (
        <span className={styles.rec} data-paused={paused ? "true" : "false"}>
          <span aria-hidden className={styles.recDot} />
          <span className="tabular">{duration(read.seconds * 1000)}</span>
        </span>
      )}
      {words && <span className={cn(read.clipped && styles.meterWarn)}>{words}</span>}
    </p>
  );
}

/** Pause, resume, stop and cancel: what a recording can do, always in reach while it runs. */
export function RecordingControls({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const v = state.voice;
  if (v.state !== "recording" && v.state !== "paused") return null;
  const asking = v.requestingMicrophone;
  return (
    <div className={styles.recordControls} role="group" aria-label="Recording">
      {v.state === "recording" ? (
        <Button variant="outline" size="lg" onClick={() => controller.pause()} data-testid="echo-pause" disabled={asking}>
          <Pause className="h-4 w-4" aria-hidden /> Pause
        </Button>
      ) : (
        <Button variant="outline" size="lg" onClick={() => controller.resume()} data-testid="echo-resume">
          <Play className="h-4 w-4" aria-hidden /> Resume
        </Button>
      )}
      <Button size="lg" onClick={() => controller.stop()} data-testid="echo-stop" disabled={asking}>
        <Square className="h-4 w-4" aria-hidden /> Stop and check words
      </Button>
      <Button variant="subtle" size="lg" onClick={() => controller.cancel()} data-testid="echo-cancel-recording">
        <X className="h-4 w-4" aria-hidden /> Cancel
      </Button>
    </div>
  );
}
