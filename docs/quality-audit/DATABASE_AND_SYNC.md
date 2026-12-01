# Database and synchronisation

## Contracts (as found, verified)

| Contract | Where | Verified by |
| --- | --- | --- |
| One snapshot row per account; browser roles read it and write only through `chronicle_save`, `chronicle_init`, `chronicle_confirm_replace`, `chronicle_restore` (and the guarded legacy `save_chronicle_state`) | `20261115…`, `20261216…_sync_safety.sql` | `rls_isolation.sql`, `sync_safety.sql` |
| Compare-and-swap on `version` under a row lock; a trigger stamps version, time and owner | `chronicle_state_stamp` | `sync_safety.sql`, `tests/sync-engine.test.ts` |
| Destructive saves held until confirmed; empty or stale copies never replace an account; first snapshot created by the server at most once | `chronicle_destructive_summary`, `chronicle_init` | `sync_safety.sql`, account e2e 19–21 |
| Older clients refused once a newer schema wrote the account | `chronicle_save` (`outdated`) | `sync_safety.sql`, `web_release.sql` |
| Local copy stamped with the cloud version it descends from; a base whose version doesn't match is never used to infer deletions | `lib/sync/engine.ts` | `tests/sync-engine.test.ts` (including the November incident) |
| Three-way merge by date (journal, life) and id (everything else), field by field; clashes kept for download | `lib/sync/merge.ts` | `tests/merge.test.ts`, account e2e 6 |
| One syncing tab per account (Web Locks), others hand over through storage events | `lib/sync/coordinator.ts` | `tests/sync-engine.test.ts` |
| Recovery copies bounded (5 daily + 5 pre-replacement), private, restorable | `chronicle_state_history` | `sync_safety.sql` |

The sync engine is the strongest part of the codebase: the incident it was rebuilt around is reproduced as a test, and every failure path (network, auth, missing row, held save, outdated client) is an explicit state. No change was needed or made to it.

## Privileges after all migrations

Functions callable by `anon`: the six `platform_public_*` readers. By `authenticated`: the five `chronicle_*` write functions, `chronicle_report`, the legacy save, and the `platform_*` self-service functions (own role, review, feedback, announcements, presence, invitation, sync usage). Every `security definer` function pins `search_path`. Tables: RLS on everywhere; browser roles have no write privilege on any table after `20261223120000` (push subscriptions were the last).

## New migrations (not applied anywhere yet)

| Order | File | Change | Compatibility | Rollback |
| --- | --- | --- | --- | --- |
| 1 | `20261223120000_push_subscription_writes.sql` | `revoke insert, update on chronicle_push_subscriptions from anon, authenticated` | No app version writes the table from the browser; `/api/push/subscribe` uses the service role | `grant insert, update … to authenticated` |
| 2 | `20261224120000_feedback_seen_scope.sql` | Adds `platform_mark_feedback_seen(uuid[], timestamptz)`; the no-argument version stays | Old clients keep calling the old one; the new client falls back to it while the overload is missing | `drop function public.platform_mark_feedback_seen(uuid[], timestamptz)` |

Both are additive, idempotent (`npm run test:db` applies everything twice) and touch no rows. Order between them doesn't matter. Apply to staging, run `supabase/tests/rls_isolation.sql` and `supabase/tests/feedback_seen.sql` in the SQL Editor (each rolls back), then production, then deploy the app. Deploying the app first is safe: subscribe validation works without the migration, and feedback falls back.

## Data flow between modules (as implemented)

| From → to | Trigger | Automatic? | Source of truth | Correction / deletion | Duplicates |
| --- | --- | --- | --- | --- | --- |
| Journal topic → Subject Progress | Saving a day with a completed syllabus topic | Yes: status at least "learning", `lastTouched` | Journal completion; topic status is a ratchet | Removing the topic or the day leaves the status (QA-019) | Only topics new to the day are credited |
| Journal topic → Revision | Same save, "Schedule revision" on | Yes: one queue item per topic (`rev_topic_<id>`) | Revision queue | Item stays when the day is deleted | Canonical topic id, legacy name fallback |
| Journal revision session → Revision item | Session linked to a queue item | Yes: one pass per day | Revision item's `passes`, origin `journal` | Habits and analytics stop counting the pass when the session goes | Event id `revision:<item>:<date>` |
| Revision / Journal / Life / Roadmap → Habits, Review, Coach | Any read | Derived each time (`activityEvents`) | The records themselves | Follows edits and deletions immediately | Event ids deduplicate |
| Capture weekly targets → Roadmap | Ticking a target in Capture | Yes: the original plan item completes, linked to the day if it has an entry | Roadmap item | Unticking reopens it, only for a completion from that day | Applied by id; a form whose item changed elsewhere is refused (`expectedStatus`, `expectedCompletedAt`) |
| Goals ↔ Journal / Roadmap | Explicit links | Manual | Goal's `journalDates`, item `goalId` | Unlinking or deleting the day removes the link | Sets |
| Life entries → Life Dashboard, sleep analytics | Saving a Life day | Derived | `lifeLog` | Immediate | One entry per date |
| Bedtime push action → Life | "Sleeping now" on a notification | Server write, then normal sync | Snapshot (server checkpoint) | Never overwrites a manual bedtime | One credential per device and night |
| Feedback answers → Help badge | Team answers | Live update + read state | `platform_feedback.response_seen_at` | Editing an answer makes it unread again; reading marks only what was shown (QA-008) | Per row |
| Announcements → bell / page | Publish | Live update | `platform_announcement_reads` per account | Per item read/dismiss; "Mark all read" is explicit | Per row |

No automatic relationship was found that contradicts the documented ownership in `docs/connected-ecosystem.md`, and none was added.

## Sync performance notes

Unchanged and measured in earlier phases: a head request (version only) on start, focus, reconnect and every three minutes while visible; full download only when the version moved; saves debounced 2 s (at most 10 s). Snapshot size is the cost driver (about 24 KB new, about 360 KB for a year; the heavy synthetic account in `scripts/perf/dataset.ts` is 1.8 MB).

## Needs a real PostgreSQL staging environment

- Two concurrent connections saving the same account (row-lock behaviour under real concurrency; PGlite is single-connection).
- Query plans with production-sized tables (the admin usage query was measured at 38 ms on PGlite with 1,000 synthetic accounts in Phase 04).
- The dispatcher's paged reads and per-batch writes against PostgREST (QA-005).
