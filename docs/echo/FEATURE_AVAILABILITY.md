# Echo: where the workspace is offered (Phase 05)

> **Superseded for signed-in accounts by the Echo & Focus public release** ([`docs/echo-focus-release/`](../echo-focus-release/README.md)). Echo can now save to a signed-in account through the server (`echo_commit`), and Echo and Focus have runtime controls in the Admin Center that act without a deployment. The owner's steps are in [`OWNER_GUIDE.md`](../echo-focus-release/OWNER_GUIDE.md). What follows describes the build-time switches, which still apply.

## The switch

`NEXT_PUBLIC_ECHO_MODE` is resolved once per build by `resolveEchoMode()` in `scripts/echo-runtime.mjs` (called from `next.config.mjs`) and read by `src/components/echo/availability.ts`.

| Value the owner sets | Result |
|---|---|
| `demo` | The interactive demo only |
| `off` | Nowhere |
| anything else (`on`, `Demo`, a typo) | Nowhere, with a build warning: it fails closed |
| unset | Off on a production deployment; the demo on a Vercel Preview, a local build and the tests |

There is no `on` (still true after Phase 06). `echoAvailable(mode)` is true only when the rollout is `demo` **and** the account mode is `demo`. A cloud or local account never sees Echo in any build, because execution refuses every non-synthetic account (`ECHO_CONFIG.productionExecution` is `false`) and offering the workspace would promise changes it can't make.

The provider (`echo-provider.tsx`) also requires the `echo` feature key (`src/lib/features.ts`), so the feature-access system can withhold it.

## Voice, on its own switch (Phase 06)

`NEXT_PUBLIC_ECHO_VOICE` is resolved by `resolveEchoVoice()` in the same file: `en` (English speech, the one approved configuration) or `off` (typing only). Unset means `en` wherever Echo is offered. `hi`, `hinglish`, a typo or anything else means off, with a build warning: no value turns on Hindi or Hinglish speech. With Echo off, voice is off. Voice off builds no speech runtime and serves `microphone=()`; typed Echo is unaffected (`echoVoiceOffered()`, `planVoice()`'s `voice_off_in_build`). Verified by `npm run test:e2e:echo -- --voice-off`.

Focus's switch (`NEXT_PUBLIC_FOCUS_MODE`) now fails closed the same way (Phase 06, `ISSUE_REGISTER.md` #19). All three, and what each combination ships: [FEATURE_ACTIVATION_GUIDE.md](FEATURE_ACTIVATION_GUIDE.md).

## What a build with Echo off ships

- No `public/echo-runtime/` folder: the speech runtime is built only when the mode is `demo`.
- `Permissions-Policy: microphone=()` on every page. In a demo build it is `microphone=(self)`.
- The dock's left sector is drawn and empty, like the reserved top sector.

Verified by `npm run test:e2e:echo -- --off`.

## Stopping Echo without a deployment

The rollout is a build-time switch. The checks that can stop Echo at run time are the demo host's (`demo-host.ts`, `isolationBreach()`): before every proposal, approval and execution the runtime asks `switches.enabled()` and `switches.killed()`, and any breach refuses the step with `kill_switch_engaged`. See [DEMO_ISOLATION.md](DEMO_ISOLATION.md).

A remote kill switch (a server-read setting) was considered and deferred: it needs a database migration, and the demo is blocked from the platform API by design. Phase 06 kept it deferred and made it a prerequisite for any real account being offered Echo ([EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md)).
