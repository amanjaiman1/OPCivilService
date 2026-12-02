/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the end-of-interval chime
   Two soft sine tones, made on the device with Web Audio: no sound
   files, nothing downloaded, nothing to license. The audio context is
   created on the person's own press of Start (browsers allow sound only
   after one), so a chime never plays unasked, and it can be turned
   down or off in Focus settings.
   ════════════════════════════════════════════════════════════════ */

type Ctx = AudioContext;
let ctx: Ctx | null = null;

/** Call from a press (Start, Resume): unlocks sound for later chimes. Harmless without Web Audio. */
export function primeFocusAudio(): void {
  try {
    if (!ctx) {
      const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  } catch {
    ctx = null;
  }
}

/** A gentle chime: falling for focus done, rising for a break over. `volume` 0–100. */
export function playFocusChime(kind: "focus_done" | "break_done" | "limit", volume: number): void {
  if (!ctx || ctx.state !== "running" || volume <= 0) return;
  try {
    const peak = 0.22 * Math.min(1, volume / 100);
    const notes = kind === "break_done" ? [587.33, 880] : kind === "limit" ? [659.25, 659.25] : [880, 587.33];
    const t0 = ctx.currentTime + 0.02;
    notes.forEach((freq, i) => {
      const at = t0 + i * 0.34;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(at);
      osc.stop(at + 1.15);
    });
  } catch {
    // No sound, nothing else changes.
  }
}
