# Final architecture: Project Echo and Project Focus

Status words: **Implemented** (in the code), **Tested** (automated test), **Verified** (observed in a real browser run), **Provisional**, **Unsupported**, **Blocked**, **Planned**.

## Echo

| Layer | Where | Status |
|---|---|---|
| Nine agents behind one orchestrator: Context, Language, Intent, Entity, Field Mapping, Reconciliation, Validation, Distribution, Verification | `src/lib/echo/agents`, `orchestrator` | Implemented, tested (unit + 3 benchmark corpora) |
| Universal Field Registry: 128 fields, 108 eligible | `src/lib/echo/registry` | Implemented, tested |
| Trusted actions: an allowlist of typed actions, each written through the store action that owns the record | `src/lib/echo/actions`, `modules` | Implemented, tested |
| Account runtime: propose → approve (explicit, 15 minutes) → execute → verify, behind a host's switches | `src/lib/echo/runtime` | Implemented, tested |
| Local speech: capture worklet, VAD, Whisper base int8 on ONNX Runtime Web in a worker | `src/lib/echo/speech`, `browser`, `workers/echo` | Implemented, verified in Chromium |
| Workspace and demo host | `src/components/echo` | Implemented, verified (27 browser scenarios) |

Agents are pure functions of the request and a snapshot: no clock, randomness, network or storage of their own (enforced by `tests/echo-isolation.test.ts`). The Language Agent now applies in-sentence repairs before interpretation (Phase 06), the same rules voice applied to recordings. No agent can execute: only the Distribution Agent writes, only through allowlisted actions, only for an approval that matches what was shown, only for synthetic accounts (`productionExecution: false`).

**Boundaries.** The app reaches Echo only through `echo-provider.tsx`, which loads the runtime, engine and workspace with `import()` when Echo is opened; the speech runtime loads only when voice is used (verified: an ordinary page loads none of the engine).

## Focus

One engine (`src/lib/focus/engine.ts`) for Pomodoro, Deep Work, Countdown and Stopwatch, measured from wall-clock stretches with interruption rules (clock moved back, 12 h stale, stopwatch unseen 30 min). Session history in `profile.focus`; journal credit through the journal's own writer with a `focusCredits` marker per session. Implemented, tested (unit), verified (15 browser scenarios).

## Independence

Neither imports the other. The shell passes Focus's busy state to Echo as a flag; Echo reads `journal[].focusCredits` only to warn about overlap and never writes Focus data (tested by source).

## Controls

Build-time: `NEXT_PUBLIC_FOCUS_MODE` (off / demo / on), `NEXT_PUBLIC_ECHO_MODE` (demo / off), `NEXT_PUBLIC_ECHO_VOICE` (en / off). Every one fails closed: a value that isn't listed is off, with a build warning (Focus's used to fail open; fixed in Phase 06, `ISSUE_REGISTER.md` #19). Code-level: `ECHO_CONFIG.productionExecution` is the literal `false`, and a model is offered only when its manifest entry says `product.approved` (whisper-base-int8, English). There is no runtime kill switch (see `EMERGENCY_DISABLEMENT.md`). What each combination ships: `node scripts/rollout-matrix.mjs`, recorded in `evidence/phase06/rollout-matrix.md`.
