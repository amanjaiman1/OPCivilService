# Owner deployment guide

> **Superseded for signed-in accounts by the Echo & Focus public release** ([`docs/echo-focus-release/`](../echo-focus-release/README.md)). Echo can now save to a signed-in account through the server (`echo_commit`), and Echo and Focus have runtime controls in the Admin Center that act without a deployment. The owner's steps are in [`OWNER_GUIDE.md`](../echo-focus-release/OWNER_GUIDE.md). What follows describes the build-time switches, which still apply.

For PR #96 (branch `feat/echo-phase-01-intelligence-foundation`): Project Echo Phases 01–06 and Project Focus. Nothing in it has been merged or deployed to production by the agent.

## 1. Before merging

1. Read `PHASE_06_FINAL_REPORT.md` (decisions), `RELEASE_BLOCKERS.md` and `ISSUE_REGISTER.md`.
2. Vercel → Settings → Environment Variables → **Production**: make sure `NEXT_PUBLIC_FOCUS_MODE`, `NEXT_PUBLIC_ECHO_MODE` and `NEXT_PUBLIC_ECHO_VOICE` are **not set** (or set to `off`). Unset on production means Focus off, Echo off and `microphone=()` on every page.
3. Optional, on your Mac: run the release candidate locally (`FINAL_DEVICE_COMPATIBILITY.md`, "Owner test on a MacBook Air M2"), or open the PR's Vercel Preview: a Preview has Focus and Echo in the demo only, so it can't write to real students' records even if it shares the production database.
4. Optional: rerun the evidence (section 5).

No database migration and no Data Guardian change are needed (`FINAL_DATA_GUARDIAN_COMPATIBILITY.md`).

## 2. Merging

Merge PR #96 into `main` yourself when you're satisfied. GitHub reported it mergeable after main's home page work was merged into the branch.

## 3. After the production deployment

1. Build log: no `[focus]` or `[echo]` line.
2. `curl -sI https://<your domain>/dashboard | grep -i permissions-policy` contains `microphone=()`.
3. Sign in as yourself: the dock's wheel has its right (Focus) and left (Echo) sectors empty. Open `/demo` and start it: neither appears there either.
4. Check your usual pages, a sync between two browsers and a backup download. The browser suites for accounts, the dock, themes, admin and Data Guardian passed on this branch against the mock database (`FINAL_TEST_RESULTS.md`); your real data hasn't been tried.

If anything is wrong: **Instant Rollback** to the previous production deployment (`EMERGENCY_DISABLEMENT.md`).

## 4. Turning things on

One step at a time, in the order in `FEATURE_ACTIVATION_GUIDE.md`: Focus in the demo, Focus for students (after the Preview check in `../focus/FINAL_FOCUS_RELEASE.md`), typed Echo in the demo, English voice in the demo. Hindi and Hinglish voice and Echo for signed-in students aren't available in this release.

Each week while Focus is on for students: Supabase → Usage (database size against 500 MB, egress against 5 GB) and Vercel → Usage (Fast Data Transfer against 100 GB). The expected growth is in `FINAL_ZERO_COST_REPORT.md`.

## 5. Rerunning the evidence

On the branch, with Node 22:

```
npm ci
npx tsc --noEmit -p . && npm run lint && npm run check:classes
npm test                                   # 940 unit tests
npm run test:db                            # schema, migrations, isolation, Data Guardian checks (PGlite)
npm run echo:bench                         # regression corpora
npm run echo:final-bench -- corrected      # Phase 06 held-out set, corrected expectations
npm run echo:final-bench -- fresh-rerun    # the 16 fresh variations
node scripts/rollout-matrix.mjs            # what each switch setting ships
```

Browser suites (each builds the app against the local mock database; run `npm run build` again afterwards before using the folder for anything else):

```
npx playwright install chromium
npm run echo:models -- --model whisper-base-int8
npm run test:e2e:echo                      # add -- --screenshots for the evidence images
npm run test:e2e:echo -- --off
npm run test:e2e:echo -- --voice-off
npm run test:e2e:focus
npm run test:e2e:dock
npm run test:e2e                           # accounts
npm run test:e2e:theme
npm run test:e2e:home
npm run test:e2e:creator
npm run test:e2e:popups
npm run test:e2e:admin
npm run test:e2e:echo-lab
```

Audio (needs the test audio and model): `npm run echo:audio-bench -- --model whisper-base-int8 --language en --set all`.

The `echo:final-bench` runs write files under `docs/echo/evidence/phase06/`; delete any you don't want to keep. Run one browser suite at a time (they share ports 3100 and 54321).
