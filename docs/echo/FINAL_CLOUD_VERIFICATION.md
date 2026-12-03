# Final cloud verification

"Verified" means the cloud's copy was read back and holds exactly the change. A successful save is not reported as verified. Earlier detail: [CLOUD_VERIFICATION.md](CLOUD_VERIFICATION.md).

## Echo

| Ending | Meaning |
|---|---|
| `applied_locally` | The target has no cloud (the demo, a test target) |
| `pending_sync` | The push wasn't confirmed; sync carries it later |
| `content_verified` | Storage and the cloud's copy both hold exactly the change: only the allowed paths changed (`agents/readback.ts`), lists compared by id, nothing else in the collection moved |
| `conflicted` | After the push, the cloud's record differs from the device's (another device changed it) |
| `verification_failed` | The read-back found something other than the change |

Where each was exercised:

| Where | Result | Evidence |
|---|---|---|
| Developer lab: in-memory cloud with the app's real sync engine | All 10 Phase 03 demo actions end `content_verified`, typed and by voice | `npm run test:e2e:echo-lab` 15/15 (run on `ae62625`) |
| Unit tests | `pending_sync`, `conflicted` and failed read-backs | `tests/echo-phase03-*.test.ts` |
| The demo in the app | Outcomes say the change was recorded in the demo; none claims the cloud | Echo browser suite: "one press of Save records all six in the demo, never claiming the cloud" |
| Real Supabase | **Not exercised.** Echo refuses every non-synthetic account (`productionExecution: false`) | — |

## Focus

A credit is checked by reading the account's row from the cloud (`readCloudJournal` in `focus-summary.tsx`, the transport's `fetch()`) and comparing the day's minutes and marker (`checkCredit`): `verified` or `conflicted` with the difference shown. Verified in the browser against the mock Supabase ("the journal credit shows before and after, and is confirmed by the cloud's copy", Focus suite 15/15). Not run against a real Supabase project in this phase.

Each check reads the whole row (the transport has no narrower read). That matters for the free tier's egress: see `FINAL_ZERO_COST_REPORT.md`.

## Backup restore (not Echo or Focus)

The app's restore check (`cloudMatches()` in `src/components/layout/data-backup.tsx`) compares record counts and a version increase, not content. A restore could be reported as matching while the content differs. Independent P1, not redesigned in this phase (`ISSUE_REGISTER.md` #13); it doesn't affect Echo's or Focus's own verification.

## What to check on a real deployment

With a Preview that has its own database (never the production one) and Focus set to `on`: finish a short session, credit it, and confirm the summary says "Confirmed: the cloud copy of your journal holds this session's minutes"; then edit the same day on a second device before crediting another session and confirm the summary reports the difference instead of "confirmed".
