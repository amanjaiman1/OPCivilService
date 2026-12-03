# Final device compatibility

## What was tested

| Browser / platform | Tested | Result |
|---|---|---|
| Chromium (Playwright's build), Linux, headless, no GPU | **Yes** | Every browser suite passed (see `FINAL_TEST_RESULTS.md`). Voice ran on WebAssembly with one thread (the app isn't cross-origin isolated); the WebGPU API was present with no adapter, so WebGPU was never exercised |
| Firefox | No: not installed in the sandbox | Untested |
| Safari / WebKit | No: not installed in the sandbox | Untested |
| Chrome or Edge on macOS or Windows | No | Untested |
| Any phone or tablet (Android, iPhone, iPad) | No: no devices | Untested. Layout checked in Chromium at 320–430 px with touch emulation, which is not a real device |
| A real microphone | No | Untested. Recording was tested with Chromium's fake audio device playing committed clips |

Focus needs nothing beyond what the app already needs (timers, storage, optional notifications), so its compatibility is the app's. Typed Echo needs only JavaScript. Echo's voice needs the capabilities below; each is detected on the device (`browser/capabilities.ts`), never guessed from the browser's name, and without any of them typing still works.

| Voice needs | Without it |
|---|---|
| A secure context (https or localhost) | Typing only |
| Web Workers and WebAssembly with SIMD | Typing only |
| Cache Storage with room for the model (79.4 MB × 1.25) | Typing only |
| getUserMedia, AudioContext, AudioWorklet | Typing only |
| A WebGPU adapter and device | WebAssembly instead (slower) |

## Owner test on a MacBook Air M2 (16 GB)

This runs the release candidate on the Mac against the local mock database, so nothing touches production. About 20 minutes.

1. Install Node.js 22 (the version the tests ran on; Next.js 15.5 needs 18.18 or later) and git.
2. Get the branch:
   ```
   git clone https://github.com/amanjaiman1/OPCivilService.git
   cd OPCivilService
   git checkout feat/echo-phase-01-intelligence-foundation
   npm ci
   ```
3. Terminal 1, the mock database (leave it running): `node scripts/mock-supabase.mjs`
4. Terminal 2, build and start the app like the tests do:
   ```
   set -a; eval "$(node scripts/mock-supabase.mjs --print-env)"; set +a
   export NEXT_TELEMETRY_DISABLED=1 MOCK_APP_URL=http://localhost:3100
   npx next build
   npx next start -p 3100
   ```
   The build prints no `[echo]` or `[focus]` warning. A local build has Focus on, Echo in the demo and English voice on (`node scripts/rollout-matrix.mjs` shows it).
5. In **Chrome**, open `http://localhost:3100/demo`, press **Start the demo**, press the dock's **+**, choose **Echo** on the left.
   - Choose **Type**, enter the sentence below, press **Read it**, press **Allow health readings** when asked (the water), check the six changes, press **Save 6 changes** once. Then enter it again: it should show the changes as already recorded and add nothing.
     > Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective.
   - Choose **Speak**, press **Download** (about 80 MB from Hugging Face, once). Note how long it takes and which engine it reports.
   - Press the orb and say: "Yesterday I studied two more hours of Polity." Stop. Check the transcript, press **Read it**, then Save.
   - Say: "Today I studied two or three more hours of Polity." Echo should ask for the amount, not propose one.
   - Say the long sentence above in one go.
   - After each Stop, the orange microphone dot in the menu bar must go off within a second or two.
   - Open **Focus** on the right, run a short Polity countdown, let it finish and add it to the journal. Then tell Echo about Polity time today: the review should say "Focus Mode already added N min of this subject to this day" and offer to leave it out.
6. Repeat step 5 in **Safari** (17 or later; WebGPU needs Safari 26). Safari asks for the microphone per site.
7. Optional: **Firefox**. Expect WebAssembly only.
8. Stop both terminals. Run `npm run build` again (without the mock's variables) before using the folder for anything else, since this build points at the mock.

Record for each browser:

| Browser and version | Engine (WebGPU / WebAssembly) | Download time | Seconds from Stop to transcript | Transcript right? | Proposals right? | Mic dot off after Stop? | Anything wrong |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

Send the filled table back. Until it exists, English voice stays demo-only and every row above except Chromium on Linux stays **untested**.

## Measured here (Chromium, WebAssembly, one thread)

- Install from local files and start: about 4 s.
- Recognition in the Node benchmark (same model and runtime): median 1.9 s per clip, real-time factor about 0.54.
- Typed proposing: 4–13 ms on accounts of 127 to 1,822 records (`FINAL_PERFORMANCE_REPORT.md`).
