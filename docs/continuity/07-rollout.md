# Echo Continuity · 07 · Rollout and rollback

What ships: PR #123, `feat/echo-continuity` into `main`. It holds Echo
Continuity's Phases 01–03 and the final phase, LUCID. Nothing is merged or
deployed without the owner.

## Migration and configuration

- **No migration.** No database or schema change, no SQL, no new synced key
  (`SNAPSHOT_KEYS` are as at `9c97bb6`), and no rewrite of existing records.
- **No new setting.** No environment variable is added; `NEXT_PUBLIC_ECHO_MODE`
  and `NEXT_PUBLIC_ECHO_VOICE` work as before.
- **No new dependency.** `package.json` gains two scripts only:
  `test:e2e:lucid` and `lucid:audit`.
- **Admin Center controls, unchanged** (`src/lib/runtime-features.ts`). A
  Super Admin changes them without a deployment: `echo_audience` (who sees
  Echo: off, staff, everyone), `echo_typed`, `echo_voice`, `echo_execution`
  (Echo saving to the account) and `focus_enabled`. The server refuses an
  Echo save unless saving and that input are on, whatever the client does.

## Before merging

1. CI on the PR's head is green.
2. The owner reviews the code, the screenshots and the recordings in
   `docs/continuity/evidence`.
3. Optional: run the suites again (commands in
   [05-tests.md](05-tests.md)). Build first; the NEXUS suite needs a build
   with `NEXT_PUBLIC_NEXUS_CONCEPTS=1`.

## Rolling out

1. Merge PR #123 (the owner).
2. For a staged release, set `echo_audience` to `staff` before deploying, so
   only accounts with an Admin Center role see the new Echo.
3. Deploy as the project normally deploys.
4. Check on the deployed site:
   - a new account: the greeting says what Echo is for; the four starting
     actions are there; nothing is counted that isn't recorded;
   - Record my day: study time to Echo's review in five presses; Confirm
     saves; the outcome and History show it;
   - Plan my study → Today: the time, one estimate at a time, the plan,
     Review my plan; nothing saved before Confirm;
   - What should I revise? and See my progress open at once;
   - Can I reach my goal?: says exploring doesn't change the goal; Use this
     plan only opens a plan;
   - a correction and an Undo from History;
   - the same on a phone, and with reduced motion on.
5. Set `echo_audience` back to `everyone`.

## Watching after release

- Echo's saves keep succeeding: outcomes are "Your progress is recorded." or
  "Saved to your account", not "Nothing was saved" or "Not confirmed yet".
- Errors reported from the Echo workspace, through the project's existing
  error reporting.
- Students' feedback through Help and feedback.

## Rolling back

| How far | What to do | Data |
|---|---|---|
| Stop saves at once | Admin Center: `echo_execution` off. Echo still answers and plans, and saves nothing | nothing to undo |
| Hide Echo at once | Admin Center: `echo_audience` set to `off` (or `staff`) | nothing to undo |
| Back to Phase 03's Echo | `git revert` the LUCID commits (`1eaf357`, `d46d93a`, `8870741`, `3415b02` and the docs commit), then deploy | nothing to undo: LUCID stores nothing new |
| Back to before Echo Continuity | revert PR #123's merge commit, then deploy | records saved through Echo are ordinary records, written by the app's own writers; they stay valid |

The Study Coach retirement is a separate PR with its own rollback
([06-coach-retirement.md](06-coach-retirement.md)).

## What the owner does

1. Review PR #123 and merge it when satisfied.
2. Deploy, staged with `echo_audience` if wanted, and run the checks above.
3. Approve or decline the Study Coach retirement and its open questions.
