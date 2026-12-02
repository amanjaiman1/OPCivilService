# Trusted action registry (registry v3)

`REGISTRY_VERSION = "2026-12-02.3"`. Every persisted property of the
account is registered with a final status; `tests/echo-registry.test.ts`
fails if a property is added to the app's types without a registry entry.

## Statuses

| Status | Echo may write it | Count |
|---|---|---|
| supported | yes | 59 |
| partially_supported | yes, for the values and operations named | 29 |
| unsupported | no; recognised and refused with its reason | 20 |
| excluded | no; kept out on purpose (files, diary metadata) | 5 |
| derived | no; calculated by the app | 13 |
| system | no; Echo's receipts | 1 |
| context | no; read only (time zone, week start) | 1 |
| legacy | no | 0 |

## What each entry carries

- `echo.actions`: every Echo action allowed to write the field.
  `adapter` is the first. A proposal whose action isn't listed for its
  field is refused before execution.
- `writer`: the store action in `src/lib/store.ts` that owns the write.
  Echo never writes state directly; the distribution agent calls these
  actions through the store port.
- `verification`: how the write is read back (`agents/readback.ts`):
  id-keyed paths such as `topics+<id>` and `topics.<id>.status`, with a
  collection-wide check that nothing else changed.
- `unsupportedReason`: the sentence a person sees when the field is
  refused.

## Changes in v3

- New or split fields: `revision.item.schedule` (next due date, direct),
  `revision.item.ladder` (derived), `library.book.rating`,
  `library.book.dates`, `profile.echo.aliases`, `profile.echo.receipts`
  (system).
- Multi-action fields (a topic's status is written by journal.day.apply and
  topic.progress.set); the registry test was updated on purpose for this.
- `FIELD_COVERAGE_MATRIX.md` is generated from the registry;
  `node --import tsx scripts/echo-coverage.ts --check` fails when it's
  stale (it passes).
