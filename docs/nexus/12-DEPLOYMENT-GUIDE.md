# Project NEXUS · 12 · Deployment

NEXUS is app code only. It needs **no migration, no new environment variable,
no new secret, no new service and no new dependency**. It deploys the way
every change to this app does: merge, then let Vercel build.

## What reaches whom

| Change | Who sees it | Switch |
|---|---|---|
| Short Term Goals grouped by category, with quick choices | everyone | none: ships with the deploy |
| Health goals, and the other new goal metrics, in the Goal Studio; the reworked revision metric | everyone | none |
| Offers to connect a hand-kept goal, or to re-file a goal | everyone, on the goal's page | none; nothing changes without the student's press |
| Echo's home, answers, follow-ups, connected progress | wherever Echo is offered | Echo's existing switches, unchanged (below) |
| "Ask Echo" on Goals, My Health, Subject Progress, Revision and Roadmap | only where Echo can open | the same; the button doesn't render otherwise |
| Your day's new Echo copy ("Tell Echo, or ask it.") | wherever Your day shows Echo | the same |
| `/nexus-concepts` | nobody in production | shown only in builds made with `NEXT_PUBLIC_NEXUS_CONCEPTS=1` (build time); a 404 otherwise |

Echo's switches are unchanged
([OWNER_GUIDE.md](../echo-focus-release/OWNER_GUIDE.md)):

- `NEXT_PUBLIC_ECHO_MODE`: off in production by default; `demo` on Vercel
  Previews and local builds; `on` only when the owner sets it.
- `NEXT_PUBLIC_ECHO_VOICE`, for voice.
- The Admin Center's runtime controls: who sees Echo, typing, voice and
  saving.

## Before merging

1. Read [13-FINAL-IMPLEMENTATION-REPORT.md](13-FINAL-IMPLEMENTATION-REPORT.md)
   and the limits in it.
2. Run the checks on a clean checkout:
   ```
   npm ci
   npm test                      # 1439 tests
   npx tsc --noEmit -p tsconfig.json
   npm run lint
   npm run check:classes
   npm run echo:bench            # 100% on both corpora
   ```
3. Optionally, run the browser suites. They need `npx playwright install
   chromium` once. The Echo suite also needs the speech model, a 79 MB
   download from huggingface.co: `npm run echo:models -- --model
   whisper-base-int8`.
   ```
   NEXT_PUBLIC_NEXUS_CONCEPTS=1 npx next build && npm run test:e2e:nexus
   npm run test:e2e:echo
   npm run test:e2e:project-one
   ```
   On a Saturday, three existing checks in the goals, habits and roadmap
   suites fail on `main` too. See
   [10-TEST-RESULTS.md](10-TEST-RESULTS.md#failures-and-what-they-were).

## On the Vercel Preview

Echo is in the demo there by default. In `/demo`, check:

1. **Short Term Goals** shows its goals in category groups, with a row of
   category choices.
2. **Set a goal with Echo** opens Echo on its home, with "For example: I want
   to run 30 km this week". Type that and press Review. The card says "New
   goal", Health, Distance run, "My Health, automatically" and "30 km".
   Confirm.
3. In Echo, **"I ran 4 km today"**. The sample already has a run today, so
   Echo asks "Add to what's there, or make it the total?" Choose Add. The
   review shows "Saving this would also move: Run 30 km this week: … of 30
   km". Confirm. The outcome shows "Connected progress".
4. Press **Record something else**, then **"Add another two kilometres"**.
   The review says it was read as "I ran another 2 km today".
5. **"How much have I studied this week?"** gives an answer card, and nothing
   is proposed.
6. Switch to Dark, and narrow the window to a phone's width. Nothing runs off
   the side.
7. Optionally, set `NEXT_PUBLIC_NEXUS_CONCEPTS=1` on the Preview only, to see
   the three concepts at `/nexus-concepts`.

## On production

- With Echo off (the default), students get the Goals changes only. There is
  nothing else to check.
- With Echo on for accounts, repeat steps 2 to 5 with a test account. Saves go
  through `echo_commit` as before.
- **Tabs open across the deploy:** a review prepared before the deploy is
  refused when saved: "This was prepared by another version of Echo. Say it
  again." The student says it again. Nothing is half-saved.

## Rolling back

Revert the merge and redeploy. There is no data migration to undo. Goals
created with the new metrics stay in the snapshot. The older version reads a
metric it doesn't know as kept by hand: the title, target and category stay,
nothing is lost, and nothing breaks. When NEXUS is deployed again, those
goals measure themselves again. See
[09-DATA-GUARDIAN-COMPATIBILITY.md](09-DATA-GUARDIAN-COMPATIBILITY.md).
