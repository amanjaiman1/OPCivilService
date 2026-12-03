# Project Echo — The Action Protocol

Three versioned shapes cross the confirmation boundary: the proposal
(`echo.action/1`), the approval (`echo.approval/1`) and the execution report
(`echo.execution/1`). Types are in `src/lib/echo/types.ts` and
`actions/protocol.ts`.

## The proposal: `echo.action/1`

A proposal carries everything needed to show a change, approve it and apply
it later without interpreting anything again. A real one, for "Yesterday I
studied two more hours of Polity" on a synthetic account that holds 3 hours
of Polity yesterday:

```json
{
  "protocol": "echo.action/1",
  "proposalId": "ep_0e6870141b903623c84322",
  "batchId": "eb_00386b7fed51f43d92d660",
  "changeKey": "c0.0",
  "scope": { "accountId": "echo-synthetic:medium-a", "generation": 1 },
  "registryVersion": "2026-12-01.1",
  "module": "journal",
  "fieldId": "journal.study.minutes",
  "action": "journal.day.apply",
  "operation": "increment",
  "category": "add",
  "recordKey": "journal:2026-11-24",
  "writeGroup": "journal:2026-11-24",
  "source": { "clauseIndex": 0, "text": "Yesterday I studied two more hours of Polity", "span": [0, 44] },
  "existing": { "kind": "number", "value": 180, "unit": "minute" },
  "proposed": { "kind": "number", "value": 300, "unit": "minute" },
  "delta": { "kind": "number", "value": 120, "unit": "minute" },
  "unit": "minute",
  "effectiveDate": "2026-11-24",
  "evidence": {
    "intent": ["anchor:study"],
    "entities": [{ "role": "subject", "id": "polity", "tier": "alias", "score": 0.92, "evidence": ["alias:polity"] }],
    "date": "yesterday"
  },
  "state": "valid",
  "reasons": [],
  "warnings": [],
  "requiresConfirmation": true,
  "preconditions": [{ "recordKey": "journal:2026-11-24", "fingerprint": "1c390840d825c3ec9e5df8" }],
  "dependsOn": [],
  "idempotencyKey": "0e88c61c292cbeeee55ab1",
  "downstream": [
    { "module": "journal", "effect": "habit_evidence" },
    { "module": "journal", "effect": "goal_measure" },
    { "module": "journal", "effect": "performance_review_figures" },
    { "module": "journal", "effect": "coach_evidence" }
  ],
  "sensitive": false,
  "options": [],
  "params": { "action": "journal.day.apply", "date": "2026-11-24", "studyMinutes": { "subjectId": "polity", "minutes": 120, "mode": "append-row" } }
}
```

### States

| State | Meaning | Has `params` |
|---|---|---|
| `valid` | Can be approved and applied | yes |
| `invalid` | Breaks a rule the app enforces, or isn't allowed | no |
| `ambiguous` | One of the `options` will settle it (add or set, which record, which date, a near spelling) | no |
| `needs_info` | Something wasn't said (a subject, an amount, a unit, a known record) | no |
| `conflicting` | Two things said can't both be kept | no |
| `duplicate` | Said twice in one request | no |
| `noop` | Already recorded, already completed, or already applied | no |

Every proposal has `requiresConfirmation: true`. There is no state in which
Echo applies anything by itself.

### Operations

`create`, `increment`, `replace`, `append`, `complete`, `check`, `correct`,
`noop`. A replacement that lowers a value carries the warning
`reduces_existing_value`, so a reduction is always shown as one.

### Clarifications

An ambiguous or incomplete proposal lists options:

```json
{ "id": "c0.0:mode:add", "label": "Add 2 h to the 5 h already recorded (7 h)", "choice": { "kind": "mode", "mode": "add" } }
{ "id": "c0.0:mode:set", "label": "Make it 2 h in total (it is 5 h now)", "choice": { "kind": "mode", "mode": "set" } }
```

The answer goes back on the same request as
`clarifications: [{ changeKey: "c0.0", choice: {...} }]`. Choices are
`mode`, `entity` (a role and a record id from this account), `date` (one of
the candidates offered) and `freehand_revision`. A clarification changes the
batch id, so the new proposals are a new batch.

### Ids

