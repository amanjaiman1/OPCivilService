# Project Echo — The Local Speech Engine

## Pieces

| File | Does |
|---|---|
| `speech/whisper/features.ts` | 80-bin log-mel spectrogram, 30 s windows (matches Transformers.js to 1.2·10⁻⁷; fixture test) |
| `speech/whisper/tokenizer.ts` | Whisper's byte-level BPE, from the model's own `tokenizer.json` |
| `speech/whisper/script.ts` | limits output to Latin and Devanagari, per token and across split characters |
| `speech/whisper/recognizer.ts` | encoder + cached decoder, greedy, on any injected ONNX runtime |
| `speech/audio.ts`, `vad.ts`, `segmentation.ts`, `merge.ts` | mono, 16 kHz resampling, high-pass, voice activity, ≤ 30 s windows cut at pauses, overlap removal |
| `speech/protocol.ts`, `client.ts` | the `echo.speech/1` worker protocol and the page's client |
| `browser/transcription-worker.ts` | the worker: loads verified models, transcribes, cancels |
| `speech/vocabulary.ts` | exam vocabulary prompt (English speech only) |

## Decoding rules

- Prefix `<|startoftranscript|> <|lang|> <|transcribe|> <|notimestamps|>`:
  the task is always transcribe, never translate.
- Language: forced, or detected at the first position **among English and
  Hindi only**; its probability is reported.
- `<|endoftext|>` and a bare space can't start; every control token after
  end-of-text is suppressed.
- Output script: tokens that can only write a character outside Latin,
  Devanagari, punctuation, ₹ and fractions are never chosen; the next
  likeliest of the top 24 is taken instead.
- A loop (one token 8×, or a run of 2–8 tokens 4×) stops decoding.
- "No speech": the model's own `<|nocaptions|>` probability above 0.6 with
  mean log-probability below −1 drops the text (Whisper's thresholds);
  known silence phrases ("Thank you.") are dropped when under 1.5 s of
  speech was detected; audio with no detected speech is never sent.
- Score: exp(mean token log-probability). Recorded, shown, never used to
  authorise anything. Below 0.6 the lab asks the person to check numbers.
- Cancellation is checked between decoder steps.

## Lifecycle

The client loads a model once, runs one window at a time with a bounded
queue (4), replaces a waiting partial with a newer one, never drops a
final, drops replies from an older account generation, restarts a crashed
or hung worker (load 300 s, job 180 s timeouts), and releases the model
after 5 minutes idle. Partial transcripts run only where the plan allows
(WebGPU, or 4+ threads with base).

## Running the lab

```bash
npm install
npx playwright install chromium            # only for the browser test
npm run echo:models -- --model whisper-base-int8   # and whisper-small-int8 for Hindi
npm run echo:lab                            # → http://localhost:4100
```

Then: **Install** (from the local mirror, or from Hugging Face), **Load
model**, **● Record**, speak, **■ Stop and transcribe**, read or edit the
transcript, **Run the agents**, tick proposals, **Approve selected and
apply**. Switch accounts, cancel, pause and the scenario buttons are on the
page. `npm run test:e2e:echo-lab` runs all of it in Chromium with a fake
microphone.

### On a Mac, with the real microphone

1. Use Chrome, Edge or Safari 17+ on macOS 13+; Node 20+.
2. `npm run echo:models -- --model whisper-base-int8` (needs internet once),
   then `npm run echo:lab`.
3. Open **http://localhost:4100** (localhost counts as a secure context;
   don't use the machine's IP address).
4. Click **Install**, then **Load model**, then **● Record**. The browser
   asks for the microphone: allow it. macOS may also ask the first time:
   *System Settings → Privacy & Security → Microphone →* turn on your
   browser, then reload the page.
5. Say "Yesterday I studied two more hours of Polity", click **Stop**,
   then **Run the agents**: one proposal, 180 → 300 minutes.
6. Check: the browser's recording indicator (the tab's red dot, and the
   orange dot in the menu bar) goes away as soon as you stop, cancel,
   pause or switch account. The lab's **Network** panel lists every
   request; none happens while recording.

If permission was denied earlier: Chrome → the icon left of the address →
Site settings → Microphone → Allow; Safari → Settings → Websites →
Microphone → localhost → Allow.
