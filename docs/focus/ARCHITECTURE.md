# Project Focus — architecture

Focus Mode is a study-session timer that lives over every page, opened from
the dock's command wheel (right sector). It measures focus from the clock,
keeps finished sessions as history, and adds their minutes to the Daily
Journal once, when the person confirms. It doesn't depend on Project Echo,
the microphone, a model or the network.

## Layers

```
dock wheel (right sector) ──► FocusProvider (every page, ~1 kB gz)
                                 │  glances at this device's stored session
                                 ▼  loads on a session or on opening
                              FocusRuntime (lazy, ~16 kB gz)
                                 │  FocusController: the session on this device
                                 │  ticks, heartbeats, tabs, chime, records
                                 ▼  loads on opening
                              FocusWorkspace (lazy, ~15 kB gz)
                                 setup · timer · summary/credit · history · insights · settings
```

| Part | File | Role |
| --- | --- | --- |
| Engine | `src/lib/focus/engine.ts` | Pure timer state machine for all four modes (TIMER_ENGINE.md) |
| Days | `src/lib/focus/days.ts` | Day boundaries in a zone; whole-minute credit split |
| Controller | `src/lib/focus/controller.ts` | One account's active session on this device: storage, tabs, heartbeats, events |
| Peek | `src/lib/focus/peek.ts` | What every page reads: is a session going here? |
| Records | `src/lib/focus/records.ts` | Session → record; validation of `profile.focus`; preferences |
| Credit | `src/lib/focus/credit.ts` | Planning, building and checking a journal credit (JOURNAL_INTEGRATION.md) |
| Actions | `src/lib/focus/actions.ts` | Every write Focus makes, through the account's store |
| Analytics | `src/lib/focus/analytics.ts` | Insights and history filters |
| Alerts | `src/lib/focus/alerts.ts` | The Web Audio chime |
| Availability | `src/lib/focus/availability.ts` | The rollout switch (on, demo, off) |
| Provider | `src/components/focus/focus-provider.tsx` | Offers Focus to the dock; loads the runtime |
| Runtime | `src/components/focus/focus-runtime.tsx` | Controller lifecycle, ticks, events, records, the minimized pill |
| Workspace | `src/components/focus/focus-workspace.tsx` and siblings | The UI |

## Sources of truth

| What | Source of truth | Who reads it |
| --- | --- | --- |
| Recorded study time | Daily Journal (`journal[].blocks`) | Goals, habits, Subject Progress, Performance Review, Study Coach, Home, the heatmap: unchanged |
| A session's measured details | Focus history (`profile.focus.sessions`) | Focus history and insights only |
| Whether a session was credited | The journal day's marker (`journal[].focusCredits`) and the record's `credit` | The credit guard (either one refuses a second credit) |
| The session going now | This device's storage (`upsc-chronicle-focus:<account>`) | The provider and runtime on this device |
| Preferences | `profile.focus.prefs` | Focus setup and settings |

Focus never adds its totals to journal totals, never ticks habits, never
changes goals or topics itself: the journal changes, and everything else
reads the journal as it always has (see JOURNAL_INTEGRATION.md).

## Dependencies on the rest of the app

- **Store:** `saveJournalEntry`, `markAccomplished`, `savePlanItem`,
  `setPlanItemStatus`, `useChronicle.setState` for `profile.focus`. No new
  store actions; Focus's writes are in `lib/focus/actions.ts`.
- **Journal rules:** `toDraft`, `emptyEntry`, `prepareJournalDraft` (the same
  as the journal editor, Daily Capture and Echo).
- **Sync:** the existing engine and merge, plus one narrow merge rule for
  Focus credits (CONCURRENCY_AND_IDEMPOTENCY.md); the transport's `fetch` for
  the read-back check.
- **UI:** the app's `Modal` (focus trap, Escape, focus return, overlay
  stack), `Segmented`, `Field`, `Select`, `Switch`, `BarChart`, `useConfirm`,
  `useToast`, the walkthrough player, the notifier's device notification.
- **Project Echo:** none. Focus imports nothing from `lib/echo`, and Echo
  nothing from Focus.

## In-app campaigns

While a session is going or the workspace is open, Popup Studio's campaigns
and the review invitation wait (`FocusBusy` in `app-shell.tsx` adds to their
existing `blocked`). They show again once the session ends and the workspace
closes; nothing is dropped. Account, sync, security and team notices (the
team banner, sign-in and sync screens, confirmations) are never held back.
