# Echo: the workspace's states (Phase 05)

Only states backed by a real signal from the engine are shown. Each row names the signal.

| # | State | Shown | Signal |
|---|---|---|---|
| 1 | First use | Yes | No input mode chosen this session (`doordie-echo-intro` in sessionStorage for the intro) |
| 2 | Typed | Yes | Mode `typed` |
| 3 | Model not installed | Yes | `ModelInstaller.status()` from Cache Storage |
| 4 | Downloading | Yes | Download worker progress (bytes) |
| 5 | Verifying | Yes | Worker phase `verifying` (SHA-256 per file) |
| 6 | Initializing | Yes | Engine `loading` (model starting in the worker) |
| 7 | Ready | Yes | Engine `ready` and session `idle` |
| 8 | Requesting permission | Yes | `requestingMicrophone` before any audio |
| 9 | Listening | Yes | Session `recording`, microphone on |
| 10 | Paused | Yes | Session `paused` (and why, if the page was hidden) |
| 11 | Transcribing | Yes | Session `transcribing` |
| 12 | Reviewing transcript | Yes | Session `review` |
| 13 | Interpreting | Yes | Session `proposing` ("Reading it against your records…") |
| 14 | Resolving existing records | Merged into 13 | Entity resolution runs inside the same synchronous agent pipeline as interpretation, in milliseconds; there is no separate event to show honestly |
| 15 | Clarification | Yes | Proposals with options (which record, add or replace, which day) |
| 16 | Reviewing proposals | Yes | Session `proposed` with a contract |
| 17 | Confirmation | Yes | The Save bar: selection, count, expiry |
| 18 | Applying | Yes | Save phase `saving` ("Saving…") |
| 19 | Pending sync | Supported, not reachable in the demo | Report `pending_sync` / `remote: not_confirmed` → "Waiting to sync" |
| 20 | Content verified | Supported, not reachable in the demo | Report `content_verified` → "Verified in your account" |
| 21 | Partially applied | Yes | Report `partially_applied` → "Partly saved", **Try the rest again** |
| 22 | Conflict | Supported, not reachable in the demo | Report `conflicted` → "Conflict" |
| 23 | Failure | Yes | Speech errors, install errors, refused or failed saves |
| 24 | Cancelled | Yes | Recording cancelled; download cancelled |

States 19, 20 and 22 need a cloud. The demo has none, so they can't occur there; their labels are unit-tested (`tests/echo-phase05.test.ts`) and will be exercised when Phase 06 adds a cloud host.
