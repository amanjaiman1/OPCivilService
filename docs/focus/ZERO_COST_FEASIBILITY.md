# Zero-cost feasibility

Focus adds no paid service, no server, no new table, no SQL and no new
dependency.

| Item | Phase 04 | Cost |
| --- | --- | --- |
| Dependencies added | None (React, lucide-react, framer-motion through the app's existing dialog, zustand: all already used) | 0 |
| Timer | Deterministic code in the browser | 0 |
| Sound | Generated with Web Audio on the device; no audio files, nothing to license | 0 |
| Notifications | The browser's Notification API through the app's existing notifier, only if the person turns it on and allows it | 0 |
| Storage | `profile.focus` in the account's existing row: about 740 bytes per finished session; the active session in this device's storage only | No new row or table |
| Sync traffic | One profile change when a session ends, one when it's credited (with the journal change), one when it's verified; plus one read of the row for verification. Nothing per second | Existing sync |
| Server compute | None | 0 |
| Deployment | None beyond the normal build; production stays off until `NEXT_PUBLIC_FOCUS_MODE=on` | 0 |
| Bundle | About 1 kB gzipped on every app page; the runtime (about 16 kB) and the workspace (about 15 kB) load only when used | Measured (TEST_RESULTS.md) |

Free-tier considerations: each finished session grows the account's row by
under a kilobyte, and every sync already sends the row; a very heavy user
(6 sessions a day) adds about 1.6 MB a year. That fits the existing free
tier's row and bandwidth limits for typical use, but it isn't unlimited:
for accounts with years of heavy use, history could move to its own table
later (a schema change, not part of this phase).
