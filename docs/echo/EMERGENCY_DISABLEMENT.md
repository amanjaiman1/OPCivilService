# Emergency disablement

> **Superseded for signed-in accounts by the Echo & Focus public release** ([`docs/echo-focus-release/`](../echo-focus-release/README.md)). Echo can now save to a signed-in account through the server (`echo_commit`), and Echo and Focus have runtime controls in the Admin Center that act without a deployment. The owner's steps are in [`OWNER_GUIDE.md`](../echo-focus-release/OWNER_GUIDE.md). What follows describes the build-time switches, which still apply.

There is no run-time kill switch for Focus or Echo. Every control is fixed when the app is built (`FEATURE_ACTIVATION_GUIDE.md`). Turning something off in an emergency means serving a build that has it off.

## Fastest: Instant Rollback (seconds, no build)

If the production deployment before the current one had the feature off:

1. Vercel project overview → **Production Deployment** tile → **Instant Rollback** → choose the previous deployment → **Confirm Rollback**.
2. Vercel points the domains at that deployment's existing build, with the switches it was built with. Changing environment variables has no effect on it.
3. After a rollback, Vercel stops putting new pushes live automatically. When the fix is ready, promote a deployment (**Manage** on the tile, or `vercel promote <deployment>`) to restore normal deployments.

On the Hobby plan only the immediately previous production deployment can be chosen ([Vercel CLI docs](https://vercel.com/docs/cli/rollback)). If that one also had the feature on, use the next section. Details: [Instant Rollback](https://vercel.com/docs/instant-rollback). Content was rephrased for compliance with licensing restrictions.

## Otherwise: switch it off and rebuild (one build)

| To stop | Set on Production | Effect |
|---|---|---|
| Echo's voice only | `NEXT_PUBLIC_ECHO_VOICE=off` | No speech runtime is built; every page is served `microphone=()`; typing still works |
| Echo entirely | `NEXT_PUBLIC_ECHO_MODE=off` | No Echo anywhere, no runtime, `microphone=()`; the dock's left sector is empty |
| Focus | `NEXT_PUBLIC_FOCUS_MODE=off` | No Focus anywhere; history already saved stays in each account, untouched |

Then **Redeploy** with the build cache unticked, check the build log for `[focus]` or `[echo]` warnings, and check `curl -sI https://<your domain>/dashboard | grep -i permissions-policy`. A typo can't turn anything on: every unknown value is off (`ISSUE_REGISTER.md` #19 fixed the one switch that didn't behave this way).

## What a new deployment doesn't stop

- **Tabs already open** can keep running the old code until the page loads again. Echo in the demo holds nothing outside the tab's memory, so closing the tab ends it. A Focus session running in an open tab can still be finished and credited from that tab.
- **Data already written** stays. Disabling never deletes Focus history, credits or Echo receipts; nothing needs restoring after re-enabling.
- **Downloaded models** stay in each browser's Cache Storage until the person removes them in Echo's settings (while Echo is on) or clears the site's data. Nothing runs them without the app's code.

## What already stops Echo by itself

The demo host re-checks its isolation before every proposal, approval and execution (`demo-host.ts`, `isolationBreach()`): a signed-in account, stored data or a cloud session refuses the step with `kill_switch_engaged`. Execution refuses every real account in any build (`productionExecution: false`).

## Before real-account execution: a run-time switch

Required before Echo is offered to signed-in students (`RELEASE_BLOCKERS.md`), not built in this phase:

- A setting read from the server, checked at propose, approve and execute, failing closed when it can't be read.
- Options: a row in the platform settings table (a database migration), or a Vercel Global Config store (Hobby includes 100,000 reads and 100 writes a month per [Vercel](https://vercel.com/docs/plans/hobby), so reads would need caching).
- Its own test: switching it off mid-review must stop the Save.
