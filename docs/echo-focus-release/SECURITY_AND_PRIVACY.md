# Echo & Focus: security and privacy review

Scope: the new database objects (`supabase/migrations/20261227120000_echo_focus_release.sql`), Echo's save path for signed-in accounts (`src/components/echo/account-host.ts`, `src/lib/echo-cloud.ts`, `src/lib/echo/orchestrator`, `src/lib/sync/engine.ts`), the runtime controls, the demo's help panel and the Tag Manager guard.

## The trust boundary

`echo_commit` runs inside the database as the signed-in user (`auth.uid()`, from the session's signed token) and reads and writes only that user's rows. Everything else in a request is the client's claim: the snapshot, the operations, the recovery count, the approval's time, the input kind and the device name.

What the server decides on its own, whatever the client sends:

- whose account it is (the session), and that the account exists;
- whether Echo saving and the named input are on for that account now (the Admin Center's controls, read inside the transaction);
- whether an operation id was saved before (its receipts, under the account row's lock);
- whether the snapshot replaces the version the save names (`chronicle_save`'s compare-and-swap), from an app no older than the account's data;
- whether the save would remove a large share of the records (`chronicle_save`'s destructive-change guard);
- whether the recovery count is the account's own, and the approval's time within a day of the server's clock;
- how many operations the account has saved in the past hour and day;
- that the operations are in Echo's own forms, and that the snapshot changes only what its operations can.

What it can't decide, and doesn't claim to: that the snapshot holds exactly the change the person approved. The server never sees the person's words or their approval, and doesn't rebuild the change from them. The same user can already replace their whole snapshot through `chronicle_save`, the ordinary sync path (since `20261216120000_sync_safety.sql`), under the same version, schema and destructive-change guards. So `echo_commit` grants no write the account didn't already have. A client that misstates its operations can still change the records those operations name, and the time, count and input it sends are its own word. That client is the account owner's own app, acting on the owner's own data. Against a client that is honest but stale, repeated, paused, faulty or misled, the checks hold, and this release proves each one (below).

Doing more would mean the server re-deriving every change from the words, which would need Echo's interpreter on the server and `chronicle_save` closed to the app. Both are outside this release. Exactly-once execution is not claimed: what is proven is at most once per operation (README → Known limits).

## Adversarial review of `echo_commit`

Each attack was run against the real function in Postgres (PGlite), and each guard was then removed on purpose to confirm its test fails without it.

| Attack or failure | What the server does | Proven by |
|---|---|---|
| Another account's records | Impossible to name: every read and write is keyed by `auth.uid()`. `platform_features_for(uuid)` and the helper functions are closed to every client role. Not signed in: refused | `echo_release.sql` (accounts apart, anon refused); `platform_admin.sql` |
| A save from an account outside the audience, or with saving or the input switched off | `disabled`, nothing written. The controls are read inside the writing transaction, after the row lock, so an approval on screen when saving was switched off can't land | `echo_release.sql`; `echo-account.test.ts`; release suite (paused mid-review; voice sent while voice is off) |
| The same save again: a second press, a retry after a lost answer, another tab | Every operation already saved: `replayed`, nothing written. Checked before the switches, so a retry after Echo was turned off still learns its first try went through | `echo_release.sql`; unit; release suite (double press, lost answer) |
| A batch only partly saved before (saved operations mixed with new ones) | `conflict`, nothing written, naming the saved part. The app works the request out again on the records as they are now, where the saved part is already there. Before this review the whole batch was answered `replayed`, and the app would have called the unsaved part "Already recorded" | `echo_release.sql` (mutation: answering `replayed` fails it); `echo-account.test.ts` |
| A stale copy saved over a newer one | `chronicle_save`'s version check: `conflict`, nothing written | `echo_release.sql`; unit; release suite (two devices end on 255) |
| Concurrent saves, Echo's or the ordinary sync's | One at a time per account: both take the account row's lock (`for update`) before deciding anything, so the second sees the first's version and receipts. The receipts' primary key `(user_id, operation_id)` would refuse a duplicate even without the lock, rolling the whole save back | By construction; two devices and parallel presses in unit and release tests. PGlite has one connection, so two truly simultaneous transactions weren't run |
| A made-up recovery count, higher than the account's | Refused as `recovered`. The server now takes only the account's exact count. Before this review it refused only a lower count, so any high number passed | `echo_release.sql` (a count of 5, and none at all; mutation fails it); release suite (direct call with the account's own token) |
| A restore since the approval (any restore path) | Lower count: `recovered`; the student confirms again | `echo_release.sql`; release suite |
| The database itself put back to an earlier point | The account's count goes back too, so a device's count is now higher: `recovered`. The disaster-recovery step moves every count past any earlier one (DATA_GUARDIAN.md), and the test runs it as written | `echo_release.sql` |
| An approval given long ago, or a request replayed later | `expired` unless the approval's time is within a day of the server's clock. The app's own limit is 15 minutes on one clock; the server's day allows a device set to the wrong time zone, and stays well inside the 7 days receipts are kept, so any retry the server accepts meets the receipts of the save it repeats. Retries are checked before the time, so a late retry of a save that went through is still `replayed`, never `expired` | `echo_release.sql` (two days old, two days ahead, none; nine and a half hours off saves); unit; release suite |
| Receipts expiring | Kept 7 days, swept on each save. An approval older than a day is refused, so no save can outlive its receipts. A change saved more than a week ago and asked for again is a new request with a new operation id, confirmed afresh | `echo_release.sql` (a week-old receipt swept) |
| Malformed operation metadata | Refused (`22023`, nothing written) unless each operation is exactly four fields: an id of 22 hex digits, a batch `eb_` and 22, a record key `kind:id` (or the proposal's own id) with no control characters and at most 300 characters, and a fingerprint of 22 hex digits, `absent` or `unread`. One batch per save, no id twice, 1 to 48 operations. A diary record's fingerprint must be `unread`, so no hash of a diary entry's words can reach the server. Extra fields, such as the words said, are refused | `echo_release.sql` (17 malformed requests); `echo-commit-scope.test.ts` (every operation Echo makes across the corpora passes); release suite (direct calls) |
| A snapshot changing what its operations can't | `out_of_scope`, nothing written, naming the parts. Never: selection, sleep, exercise, milestones, the coach, the theme, transparency, the sleep prompt, notification settings and state. The profile: only its Echo part. The diary: only with a diary operation. Health days: anything with a health operation, otherwise only the file links on them. File records: only ever fewer, each unchanged. A part left out counts as changed, since `chronicle_save` would drop it. The check runs only when the save would replace the current version | `echo_release.sql` (notifications, a rename, the theme, the diary and health days rewritten by a study save, a part left out, a file added or edited, the old wipe); `echo-commit-scope.test.ts` (304 executed corpus cases across every Echo writer stay inside the rule, including the store's own file tidying); unit (a faulty app); release suite (a copy reaching beyond its change, and a direct call) |
| A save that removes many records | `refused`, with the destructive guard's summary; the hold it would have left is rolled back, so nothing waits for a decision | `echo_release.sql` |
| Flooding | 240 operations an hour and 600 a day per account; at most 48 a save. An account's receipts stay under about 1.1 MB | `echo_release.sql` |
| The account deleted while its sign-in lasts | `missing`: there's no row to save over, and nothing is written. Receipts and the recovery count go with the account (`on delete cascade`) | `echo_release.sql` |
| Writing receipts or recovery counts directly | No grant: receipts are readable by their owner only (row-level security) and writable only inside `echo_commit`; recovery counts aren't readable or writable by any client role. The sync trail's client events are a fixed list and can't move the count | `echo_release.sql` |

The guards removed on purpose: the exact count, the approval window, the scope check, the partial-overlap answer, the id form and the diary fingerprint rule. Each removal made `npm run test:db` fail on the matching check.

## The client

- **Real accounts are never disguised.** A real account is written only through an `AccountTarget`. The Distribution Agent refuses one without a server behind it (`server_authority_missing`), and one whose id isn't a Supabase UUID (`scope_mismatch`); a synthetic id can never be one. A synthetic target still requires the synthetic prefix, and a `production` target is still refused. `ECHO_CONFIG.productionExecution` stays the literal `false`. Proven in `tests/echo-account.test.ts` and the existing execution tests.
- **The demo stays the demo.** The demo's host serves only the demo, with no account active. The account host serves only a signed-in account under its own id, in a build with `NEXT_PUBLIC_ECHO_MODE=on`, with no demo mounted and that account active in the tab. Each host checks this before every step.
- **The account isn't touched until the server has saved.** Execution writes to a working copy (`createScratchChronicle`), never to the store, storage or the cloud. Only a save the server answered `saved` is folded into the account.
- **One tab saves.** Only the tab that holds the account's sync lock can run a save. Others are told so and save nothing (release suite). A browser without Web Locks lets every tab sync on its own, as before; the server's version check and receipts still keep their saves apart.
- **The count and the time it sends are its own.** The app stamps each proposal with the recovery count it read, refuses to send when a fresh read differs (lower or higher), and sends the approval's time from the same clock the 15-minute limit uses.
- **Every outcome is said as far as it went.** FLOW's Done screen shows a signed-in account's save as the server left it: verified, saved but not read back, saved while a record changed elsewhere, already recorded, not confirmed (never "Nothing was saved" when the answer didn't come), or nothing saved with the server's reason (paused, restored meanwhile, changed elsewhere, refused, expired, paused for now, update needed). Proven in `tests/flow-echo.test.ts` and in the browser (release suite, screenshots in `evidence/`).
- **No new secrets.** No service-role key, API route or environment secret was added. No new dependency was added.

## Duplicate prevention and cross-device: the evidence

| Case | Result | Where |
|---|---|---|
| Double press of Save | One commit; applied once | release suite; unit |
| Same approval executed again | `already_applied`; nothing sent | unit |
| Answer lost after the server saved | The retry is answered `replayed`; applied once; shown as "Already recorded" | release suite (`route.fetch` then abort); unit |
| No answer at all | "Not confirmed yet", never "saved" or "nothing was saved"; Check again reads the account first, then the change saves once | release suite; unit |
| Two devices add 30 and 45 to 180 | 255; the second save is worked out again on 210 and its yes carried over | SQL; unit; release suite |
| Another save between this device's sync and its commit | Conflict, nothing written; re-proposed with the same operation id; 255 | unit; SQL |
| A batch partly saved before | Conflict naming the saved part; nothing written | SQL; unit |
| An edit made while the save is with the server | Kept, and synced after | unit; `tests/sync-exclusive.test.ts` |
| Second tab | Refused, saves nothing | release suite |
| Retried increment from the other device | `replayed`; still 255 | SQL; unit |
| Approval expired (15 minutes in the app, a day at the server) | Refused; "Prepare again" in the app, `expired` at the server | Echo suite; SQL; release suite |
| Restore between review and Save | Refused; fresh confirmation; then saved once | SQL; release suite |
| An operation saved before a restore | Never applied again by a retry | SQL |
| Focus credit twice, two tabs, two devices, older backup | Credited once; an older backup asks before crediting again | `tests/focus-integrity.test.ts` |

## Privacy

| What | Where it goes |
|---|---|
| What the student types or says | Nowhere. The transcript and the proposals stay in the tab's memory. A unit test checks the words never appear in what is sent to `echo_commit`, and the server now refuses an operation carrying any field beyond its four |
| Audio | Held in memory while recording, dropped once transcribed; never sent (unchanged; voice is off for accounts at stage 2) |
| The records Echo changes | The account's snapshot, sent to `echo_commit` exactly as every sync save sends it |
| Operation metadata | `echo_receipts`: operation id, batch id, record key (a type with an id or a date, such as `journal:2026-12-02` or `habit:<id>`), a fingerprint hash (never of a diary entry: those are `unread`), the input kind and the version. No words. Kept 7 days |
| The approval's time | Sent with each save and checked, not stored |
| The sync trail | One `echo_saved` event per save, with the number of operations and the input kind |
| Diary | Echo never reads diary contents into what it interprets. A diary entry the student asks for is shown word for word before saving. The read-back compares the new entry's digest, not its text |
| Health readings | Read only when allowed for the sitting, as before |
| Runtime controls | `platform_my_features` returns four booleans, Focus's and a count. Nothing about the student is sent to get them |
| The demo | Sends nothing: the release suite records every request and finds none to the database or the feedback API, including from the help panel |
| Google Tag Manager | Never in the app's pages. Proven in the browser with a stand-in container and network recording. A control run shows that with no container in the page the same link moves within the page, so the full page load seen with one comes from the guard. Owner settings for a second layer: OWNER_GUIDE.md section 7 |
