"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Pause, Play, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import { cn } from "@/lib/utils";
import type { EchoController, EchoViewState, Meter } from "./controller";
import { duration } from "./labels";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the microphone orb, the waveform and the meter
   The orb is the one control that matters while recording: it starts,
   stops and resumes. It and the waveform follow the meter channel
   (controller.onMeter), which carries the microphone's measured level
   for each block of audio; they draw straight to the page, so the
   workspace doesn't re-render a dozen times a second. With the
   microphone off, nothing here moves.
   ════════════════════════════════════════════════════════════════ */

type OrbState = "ready" | "requesting" | "listening" | "paused" | "working" | "unavailable";

/** -60 dBFS and below is silence, -12 and above is loud: the level between, as 0–1. */
const levelOf = (rmsDb: number) => Math.max(0, Math.min(1, (rmsDb + 60) / 48));

export function orbStateOf(s: EchoViewState): OrbState {
  if (s.engine.phase === "loading" || s.engine.phase === "probing" || s.voice.state === "transcribing" || s.voice.state === "proposing") return "working";
  if (s.engine.phase !== "ready") return "unavailable";
  if (s.voice.requestingMicrophone) return "requesting";
  if (s.voice.state === "recording") return "listening";
  if (s.voice.state === "paused") return "paused";
  return "ready";
}

export function MicrophoneOrb({ controller, state, onPrimary, label }: { controller: EchoController; state: OrbState; onPrimary: () => void; label: string }) {
  const orb = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let smooth = 0;
    return controller.onMeter((m) => {
      // Eased towards each new reading, and straight back to rest when the microphone is off.
      const target = m.live ? levelOf(m.rmsDb) : 0;
      smooth = m.live ? smooth + (target - smooth) * 0.45 : 0;
      orb.current?.style.setProperty("--level", smooth.toFixed(3));
    });
  }, [controller]);
  const waiting = state === "working" || state === "requesting";
  const Glyph = state === "listening" ? Square : state === "paused" ? Play : state === "unavailable" ? MicOff : Mic;
  return (
    <div className={styles.stage}>
      <button
        ref={orb}
        type="button"
        className={styles.orb}
        data-state={state}
        data-testid="echo-orb"
        aria-label={label}
        disabled={waiting || state === "unavailable"}
        aria-busy={waiting || undefined}
        onClick={onPrimary}
      >
        <span aria-hidden className={styles.core} />
        {waiting ? <ThreeBody size="standard" /> : <Glyph aria-hidden className={styles.glyph} />}
      </button>
    </div>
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
      const bars = 64;
      const gap = 2 * dpr;
      const bw = Math.max(1, (w - gap * (bars - 1)) / bars);
      ctx.fillStyle = colour;
      for (let i = 0; i < bars; i++) {
        const v = history[history.length - bars + i] ?? 0;
        const bh = Math.max(1.5 * dpr, v * h * 0.92);
        ctx.globalAlpha = live ? 0.35 + v * 0.65 : 0.18;
        ctx.fillRect(i * (bw + gap), (h - bh) / 2, bw, bh);
      }
    };
    let wasLive = false;
    const off = controller.onMeter((m: Meter) => {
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
    return off;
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
  const words = paused ? "Paused: the microphone is off" : read.clipped ? "Too loud: move a little further from the microphone" : read.silent ? "No speech heard yet" : read.live ? "Listening on this device" : "";
  return (
    <p className={styles.meterLine} data-testid="echo-meter">
      {(read.live || paused) && (
        <span className={styles.rec}>
          {!paused && <span aria-hidden className={styles.recDot} />}
          <span className="tabular">{duration(read.seconds * 1000)}</span>
        </span>
      )}
      {words && <span className={cn((read.live || paused) && "ml-2", read.clipped && "font-semibold text-warning")}>{words}</span>}
    </p>
  );
}

/** Pause, resume, stop and cancel: what a recording can do. */
export function RecordingControls({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const v = state.voice.state;
  if (v !== "recording" && v !== "paused") return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {v === "recording" ? (
        <Button variant="outline" size="sm" onClick={() => controller.pause()} data-testid="echo-pause" disabled={state.voice.requestingMicrophone}>
          <Pause className="h-4 w-4" aria-hidden /> Pause
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={() => controller.resume()} data-testid="echo-resume">
          <Play className="h-4 w-4" aria-hidden /> Resume
        </Button>
      )}
      <Button size="sm" onClick={() => controller.stop()} data-testid="echo-stop" disabled={state.voice.requestingMicrophone}>
        <Square className="h-4 w-4" aria-hidden /> Stop and transcribe
      </Button>
      <Button variant="subtle" size="sm" onClick={() => controller.cancel()} data-testid="echo-cancel-recording">
        <X className="h-4 w-4" aria-hidden /> Cancel
      </Button>
    </div>
  );
}
