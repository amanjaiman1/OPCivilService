import { SpeechError, type SpeechErrorCode } from "../speech/contracts";
import type { AudioCapturePort } from "../session/voice-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the microphone
   The only file in Echo that may ask for the microphone. It asks for
   audio only (video: false), when start() is called, which the page
   does on a click or key press; nothing here runs on load. Audio goes
   from an AudioWorklet, as mono blocks at the device's rate, to the
   voice session, which keeps it in memory only.

   stop() ends every track and closes the audio context. It is called
   on stop, cancel, pause, an account change, sign-out, pagehide and
   unmount (the session and the page see to that), and it is safe to
   call again. If the device goes away mid-recording, the session is
   told (device_disconnected) and keeps what it already has.
   ════════════════════════════════════════════════════════════════ */

/** Collects 128-frame render quanta into 4096-sample mono blocks and posts them. */
const WORKLET_SOURCE = `
class EchoCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = 4096;
    this.buf = new Float32Array(this.size);
    this.n = 0;
    this.port.onmessage = (e) => {
      if (e.data === "flush" && this.n > 0) {
        this.port.postMessage(this.buf.slice(0, this.n));
        this.n = 0;
      }
    };
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0]) return true;
    const frames = input[0].length;
    for (let i = 0; i < frames; i++) {
      let s = 0;
      for (let c = 0; c < input.length; c++) s += input[c][i];
      this.buf[this.n++] = s / input.length;
      if (this.n === this.size) {
        this.port.postMessage(this.buf, [this.buf.buffer]);
        this.buf = new Float32Array(this.size);
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor("echo-capture", EchoCapture);
`;

/** What getUserMedia's error means for a person. */
export function captureErrorCode(e: unknown): SpeechErrorCode {
  const name = (e as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "permission_denied";
  if (name === "SecurityError") return "insecure_context";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") return "no_microphone";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "device_in_use";
  if (name === "TypeError") return "capture_unsupported";
  return "capture_failed";
}

export interface CaptureOptions {
  /** A specific input device, from enumerateDevices (after permission). */
  deviceId?: string;
}

export class MicrophoneCapture implements AudioCapturePort {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private node: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private starting = 0;
  /** For the developer harness: how many tracks are live right now. */
  liveTracks(): number {
    return this.stream?.getTracks().filter((t) => t.readyState === "live").length ?? 0;
  }

  constructor(private readonly options: CaptureOptions = {}) {}

  async start(handlers: { onAudio(chunk: Float32Array, sampleRate: number): void; onEnded(code: SpeechErrorCode): void }): Promise<void> {
    if (!globalThis.isSecureContext) throw new SpeechError("insecure_context", "The microphone needs a secure page (https or localhost).");
    const media = globalThis.navigator?.mediaDevices;
    if (!media?.getUserMedia) throw new SpeechError("capture_unsupported", "This browser can't capture audio.");
    const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx || typeof AudioWorkletNode !== "function") throw new SpeechError("capture_unsupported", "This browser has no AudioWorklet.");
    this.stop();
    const attempt = ++this.starting;
    let stream: MediaStream;
    try {
      stream = await media.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(this.options.deviceId ? { deviceId: { exact: this.options.deviceId } } : {}) },
        video: false,
      });
    } catch (e) {
      throw new SpeechError(captureErrorCode(e), (e as Error)?.message ?? "The microphone couldn't be opened.");
    }
    // stop() was called while the browser was asking: release what it gave.
    if (attempt !== this.starting) {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    this.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.addEventListener("ended", () => {
        if (this.stream !== stream) return;
        this.stop();
        handlers.onEnded("device_disconnected");
      });
    }
    try {
      const context = new Ctx();
      this.context = context;
      const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "application/javascript" }));
      try {
        await context.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      if (attempt !== this.starting) return;
      const source = context.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(context, "echo-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      // Some engines only run a worklet that reaches the destination: through a muted gain, so nothing is played.
      const sink = context.createGain();
      sink.gain.value = 0;
      node.port.onmessage = (e) => {
        if (this.node === node && e.data instanceof Float32Array) handlers.onAudio(e.data, context.sampleRate);
      };
      source.connect(node);
      node.connect(sink);
      sink.connect(context.destination);
      this.source = source;
      this.node = node;
      this.sink = sink;
      if (context.state === "suspended") await context.resume();
    } catch (e) {
      this.stop();
      throw e instanceof SpeechError ? e : new SpeechError("capture_failed", (e as Error)?.message ?? "Audio processing couldn't start.");
    }
  }

  stop(): void {
    this.starting++;
    try {
      this.node?.port.postMessage("flush");
    } catch {
      // Closed already.
    }
    if (this.node) this.node.port.onmessage = null;
    this.node?.port.close();
    this.node?.disconnect();
    this.source?.disconnect();
    this.sink?.disconnect();
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    const context = this.context;
    this.node = null;
    this.source = null;
    this.sink = null;
    this.stream = null;
    this.context = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  }
}
