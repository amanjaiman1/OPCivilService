# Session persistence

## Two kinds of Focus data

| Data | Where | Synced | Written |
| --- | --- | --- | --- |
| The active session | `upsc-chronicle-focus:<account>` in this device's storage | No | On every change, and a heartbeat (`seenAt`) every 30 s and when the page hides or goes. Never per tick |
| Preferences | `profile.focus.prefs` | Yes, with the profile | When the person changes them or starts a session |
| Finished sessions | `profile.focus.sessions` | Yes, with the profile | Once when a session ends; again when its credit changes |
| Journal credit markers | `journal[].focusCredits` | Yes, inside the journal day | With the credited minutes, in the same record |
| This device's credit receipts | `upsc-chronicle-focus-credits:<account>` | No | When this device credits a session (last 500) |

Active timers are device-local on purpose: a single timer across devices
needs an owner the server can enforce, and this app's sync has none (see
CONCURRENCY_AND_IDEMPOTENCY.md). History is synced.

## Why inside `profile`

A new top-level snapshot key would be erased by older versions of the app:
they rebuild the snapshot from the keys they know, and the three-way merge
reads a key they dropped as a deletion. Older versions keep every profile
field they don't know (`normalizeProfile` spreads the profile), and every
journal field they don't know (`toDraft` and `prepareJournalDraft` spread
the entry). So `STORE_VERSION`, Data Guardian's `APP_SNAPSHOT_SCHEMA` (both
20) and the snapshot keys are unchanged, and no migration is needed.
`tests/focus-integrity.test.ts` (14) edits a day the way an older client
does and merges it: the markers and history survive.

## Shape and validation

`FocusAccountData { v: 1, prefs?, sessions? }`. A record is about 740 bytes
for a credited Pomodoro with a noted distraction (no ticks or segments are
kept, only totals, days, distractions and the credit). Every read goes through `readFocusData`: malformed records are
dropped (an "applied" credit naming no days isn't believed), duplicates
kept once, preferences out of range fall back to defaults, a deleted
subject is handled at use. The device's active session is read only if it
names this account and this format version.

## Retention

Nothing is pruned automatically. A heavy user (6 sessions a day) adds about
1.6 MB a year to the profile; the person can delete history items (Focus
details only). See KNOWN_LIMITATIONS.md for the size trade-off.

## Account deletion and sign-out

Deleting the account, or erasing it from this device, removes its snapshot
(profile and journal included) as before, and now both Focus device keys
too (`ACCOUNT_KEY_PREFIXES` in `lib/account/scope.ts`). Signing out leaves this device's keys for that account, like the
rest of its data, so a session started before signing out is there when the
same account returns; another account never reads them (keys are per
account, and the stored session names its account).