| Id | Hash of |
|---|---|
| `batchId` (`eb_…`) | account, request id, normalised text, context fingerprint, registry version, clarifications |
| `proposalId` (`ep_…`) | batch id, change key |
| `idempotencyKey` | account, request id, change key, field, target, mode, value, date, action, a digest of diary text |

The idempotency key doesn't depend on the records' state, so the same change
from the same request has the same key in any later batch. A resubmitted
request after its changes were applied comes back `noop` with
`already_applied`.

### Preconditions and dependencies

`preconditions` hold the record's fingerprint at proposal time; distribution
refuses to write if it changed. `dependsOn` lists earlier proposals in the
same request that this one builds on ("another hour" after "two hours of
Economy" depends on it). A proposal can't be approved without its
dependencies (`approve` returns `dependency_failed`).

## The approval: `echo.approval/1`

```json
{
  "protocol": "echo.approval/1",
  "batchId": "eb_00386b7fed51f43d92d660",
  "scope": { "accountId": "echo-synthetic:medium-a", "generation": 1 },
  "proposalIds": ["ep_0e6870141b903623c84322"],
  "digest": "1b1816d0b700d2ea97b3e7",
  "approvedAt": "2026-11-25T18:31:00+05:30"
}
```

`approve(result, ids, at)` accepts only valid proposals with allowlisted
actions, each with all its dependencies, and no id twice. The digest hashes
each approved proposal's id, idempotency key, action, parameters,
preconditions and dependencies. Execution recomputes it from the result it
is given; any change to what was shown is `approval_mismatch`. The digest is
an integrity check, not a secret: authority comes from the account scope,
the synthetic-only rule and the allowlist.

## The allowlist

| Action | Writes | Order |
|---|---|---|
| `journal.day.apply` | study time and subject, completed topics, revision sessions, the four ratings | 1 |
| `life.day.apply` | the 13 interpreted Life Dashboard fields | 2 |
| `roadmap.target.complete` | a weekly plan item's status | 3 |
| `goal.reading.log` | a hand-tracked goal's reading | 4 |
| `goal.milestone.complete` | a goal milestone | 4 |
| `habit.checkin.set` | a manual habit's check-in | 5 |
| `book.progress.set` | a book's current page | 6 |
| `diary.entry.create` | a new diary entry | 7 |

Anything else is `unknown_action`, even with a matching digest
(`tests/echo-execution.test.ts` renames an action to `journal.day.delete`
and recomputes the digest to prove it).

A weekly target completed on a day that also gets a journal write is folded
into that write (`saveJournalEntry({ weeklyTargets })`), so the item links to
the day exactly as the journal links it.

## The execution report: `echo.execution/1`

```json
{
  "protocol": "echo.execution/1",
  "batchId": "eb_00386b7fed51f43d92d660",
  "scope": { "accountId": "echo-synthetic:medium-a", "generation": 1 },
  "status": "applied",
  "atomic": false,
  "actions": [{
    "proposalId": "ep_0e6870141b903623c84322",
    "action": "journal.day.apply",
    "state": "applied_locally",
    "reasons": [],
    "history": ["proposed", "approved", "applying", "applied_locally"],
    "local": "verified",
    "remote": "not_available"
  }],
  "diagnostics": [
    { "stage": "distribution", "code": "approved", "count": 1 },
    { "stage": "distribution", "code": "applied_locally", "count": 1 },
    { "stage": "verification", "code": "applied_locally", "count": 1 }
  ]
}
```

Status is `applied`, `partially_applied`, `refused`, `failed`, `cancelled`
or `nothing_to_do`. `atomic` is always `false`: each record's write reports
its own outcome.

### The lifecycle of one action (`verification/lifecycle.ts`)

```
proposed ─► approved ─► applying ─► applied_locally ─► content_verified
   │           │           │               └──────────► verification_failed
   └► refused  ├► refused  ├► failed
               ├► failed   └► cancelled
               ├► cancelled
               └► already_applied
```

Any other transition throws. `applied_locally` means the store holds the
change. `content_verified` means the cloud copy was read back after a flush
and holds the same record. A correct local write with no cloud confirmation
stays `applied_locally` with `remote: "not_confirmed"` and the reason
`cloud_not_confirmed`.
