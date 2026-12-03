# Project Echo — The Universal Field Registry

`src/lib/echo/registry/` describes every user-writable field DoOrDie keeps:
where it is stored, what it accepts, which trusted store action writes it,
what that write sets in motion, and whether Echo interprets it in Phase 01.
Registry version: `2026-12-01.1` (`REGISTRY_VERSION`; every proposal carries
it).

## Counts

| | |
|---|---|
| Registered fields | 124 |
| Interpreted by Echo in Phase 01 | 27 |
| Recognised, not interpreted (each with a reason) | 97 |
| Executable in production | 0 in Phase 01. Since the Echo & Focus release, every field Echo can write, for a signed-in account, only through the server's save and its runtime controls (current count in [FIELD_COVERAGE_MATRIX.md](FIELD_COVERAGE_MATRIX.md)) |
| Record types audited | 39 |
| Properties audited | 382 |
| Properties that are a registered field's destination | 272 |
| Properties that are not destinations | 110 (40 system, 39 legacy, 22 identity, 5 context, 4 derived) |

By writability: 98 direct, 12 reference, 12 derived, 1 identity, 1 context.
The per-module matrix and the full list are in
[FIELD_COVERAGE_MATRIX.md](FIELD_COVERAGE_MATRIX.md).

## A field

`FieldDefinition` (`registry/types.ts`):

| Property | Meaning |
|---|---|
| `id`, `name`, `module` | `journal.study.minutes`, "Study time", `journal` |
| `storage` | The synced collection and path, with the stored unit when it differs (study is stored in hours) |
| `type`, `inputFormats`, `units` | What a value is and how it can be said; Echo's canonical unit |
| `operations` | What the app allows (set, add, append, mark, correct, link, create, remove) |
| `constraints` | min, max, decimals, whole numbers, choices, length, cross-record rules |
| `dateSemantics` | day, night (kept on the day you woke), week, plan period, instant, any date, none |
| `lookup`, `entity` | How the existing record is found, and which record a value needs |
| `writability` | direct, derived, reference, context, identity, legacy, system |
| `privacy` | standard, health, sensitive, private |
| `writer` | The trusted store action, and the function that validates before it |
| `downstream` | What the write sets in motion (syllabus credit, revision scheduling, habit evidence…) |
| `conflict`, `idempotency` | How a concurrent change is noticed; what keeps a change from applying twice |
| `echo` | Interpreted or not, the adapter, the Echo operations, why not when not; `production` is always `false` |

## Limits come from the modules that own them

Nothing is restated. The registry imports `LIFE_INPUTS` (each reading's
min, max and whole-number rule), `MAX_SLEEP_HOURS`, `MAX_DAY_STUDY_HOURS`,
`MISTAKE_CATEGORIES`, `MOCK_TYPES`, `GOAL_METRICS`, `GOAL_CATEGORIES`,
`ITEM_STATUSES`, `PLAN_LEVELS`, `PAPER_ORDER`, `STATUS_ORDER`,
`DIARY_CATEGORIES`, `HABIT_METRICS` and `EXERCISE_TYPES`. Enum lists the app
doesn't export (book status, goal horizon…) are checked at compile time to
name every member of their union and nothing else (`exhaustive<U>()` in
`registry/fields.ts`). `tests/echo-registry.test.ts` checks the Life Dashboard limits
against `LIFE_INPUTS` and the day limit against `MAX_DAY_STUDY_HOURS`.

## The audit holds the registry to the types

`registry/audit.ts` classifies every property of every record type in
`src/lib/types.ts`. Each table is typed as exactly the keys of its type
(`{ [K in keyof Required<T>]: AuditEntry }`), so adding a property to a
record, or removing one, fails `tsc` until the audit says what it is: a
registered field's id, or a property that isn't a destination (an id, a
derived figure, a legacy field, a system stamp). The registry test checks
that every id the audit names is registered, that every registered field is
named by the audit (except `habits.evidence`, a figure computed on the fly
and never stored), and that every snapshot key is audited.

## The 27 interpreted fields

