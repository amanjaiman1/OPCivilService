# Project Focus: final release notes (Phase 06)

> **Superseded for signed-in accounts by the Echo & Focus public release** ([`docs/echo-focus-release/`](../echo-focus-release/README.md)). Echo can now save to a signed-in account through the server (`echo_commit`), and Echo and Focus have runtime controls in the Admin Center that act without a deployment. The owner's steps are in [`OWNER_GUIDE.md`](../echo-focus-release/OWNER_GUIDE.md). What follows describes the build-time switches, which still apply.

## Decisions

| Capability | Decision | Why |
|---|---|---|
| Focus timer (Pomodoro, Deep Work, Countdown, Stopwatch; pause, resume, extend, breaks, finish, cancel) | **GO** | Unit tests and 15/15 browser scenarios on the final tree; time is computed from the wall clock with interruption rules |
| Focus persistence (refresh, navigation, minimized pill, history) | **GO on a single device** | Browser-verified. Active sessions aren't coordinated across devices; an overlap needs a tick at credit time |
| Focus journal credit | **GO, at most once per merged account history** | The marker sits in the same journal record as the minutes; the merge keeps one credit for one session from two devices. Not server-enforced, and not claimed to be |

## Limits that ship with it

| Limit | Bound | Register |
|---|---|---|
| A forward change of the device clock can look like focus time | A countdown can't pass its deadline; a stopwatch unseen for 30 minutes stops where it was last seen and asks; a session goes stale after 12 hours | #14 |
| Two devices can credit overlapping time | The overlap is shown with its times and needs an explicit tick | #15 |
| Restoring an older backup can make a credited session creditable again | The minutes went with the restore; this device asks first | #16 |
| History has no bound in the account's row (about 516 bytes a session), and each credit check reads the whole row | About 1,000 active students outgrow the free database within a year | #21 |

## Before `NEXT_PUBLIC_FOCUS_MODE=on` in production

1. Create a Preview with **its own** Supabase project (never the production database), set `NEXT_PUBLIC_FOCUS_MODE=on` for Preview, and redeploy.
2. Sign up as a test student. Run a short countdown, finish it, add it to the journal, and wait for "Confirmed: the cloud copy of your journal holds this session's minutes".
3. Reload: the session is in history, credited, and can't be credited again.
4. Sign in on a second browser: the history is there, and the running session from the first browser isn't.
5. Sign out, sign in as another test student: no session and no history from the first.
6. Then set `NEXT_PUBLIC_FOCUS_MODE=on` for Production and redeploy (`../echo/FEATURE_ACTIVATION_GUIDE.md`). Watch the database size and egress in Supabase's usage page weekly (`../echo/FINAL_ZERO_COST_REPORT.md`).

To turn it off again: `../echo/EMERGENCY_DISABLEMENT.md`. Any value other than `on`, `demo` or `off` is off.
