# Concurrency and idempotency

## The guarantee, stated precisely

A session's minutes enter the journal at most once **per merged account
history**: every path below either refuses a second credit or merges two
copies of one credit into one. This rests on a marker kept in the same
journal record as the minutes, so the two can't be separated by storage,
sync, backup or an older client. It is not a server-enforced exactly-once
guarantee: there is no server-side owner for a credit, and none is claimed.

## Single device

| Case | Guard | Test (`tests/focus-integrity.test.ts`) |
| --- | --- | --- |
| Double click, repeated confirmation | The UI's in-flight flag, then the store re-plans: the record or the marker says credited → `already_credited` | 4–5 |
| Refresh after a local save | The minutes, marker and record reached storage together (`batchAccountWrites`); after reload the credit refuses again | 6 |
| Two tabs | Web Locks (`doordie-focus-credit:<account>`) where the browser has them; the tab re-reads storage before planning; the active session's revision refuses a change made from an older copy | 9 |
| The journal changed while the summary was open | `journal_changed`, nothing written, new totals shown | 11 |
| A failed write | All days are built and checked first; a failing day writes nothing | 19 |

## Sync and devices

| Case | What happens | Test |
| --- | --- | --- |
| Network down during sync | Saved on this device, `applied`; pushed once later; verified then | 7 |
| The cloud saved but the answer was lost | The retry meets a newer version, merges (identical change), and the cloud holds one credit | 8 |
| Two devices credit the same session offline | Same marker id on both; the merge keeps one marker and the minutes once | 10 |
| Two devices credit different sessions to one day offline | The study rows clash (rows have no ids). The merge keeps one side's rows and adds back the other side's own Focus credits, so both count once each; the clash itself is still reported to the person | 10b |
| An older app version edits the day | It keeps `focusCredits` and `profile.focus` (both are spread through); if a client ever dropped the marker, the record still refuses a second credit | 14 |
| A restored older backup | Minutes and record roll back together; the session can be credited again, but this device's receipt makes the summary ask first ("added on <date>… a backup may have been restored") | 15 |
| Signed out while a check was running | A late result can't write into the next account: the record isn't found there | 13 |

The merge rule is `withBothFocusCredits` in `lib/sync/merge.ts`: it applies
only to a journal day both devices changed, only when one side's rows were
kept whole, and only adds minutes for markers the kept side lacks (and the
base didn't have).

## Active sessions across devices

Not coordinated. Each device runs its own timers; two devices can run
sessions at the same time. That can't be prevented safely without a
server-side lock, which would need a new table and SQL (not part of this
phase). Instead, at credit time a session that overlaps an already
credited one by a minute or more is shown with its times and needs an
explicit tick ("Add it anyway only if it's separate time"). Within one
browser, tabs share the stored session, so a second session can't start.

## Not relied on alone

An in-memory flag, a disabled button, the device receipts, Web Locks and the
session id itself only help locally. What refuses a second credit everywhere
is the journal's own marker plus the synced record.
