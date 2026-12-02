/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the microphone's audio worklet, as source
   The processor capture.ts runs on the audio thread: it collects
   128-frame render quanta into 4096-sample mono blocks and posts them.
   Kept as text with no imports, so the same code can be loaded two
   ways: from a Blob URL by the developer lab (which has no content
   security policy), and from a same-origin file in the app, which
   scripts/echo-runtime.mjs writes from this text into the speech
   runtime (public/echo-runtime/<hash>/capture-worklet.js), because the
   app's policy loads scripts, worklets included, from its own origin
   only.
   ════════════════════════════════════════════════════════════════ */

export const WORKLET_SOURCE = `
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
