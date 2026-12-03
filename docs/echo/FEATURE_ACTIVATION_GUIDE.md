# Feature activation guide

> **Superseded for signed-in accounts by the Echo & Focus public release** ([`docs/echo-focus-release/`](../echo-focus-release/README.md)). Echo can now save to a signed-in account through the server (`echo_commit`), and Echo and Focus have runtime controls in the Admin Center that act without a deployment. The owner's steps are in [`OWNER_GUIDE.md`](../echo-focus-release/OWNER_GUIDE.md). What follows describes the build-time switches, which still apply.

Every control is set when the app is built. Changing one means a new deployment; open tabs keep the old build until they reload. There is no switch that acts at run time (`EMERGENCY_DISABLEMENT.md`).

## The controls

| Control | How it is set | Values | Unset (by deployment) | Anything else |
|---|---|---|---|---|
| Focus | `NEXT_PUBLIC_FOCUS_MODE` | `on` every account; `demo` the demo and builds without accounts; `off` | production `off`, preview `demo`, local `on` | `off`, with a build warning |
| Echo workspace | `NEXT_PUBLIC_ECHO_MODE` | `demo` (the interactive demo only); `off` | production `off`, elsewhere `demo` | `off`, with a warning |
| Echo typed | The workspace's switch | Typed entry exists wherever the workspace does. Spoken requests become reviewed text that the same interpreter reads, so voice can't run without it | — | — |
| English voice | `NEXT_PUBLIC_ECHO_VOICE` | `en`; `off` (typing only, no speech runtime built, `microphone=()`) | `en` wherever Echo is offered | `off`, with a warning |
| Hindi voice | None | No value enables it | off | off (`hi` is refused with a warning) |
| Hinglish voice | None | No value enables it | off | off (`hinglish` is refused with a warning) |
| Model | Code: `product.approved` in `src/lib/echo/models/manifest.ts` | Only Whisper base int8, English | — | Small and tiny are lab-only (no declared licence on their ONNX exports) |
| Real-account execution | Code: `ECHO_CONFIG.productionExecution` is the literal `false`, and the Distribution Agent accepts synthetic accounts only | — | — | Needs a reviewed code change and the prerequisites in `RELEASE_BLOCKERS.md` |

What each combination ships, read from `next.config.mjs` itself: `node scripts/rollout-matrix.mjs` (recorded in `evidence/phase06/rollout-matrix.md`). To check the values you are about to set:

```
VERCEL_ENV=production NEXT_PUBLIC_ECHO_MODE=demo NEXT_PUBLIC_ECHO_VOICE=off node scripts/rollout-matrix.mjs --current
```

## Changing a control on Vercel

1. Project → **Settings** → **Environment Variables**. Add or edit the variable for **Production** (or **Preview**) only.
2. **Deployments** → the latest production deployment → **⋮** → **Redeploy**. Untick "Use existing Build Cache" for a switch change.
3. In the build log, look for `[focus]` or `[echo]` warnings. One means a value wasn't recognised and that feature is off.
4. After it's live:
   - `curl -sI https://<your domain>/dashboard | grep -i permissions-policy` shows `microphone=()` unless Echo and English voice are both on.
   - Open `/demo`, start the demo, press the dock's **+**: Focus on the right and Echo on the left appear only where switched on.
   - With voice off, Echo's first screen offers typing only.

## The recommended order (matches the release decisions)

| Step | Set on Production | Who gets what | Before it |
|---|---|---|---|
| 0. Merge default-off | nothing | Focus off, Echo off, `microphone=()` | Owner review of PR #96 |
| 1. Focus in the demo | `NEXT_PUBLIC_FOCUS_MODE=demo` | Visitors of the demo | Nothing more |
| 2. Focus for students | `NEXT_PUBLIC_FOCUS_MODE=on` | Every account | A real-account check on a Preview with its own database (`../focus/FINAL_FOCUS_RELEASE.md`); watch database size and egress (`FINAL_ZERO_COST_REPORT.md`) |
| 3. Typed Echo in the demo | `NEXT_PUBLIC_ECHO_MODE=demo`, `NEXT_PUBLIC_ECHO_VOICE=off` | Demo visitors, typing only | Tag Manager triggers limited to marketing paths (`FINAL_PRIVACY_REVIEW.md`) |
| 4. English voice in the demo | `NEXT_PUBLIC_ECHO_VOICE=en` (or unset) | Demo visitors who choose Speak | The Mac test in `FINAL_DEVICE_COMPATIBILITY.md`, filled in |
| — | Not available | Hindi or Hinglish voice; Echo for signed-in students | `RELEASE_BLOCKERS.md` |

Never point a Preview that has `NEXT_PUBLIC_FOCUS_MODE=on` at the production database: Focus would then write to real students' records from an unreviewed build.
