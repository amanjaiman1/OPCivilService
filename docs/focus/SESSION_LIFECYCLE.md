# Session lifecycle

## Active session (on this device)

```
            start
 (none) ──────────► running ◄────────── resume ──── paused
                      │  ▲ pause ──────────────────────▲
       deadline/finish│  │continue / skip
                      ▼  │
               awaiting_break ── break ──► break_running ◄─ resume ─ break_paused
                      │                         │ deadline / skip
                      │                         ▼
                      │                 awaiting_next_cycle
                      │
   clock back / unseen ──► interrupted ── resume / keep / finish
                      │
            finish ───┴──► completed      cancel ──► cancelled
```

State words in the UI: Focus, Paused, Break, Break paused, Time's up, Ready
for the next one, Interrupted.

## After it ends

`completed` and `cancelled` sessions become a record in `profile.focus.sessions`
(`recordOf`), then the device's active copy is cleared. A record that is
already there is never written over (it may have been credited meanwhile).
A session that ended while no page watched it (a stopwatch at its limit, a
page closed after Finish) becomes its record the next time the account
opens on that device.

Credit states of a record:

| Status | Meaning | UI |
| --- | --- | --- |
| `none` | Not in the journal | "Not in your journal yet" (cancelled: "Discarded") |
| `kept` | The person set it aside | "Kept out of your journal" (can still be credited) |
| `applied` | Written to the journal on this device | "In your journal on this device · waiting to sync" (local: "on this device"; demo: "in the demo's journal") |
| `synced` | The push was confirmed | "Synced · not yet checked against the cloud copy" |
| `verified` | A fresh read of the cloud copy holds it | "In your journal · confirmed in the cloud" |
| `conflicted` | The cloud copy doesn't hold its minutes | "Needs a look", with the day; never re-applied |

Opening Focus after a summary that needs nothing more (credited, kept, under
a minute) starts at setup; a summary still waiting for a decision opens
again. A completed session opened from history is always a record, never a
timer.

## Discarding

"Discard" during a session asks first ("Discard this session? 23 min focused
won't be added to your journal"), then ends it as `cancelled`: it stays in
history as Discarded and can't be credited. "Delete from history" removes
only the Focus details, with confirmation; minutes already credited stay in
the journal (nothing is subtracted).
