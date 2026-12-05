# Echo Continuity · 01 · Architecture

Continuity is a read-only layer over the records NEXUS already keeps. It adds
no store, no collection and no sync. Every write still goes through the
actions that existed before: Echo's review and Confirm, Focus, and the pages'
own forms.

## The flow

```
the account's records (the store's arrays: journal, subjects, revisions, plans, goals, habits, Focus, the Coach's log)
  → buildContext()          one account, one day, what may be read          lib/continuity/context.ts
  → evidence selectors      bounded reads by id, shared by everything below lib/continuity/selectors.ts
  → intelligence            prioritize(), dailyBriefing(), learningSummary() priority.ts, briefing.ts, learning.ts
  → Recommendation / LearningSummary, each with its EvidenceRef[]           types.ts
  → Echo's presentation     the home's briefing, the Learning Map, answers  components/continuity, components/echo
  → the trusted actions     Echo's review and Confirm, Focus, a page, the Coach's decision log
```

Nothing between the first and the last line writes. The only thing
Continuity itself records is the student's decision about a recommendation
("Not now", accepted), and it does that through the store's existing
`recordCoachDecision`, into the Study Coach's own log.

## Where the code is

| Path | What it holds |
|---|---|
| `src/lib/continuity/types.ts` | The contracts: `ContextSnapshot`, `EvidenceRef`, `Provenance`, `EchoAction`, `Recommendation`, `LearningSummary` (with `SubjectLearning`, `TopicLearning`, `Measure`), and for later phases `PlanProposal`, `ScenarioResult`, `ActionOutcome` |
| `context.ts` | `buildContext()`: scope, day and week, sync and provenance, features, permissions, availability, what was withheld, source versions, and the records it may read |
| `fingerprint.ts` | A key per source collection (FNV-1a over the fields the intelligence reads), cached per array |
| `selectors.ts` | Completions, revision passes and recall by topic id; the last recorded day; the revision workload; the Roadmap's open commitments; goal progress; continuing a subject; `memo()` |
| `priority.ts` | The five-class priority engine |
| `briefing.ts` | The daily briefing |
| `learning.ts` | Learning states and measurements |
| `lifecycle.ts` | Decisions about recommendations: `withDecisions`, `decisionFor`, `stillCurrent` |
| `src/components/continuity/*` | The shared component language (see [03-ux.md](03-ux.md)). Presentational only; no Echo imports |
| `src/components/echo/use-continuity.ts` | The context as Echo's workspace reads it, and the "Not now" and accept handlers |
| `src/components/echo/echo-learning.tsx` | The Learning Map inside Echo's workspace |

The library lives outside `src/lib/echo` on purpose. `tests/echo-isolation.test.ts`
forbids any module outside Echo's own components from importing Echo's
engine, even for types. Continuity is read by NEXUS's awareness
(`src/lib/nexus`) and could be read by Home, so it imports nothing of Echo's.

## Contracts, and what was reused rather than copied

- **`EchoAction`** was NEXUS's (in `lib/nexus/awareness.ts`). It moved to
  `continuity/types.ts` and is re-exported from where it was, so every
  existing import still works. It gained one kind, `map` (the Learning Map,
  optionally on a subject).
- **`Recommendation`**: NEXUS had a small one (`id`, `title`, `reason`,
  `action`). It is replaced by Continuity's, which carries a list of actions,
  its class, its evidence, its evidence key and the student's decision.
  `recommendations()` and `suggestionCards()` keep their names and return the
  new shape; there are no two versions.
- **Decisions** are the Study Coach's `CoachDecision` records, in the same log
  (`coach.decisions`, synced with the account). A recommendation that stands
  on one of the Coach's keeps the Coach's id and evidence key, so one decision
  holds in both places, and the Coach's History tab lists Echo's decisions
  with its own.
- **`ActionOutcome`** is Echo's execution report status with NEXUS's
  `ProgressFeedback`; nothing new is measured.
- **`PlanProposal`** and **`ScenarioResult`** are types only, for Phases 02
  and 04. Nothing constructs them yet.

## The context

`buildContext(input)` takes the store's own arrays and returns a
`ContextSnapshot`. Nothing is copied: `ctx.records.journal` is the store's
array. Filtered collections (live plans, visible goals, Focus records) are
cached per source array, so an unchanged collection keeps its identity.

