# Echo & Focus: security and privacy review

Scope: the new database objects (`supabase/migrations/20261227120000_echo_focus_release.sql`), Echo's save path for signed-in accounts (`src/components/echo/account-host.ts`, `src/lib/echo-cloud.ts`, `src/lib/echo/orchestrator`, `src/lib/sync/engine.ts`), the runtime controls, the demo's help panel and the Tag Manager guard.

## The server

| Concern | How it's handled | Proven by |
|---|---|---|
| Who can call what | `echo_commit`, `chronicle_records` and `platform_my_features` are `security definer` with an empty `search_path`. Each acts only on `auth.uid()`, and only `authenticated` may execute them. `platform_features_for` and the trigger function are closed to every client role | `supabase/tests/echo_release.sql` (anon refused; a student can't ask for another account's features); `supabase/tests/platform_admin.sql` (every `platform_*` function opens to exactly its audience) |
| Switch-off takes effect at once | `echo_commit` reads the controls inside the transaction that writes, after taking the account row's lock. A client holding an old approval, or one that never re-read its controls, is refused (`disabled`) | SQL checks; `tests/echo-account.test.ts` (a stale client); release suite (Save waits mid-review) |
| A save applied twice | Every operation id is checked against `echo_receipts` under the account row's lock. Any overlap is answered `replayed` and nothing is written. The receipts are inserted in the same transaction as the snapshot, and the primary key `(user_id, operation_id)` would refuse a duplicate even without the lock, rolling back the whole save | SQL checks (a second press, a retry on the old version, an overlapping batch); unit tests (parallel presses, a lost answer, no answer at all); release suite (double press, lost answer) |
| A stale copy saved over a newer one | `echo_commit` calls `chronicle_save`, so the version check (compare-and-swap) applies. A conflict writes nothing; the client re-proposes on the newer records | SQL checks; unit and release tests (two devices end on 255) |
| A save that removes records | `chronicle_save`'s destructive-change guard. A save it would hold is raised as a private error inside a sub-block, so the hold row and its log entry roll back, and the answer is `refused`. Nothing is left waiting for a decision | SQL checks (no hold, no `save_held` event) |
| Replaying an approval across a restore | `chronicle_recovery_marks` counts restores, kept by a trigger on `chronicle_sync_events` for the exact events `restored`, `replace_confirmed`, and `init_created` after a missing row. Clients can only add `client:`-prefixed events (`chronicle_report`), so they can't raise or lower the count; the table has no client grants. An approval carries the count it was given under; a higher count is `recovered` | SQL checks (the app's restore, Data Guardian's recovery, a confirmed replace, a re-created row; pruning the trail doesn't lower it); release suite |
| Abuse | 240 operations an hour and 600 a day per account; at most 48 per save; field lengths checked. An account's receipts stay under about 1.1 MB | SQL checks (both caps) |
| Reading other accounts | `echo_receipts` has row-level security (own rows only) and no insert, update or delete grant. `chronicle_records` reads only the caller's row, through an allowlist of record kinds, at most 64 keys | SQL checks (a student reads no other receipts, can't insert one, reads only their own snapshot) |
| Account deletion | Receipts and the recovery count are deleted with the account (`on delete cascade`) | SQL checks |

**What the server doesn't do.** `echo_commit` authorises and records a save. It doesn't re-derive the change from the proposals. A modified client could send any snapshot through it, exactly as it already can through `chronicle_save`, the ordinary sync path, since `20261216120000_sync_safety.sql`. The release adds no capability beyond writing receipts, which are bounded ids. The version check, the schema guard and the destructive-change guard apply to both paths.

## The client

- **Real accounts are never disguised.** A real account is written only through an `AccountTarget`. The Distribution Agent refuses one without a server behind it (`server_authority_missing`), and one whose id isn't a Supabase UUID (`scope_mismatch`); a synthetic id can never be one. A synthetic target still requires the synthetic prefix, and a `production` target is still refused. `ECHO_CONFIG.productionExecution` stays the literal `false`. Proven in `tests/echo-account.test.ts` and the existing execution tests.
- **The demo stays the demo.** The demo's host serves only the demo, with no account active. The account host serves only a signed-in account under its own id, in a build with `NEXT_PUBLIC_ECHO_MODE=on`, with no demo mounted and that account active in the tab. Each host checks this before every step.
- **The account isn't touched until the server has saved.** Execution writes to a working copy (`createScratchChronicle`), never to the store, storage or the cloud. Only a save the server answered `saved` is folded into the account.
- **One tab saves.** Only the tab that holds the account's sync lock can run a save. Others are told so and save nothing (release suite). A browser without Web Locks lets every tab sync on its own, as before; the server's version check and receipts still keep their saves apart.
- **No new secrets.** No service-role key, API route or environment secret was added. No new dependency was added.

## Duplicate prevention and cross-device: the evidence

| Case | Result | Where |
|---|---|---|
| Double press of Save | One commit; applied once | release suite; unit |
| Same approval executed again | `already_applied`; nothing sent | unit |
| Answer lost after the server saved | The retry is answered `replayed`; applied once; the next sync brings it | release suite (`route.fetch` then abort); unit |
| No answer at all | "Unconfirmed", never "saved"; the same request later is "already recorded" | unit |
| Two devices add 30 and 45 to 180 | 255; the second save is worked out again on 210 and its yes carried over | SQL; unit; release suite |
| Another save between this device's sync and its commit | Conflict, nothing written; re-proposed with the same operation id; 255 | unit; SQL |
| An edit made while the save is with the server | Kept, and synced after | unit; `tests/sync-exclusive.test.ts` |
| Second tab | Refused, saves nothing | release suite |
| Retried increment from the other device | `replayed`; still 255 | SQL; unit |
| Approval expired (15 minutes) | Refused; "Prepare again" | existing Echo suite |
| Restore between review and Save | Refused; fresh confirmation; then saved once | SQL; release suite |
| An operation saved before a restore | Never applied again by a retry | SQL |
| Focus credit twice, two tabs, two devices, older backup | Credited once; an older backup asks before crediting again | `tests/focus-integrity.test.ts` |

At most once per operation is shown. Exactly-once is not claimed (README → Known limits).

## Privacy

| What | Where it goes |
|---|---|
| What the student types or says | Nowhere. The transcript and the proposals stay in the tab's memory. A unit test checks the words never appear in what is sent to `echo_commit` |
| Audio | Held in memory while recording, dropped once transcribed; never sent (unchanged; voice is off for accounts at stage 2) |
| The records Echo changes | The account's snapshot, sent to `echo_commit` exactly as every sync save sends it |
| Operation metadata | `echo_receipts`: operation id, batch id, record key (a type with an id or a date, such as `journal:2026-12-02` or `habit:<id>`), a fingerprint hash, the input kind and the version. No words. Kept 7 days |
| The sync trail | One `echo_saved` event per save, with the number of operations and the input kind |
| Diary | Echo never reads diary contents into what it interprets. A diary entry the student asks for is shown word for word before saving. The read-back compares the new entry's digest, not its text |
| Health readings | Read only when allowed for the sitting, as before |
| Runtime controls | `platform_my_features` returns four booleans, Focus's and a count. Nothing about the student is sent to get them |
| The demo | Sends nothing: the release suite records every request and finds none to the database or the feedback API, including from the help panel |
| Google Tag Manager | Never in the app's pages. Proven in the browser with a stand-in container and network recording. A control run shows that with no container in the page the same link moves within the page, so the full page load seen with one comes from the guard. Owner settings for a second layer: OWNER_GUIDE.md section 7 |
