# Final Data Guardian compatibility

Data Guardian (the separate DoOrDie-DataGuardian repository) was not changed and needs no change. Earlier detail: Echo's [DATA_GUARDIAN_COMPATIBILITY.md](DATA_GUARDIAN_COMPATIBILITY.md) and Focus's [DATA_GUARDIAN_COMPATIBILITY.md](../focus/DATA_GUARDIAN_COMPATIBILITY.md).

## What Focus and Echo store, and where

| Data | Where | In every snapshot and backup |
|---|---|---|
| Focus history and preferences | `profile.focus` | Yes, inside the profile |
| Focus credit markers | `journal[].focusCredits`, in the same day as the minutes | Yes |
| Focus's running session | This device's storage only | No, on purpose: a restore never restarts a timer |
| Echo receipts (7 days, at most 200) and personal words (at most 200) | `profile.echo` | Yes |
| Echo transcripts, audio, proposals, approvals | The tab's memory only | No, never stored |

## Checked on the final tree

| Check | Result |
|---|---|
| `STORE_VERSION` (`src/lib/store.ts`) and `APP_SNAPSHOT_SCHEMA` (`src/lib/data-guardian/formats.ts`) | Both still 20: no snapshot schema change |
| SQL or migrations added by this branch (`git diff origin/main...HEAD`) | None |
| `npm run test:db` (schema, migrations twice, isolation, sync safety, data guardian checks, on PGlite) | All passed |
| `npm run test:e2e:admin` (Data Guardian scenarios DG1–DG8) | 37/37 (run on `ae62625`; main's later merge changed only the home page) |
| Snapshot round trip with Focus data | `tests/focus-integrity.test.ts`, in the 940 passing unit tests |
| Restore of an older backup with Echo receipts | `tests/echo-phase03-safety.test.ts` |

## Restore behaviour

- Restoring an older backup removes later Echo changes together with their receipts, and later Focus credits together with their markers. Both stay consistent: what's gone is no longer "applied".
- A Focus session whose credit was rolled back can be credited again, only through the normal confirmation; the device that credited it first says it was added before and asks.
- Echo approvals are never stored, so a restore can't revive one on a later page load.

## Not verified

- A full disaster recovery through the Data Guardian repository (its encrypted backups and recovery plans). It handles each account's row as a whole, so nothing in it depends on Focus or Echo.
- A restore against a real Supabase project.
- The app's restore check compares record counts, not content (`ISSUE_REGISTER.md` #13, independent of Focus and Echo).