| Field | Name | Unit | Echo operations | Writer | Privacy |
|---|---|---|---|---|---|
| `journal.study.subject` | Study subject | – | correct | saveJournalEntry | standard |
| `journal.study.minutes` | Study time | minute | add, set, unspecified | saveJournalEntry | standard |
| `journal.completedTopics` | Topics completed | – | append, mark | saveJournalEntry | standard |
| `journal.revisionSessions` | Revision sessions | – | append, mark | saveJournalEntry | standard |
| `journal.mood` | Mood | rating | set | saveJournalEntry | sensitive |
| `journal.energy` | Energy | rating | set | saveJournalEntry | sensitive |
| `journal.motivation` | Motivation | rating | set | saveJournalEntry | sensitive |
| `journal.focus` | Focus | rating | set | saveJournalEntry | sensitive |
| `roadmap.item.status` | Planned item status | – | mark | completeWeeklyTargets | standard |
| `goals.reading` | A hand-tracked goal's total | – | add, set | applyGoalDraft → logGoalProgress | standard |
| `goals.milestone.done` | Goal milestone done | – | mark | applyGoalDraft → toggleGoalMilestone | standard |
| `habits.checkin` | A manual habit's check-in | – | mark | applyHabitDrafts → toggleHabit | standard |
| `life.waterLiters` | Water | liter | add, set, unspecified | upsertLifeEntry | health |
| `life.runKm` | Ran | km | add, set, unspecified | upsertLifeEntry | health |
| `life.walkKm` | Walked | km | add, set, unspecified | upsertLifeEntry | health |
| `life.exerciseMinutes` | Exercise | minute | add, set, unspecified | upsertLifeEntry | health |
| `life.meditationMin` | Meditation | minute | add, set, unspecified | upsertLifeEntry | health |
| `life.screenTimeMin` | Screen time | minute | add, set, unspecified | upsertLifeEntry | health |
| `life.deepWorkHours` | Deep work | minute | add, set, unspecified | upsertLifeEntry | health |
| `life.weightKg` | Weight | kg | set, unspecified | upsertLifeEntry | health |
| `life.exerciseType` | Exercise type | – | set | upsertLifeEntry | health |
| `life.sleepHours` | Time asleep | minute | set | upsertLifeEntry | health |
| `life.bedtime` | Bedtime | clock | set | upsertLifeEntry | health |
| `life.wakeTime` | Wake-up | clock | set | upsertLifeEntry | health |
| `life.sleepQuality` | Sleep quality | rating | set | upsertLifeEntry | health |
| `library.book.currentPage` | Current page | page | add, set | updateBookProgress | standard |
| `diary.entry.content` | Diary entry | – | append | saveDiaryEntry | private |

Every interpreted field has an adapter in the action allowlist
(`actions/registry.ts`), and every allowlisted field is interpreted with that
adapter; the registry test checks both directions.

## Why a field isn't interpreted

Each of the 97 carries `echo.unsupportedReason`. The main groups:

- **Derived** (12): calculated by the app (`journal.totalHours`,
  `goals.goal.current` for measured goals, revision schedules). Echo never
  writes a derived value.
- **Handled through another field**: topic status is credited through the
  journal's completed topics, revision passes through the day's revision
  sessions, as Daily Capture does.
- **Modules recognised but not interpreted**: mocks (a score is worked out
  from sections and negative marking), mistakes, current affairs, reviews,
  the knowledge graph. Clauses about them are refused with
  `module_unsupported_in_phase`.
- **Free writing and settings**: wins, lessons, reflections, notes, plan
  text, profile settings.
- **Files**: uploaded from a device; speech can't carry them.

## Adding or changing a field

1. Add or change the `FieldDefinition` in `registry/fields.ts`, reading
   limits from the module that owns them.
2. Classify any new record property in `registry/audit.ts` (`tsc` fails
   until you do).
3. For an interpreted field, add it to its action in `actions/registry.ts`
   and to that action's adapter.
4. Bump `REGISTRY_VERSION`. A result made under another version is refused
   at execution (`registry_version_mismatch`): its fields may mean something
   else now.
5. Run `npm test` and `npm run echo:bench`.
