# Project NEXUS · 09 · Data Guardian compatibility

Data Guardian backs up each account's `public.chronicle_state` snapshot
(JSON → gzip → age) and restores one account from a verified backup
([DATA_GUARDIAN_ARCHITECTURE.md](../DATA_GUARDIAN_ARCHITECTURE.md)). NEXUS
needs **no change** to the backup job, the Recovery Center or the restore
procedure.

## What NEXUS stores

| Question | Answer |
|---|---|
| New tables, columns, functions or policies? | None. No migration. |
| New collections in the snapshot? | None. |
| New fields on any record? | None. |
| Store version | Unchanged at 20 (`STORE_VERSION` in `src/lib/store.ts`). No migration of stored data runs. |
| New values in existing fields | `goals[].metric` can now hold eleven more strings: `runKm`, `walkKm`, `exerciseMinutes`, `meditationMinutes`, `waterLiters`, `sleepHours`, `screenTimeHours`, `revisionPassesTotal`, `subjectTopicsCompleted`, `subjectRevisions`, `roadmapActivities`. `goals[].category` keeps its seven values. |
| Topics Echo creates | Written by the journal's own save with the existing `customTopicId` path, the same as topics typed in the journal. |
| Revision items Echo starts from a pass | Existing `revisions[]` fields only. |
| Follow-up memory, prepared Focus sessions, answers | Memory only. Never stored, synced or backed up. |

## Backups and restores

- **The backup job** copies the snapshot as it is. The new metric values are
  ordinary strings inside `goals[]`, so nothing in the export, encryption,
  manifest or signing changes.
- **[BACKUP_COVERAGE_MATRIX.md](../BACKUP_COVERAGE_MATRIX.md)** needs no new
  row, because no collection or field was added.
- **A backup restored into this version** loads as before. A goal saved by
  hand before NEXUS stays kept by hand. The goal page may offer to connect it
  to a record, and nothing changes unless the student accepts.
- **A snapshot from this version restored into an older version**, or read by
  an older tab, still loads. The older app's `metricDef` falls back to the
  manual definition for a metric it doesn't know (checked in `main`'s
  `src/lib/goals.ts`: `GOAL_METRICS.find(…) ?? GOAL_METRICS[0]`). Such a goal
  shows as kept by hand, with its stored title, target and category; nothing
  is lost or rewritten. Once the newer version is back, it measures the goal
  from its record again.
- **The Recovery Center preview** shows the snapshot unchanged. It doesn't
  interpret goal metrics.

## Echo's receipts and idempotency

Echo's durable receipts and their format are unchanged. Registry version
`2026-12-05.4` is stamped on new proposals. A proposal prepared under the
previous version is refused at save ("This was prepared by another version of
Echo. Say it again."), so a save never mixes two versions' rules.

## Checks for the owner after deploying

1. Restore any account in a staging Recovery Center as usual. The preview and
   the apply step behave as before.
2. In the restored account, a goal created through Echo ("I want to run 30 km
   this week") shows as a Health goal updating from My Health.
