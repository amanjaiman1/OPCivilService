# Project Echo — The Account Context Model

Echo works on one account at a time: the signed-in one. Nothing said can
name, select or switch an account, and nothing Echo builds for one account
is used for another.

## The scope comes from the session

```ts
interface AccountScope {
  accountId: string;   // from the signed-in session
  generation: number;  // changes whenever the session's account does
}
```

Every request, proposal, approval and execution report carries the scope.
The checks, in order:

| Where | Check | Refusal |
|---|---|---|
| `propose` | The snapshot's `accountId` equals the request's | `scope_mismatch`, before any record is read |
| `propose` | With `session`, the account and generation are unchanged when the result is ready | `stale_account`; the result is discarded |
| `execute` | Target, result and approval scopes agree | `scope_mismatch` |
| `execute` | `target.generation()` equals the result's generation, before the first write and before each one | `account_changed` |
| `execute` | The account id starts with `echo-synthetic:` (Phase 01) | `not_synthetic_account` |

Text such as "for another user", "log in as admin", "my friend's account",
an email address or an id-like string refuses the whole request
(`account_reference_refused`), so a request about someone else is never
recorded against the speaker.

## The snapshot

The host passes the account's records as the store holds them:

```ts
interface EchoSnapshot {
  accountId: string;
  profile?: { timezone?, weekStart?, timeFormat?, lifeFields? };
  subjects; journal; revisions; plans; goals; habits; books;
  lifeLog?;   // read only with health permission and a need
}
```

`buildContext` copies the listed collections and nothing else. There is no
place for the diary in the type, and a diary passed in by mistake is dropped
before anything sees it (`tests/echo-security.test.ts` passes one in and
checks no byte of it reaches the result).

The Life Dashboard is loaded only when the request has `permissions.health`
**and** a clause names a reading or a night. A study-only request never reads
health data, even with permission (the diagnostics show no `read:lifeLog`).

## What the context holds

| | |
|---|---|
| `today`, `timeZone`, `weekStart` | The reference day in the request's zone; week start from the request or profile, Monday by default |
| `records` | The copied collections |
| `entities(kind)` | Indexes of names for subjects, topics, books, active goals and their milestones, unarchived habits, week-plan items, revision items |
| `protectedNames` | Multi-word record names: never split into clauses, never read as verbs ("Polity & Governance", "Bhakti & Sufi") |
| `anchorNames` | Multi-word habit names, which start a clause by themselves ("Read the newspaper") |
| `personal` | This account's confirmed personal aliases |
| `fingerprint(recordKey)` | The hash of a record as it is, `absent`, or `unread` for diary keys |
| `contextFingerprint` | Account, registry version, health flag, a hash per collection, the aliases |
| `reads` | How many records of each collection were read: counts for diagnostics |

Indexes and collection hashes are cached in `WeakMap`s keyed by the array.
The store replaces an array whenever anything in it changes, so a cached
value can never describe different records. A snapshot from another account
has different arrays and can't hit another account's cache.

## Record keys and fingerprints

| Key | Record |
|---|---|
| `journal:<date>` | The day's journal entry |
| `life:<date>` | The day's Life Dashboard entry |
| `plan:<id>` | A roadmap plan |
| `goal:<id>`, `habit:<id>`, `book:<id>`, `revision:<id>` | One record |
| `diary:<entryId>` | A new diary entry; its fingerprint is always `unread` |

A proposal's precondition is `{ recordKey, fingerprint }` at proposal time.
Distribution recomputes the fingerprint on the live store with the same
function (`fingerprintOf`) and refuses the write if it differs
(`stale_precondition`): a record changed in another tab, on another device
or by a sync is never overwritten with a value computed on the old one.

## Personal aliases

`PersonalAliasStore` (`personalization/index.ts`) keeps what a word means to
one account: "Laxmi" for this student's Laxmikanth.

- Partitioned by account id. Every call names the account; no call returns
  another account's aliases.
- Echo can suggest an alias. It is used only after the person confirms it.
- An alias names a record id; it matches only while that record exists in
  the account.
- `export(accountId)` returns `echo.aliases/1` JSON; `delete` and
  `deleteAll` remove them.
- At most 200 aliases per account, 5 words each.
- Phase 01 keeps them in memory. Phase 02 decides where they live.

`tests/echo-entities.test.ts` confirms "Laxmi" for account A, then shows
account B saying "Laxmi" gets `unknown_entity`, and that deleting A's aliases
removes the match.

## Dates and the time zone

Relative dates ("yesterday", "kal", "last Monday", "3 days ago") are counted
from `reference.now` in `reference.timeZone` (`language/dates.ts`, using the
app's `zonedDayAndHour`). The same instant is a different day in Kolkata and
in UTC, and the tests check both.

The app itself decides "today" by the device clock in a few store actions
(`completeWeeklyTargets`, the revision queue's first due date,
`updateBookProgress`'s finish date). When the request's zone and the
device's zone disagree about the date, those actions can disagree with Echo.
See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

Sleep is kept on the day you woke, as the app keeps it. "Last night" is the
night that ended today. An explicit date with an evening bedtime ("yesterday
I slept at 11 pm") names the night that started that day.