| Part | Contents |
|---|---|
| `scope` | `accountId` and mode: `cloud`, `local`, `demo` or `sample` |
| `phase` | `loading` until the store has hydrated; nothing is worked out until `ready` |
| `day` | today, yesterday, the time zone (the profile's, else the device's), the week's first day and the week |
| `sync` | state, provenance and the words to show (below) |
| `features` | journal, subjects, revision, roadmap, goals, Focus, Coach, My Health; a closed feature's collection is empty in the context |
| `permissions` | `health`: Echo's permission for this sitting, and My Health open as a feature |
| `availability` | minutes the student said they have, as an estimate |
| `withheld` | goals left out because they're read from My Health (no permission) or counted from the Personal Diary (never read) |
| `versions` | one key per source and one for all of them with the account, day, permissions and features |
| `records` | journal, subjects, revisions, live plans, active visible goals, habits, Focus records, the Coach's log, and the collections goals are measured from |

The Personal Diary (`reflections`) and files are not in the context at all.
My Health's readings (`lifeLog`) are there only with the health permission,
and only for measuring health goals: no recommendation reads them.

### Provenance

| Situation | State | Provenance | Shown as |
|---|---|---|---|
| Demo, or Discover's sample | `sample` | `local` | Sample records in this tab |
| A local-only account | `device` | `local` | Kept on this device |
| Signed in, in step | `synced` | `verified` | Up to date |
| Signed in, a save pending or syncing | `pending` | `local` | Saved on this device, syncing |
| Offline | `offline` | `local` | Offline: showing what's on this device |
| Sync held, failed or outdated | `paused` | `local` | Not syncing just now: showing this device's copy |

A student's own figure ("I have 45 minutes") is an `estimate`, something taken
as given is an `assumption`, and anything not recorded is `missing`. Missing
is never turned into zero: a measure with nothing to measure against is
`unavailable`, with the reason.

## When it is worked out again

The result for a context is cached by `memo()`, a tree of `WeakMap`s keyed by
the source arrays, a stable object for the day, and a key for the rest
(phase, versions, availability, provenance). The store replaces an array when
it changes, so:

| Event | Why it is seen |
|---|---|
| A journal change, Focus credit, revision done, topic renamed or deleted, Roadmap change, goal change | that collection is a new array, with a new version key |
| Another device's sync, a restored backup | both arrive through `applyCloudSnapshot`, which replaces the arrays |
| The day rolling over | `useToday()` changes at midnight; the day is part of every key |
| A permission or a feature | part of the context's key |
| Another account | Echo's provider is keyed by the account, so its controller and hooks start again; the account is part of the key |
| A keystroke in the composer | none of the above: the hook's `useMemo` doesn't run, and if it did, every `memo()` would hit |

`npm run continuity:bench` measures the briefing and the Learning Map
together. In this sandbox, on a heavy synthetic account (730 journal days,
1000 topics, 600 revision items, 52 weekly plans, 12 goals) they take a median
of 12.6 ms after a change (slowest 23.6 ms) and 0.31 ms when nothing changed.
On the demo's sample: 3.2 ms and 0.05 ms. The figures vary a little from run
to run.

While the store hydrates, `phase` is `loading`: the briefing says the records
are loading, the Learning Map shows the app's wait, and `prioritize()` returns
nothing, not even a first step. A blank store is never read as an empty
account.

## Integration

| With | How |
|---|---|
| **Echo's answers** (`lib/nexus/awareness.ts`) | Every answer that is about progress or what's next builds the same context (`contextFor`) and reads the same selectors: what to do next, what's completed, what's pending, where a subject was left, a subject's preparation, due and overdue revision, and why a suggestion is relevant. The controller passes the home's scope (sync, features) and the recommendation on screen, so a typed question agrees with the briefing. |
| **Echo's home** | The suggestion cards are the briefing (`dailyBriefing`); see [03-ux.md](03-ux.md). |
| **Study Coach** | Its rules are reused, not copied: `carryRecommendation`, `coachWeeks` and `goalRecommendation` were extracted from `buildRecommendations` as exported functions, which still calls them; its output is unchanged (F20). Its decisions log is shared. Its route, its tabs and its History are untouched. |
| **Mentor / briefing** | The Coach's daily briefing (`coach.briefings`) is not read: it is the Coach's own text, not a record. |
| **Home (Genesis next step)** | Home keeps its own Next Step Engine (`lib/genesis/next-step.ts`). It takes the Study Coach's recommendations with their decisions, as Continuity does, so a "Not now" on a Coach-backed suggestion in Echo is respected on Home and the other way round. Home's own steps (first entry, recording the day, habits, night-time calm steps) and their put-off state on the device are Home's, and Continuity doesn't read them. Making Home draw from `prioritize()` is a Phase 02 decision (see the handoff). |
| **Revision Tracker, Home's revision count** | They count every queue item. Continuity leaves out items whose topic or subject is gone, and says how many. With no such items the counts agree. |
| **Focus** | A Focus action is `prepareFocusPreset()` and opening Focus once Echo has closed. Nothing starts by itself. Discover's sample never prepares the account's Focus. |
