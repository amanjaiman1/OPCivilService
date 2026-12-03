# Demonstration architecture

"Experience it" is a demonstration: a synthetic, isolated copy of a feature that a student can play with. Phase 01 builds the registry, the runtime and five working engines, and proves their isolation. Phase 02 builds the components that present them.

## The registry

`src/lib/discover/demonstrations.ts` is an allowlist. A release names a demonstration by id, and validation refuses any id not in the list. There is no field in which a manifest could name a component, a module, a URL or a script.

| Id | Engine | Phase 01 | Runs where | Shows |
| --- | --- | --- | --- | --- |
| `intent-goal` | INTENT's real recogniser (`demos/intent.ts`) | engine-ready | anywhere | `intent-goals` |
| `intent-habit` | INTENT's real recogniser | engine-ready | anywhere | `intent-habits` |
| `focus-session-preview` | Focus's real timer engine on a virtual clock (`demos/focus.ts`) | engine-ready | anywhere | `focus-mode`, `focus-journal-credit` |
| `appearance-preview` | A theme preview scoped to one element (`demos/appearance.ts`) | engine-ready | anywhere | `four-themes`, `crimson-liquid-glass` |
| `fluid-loaders` | The FLUID loaders, as props (`demos/loaders.ts`) | engine-ready | anywhere | `liquid-ripple`, `three-body`, `comfortable-motion` |
| `echo-instruction-to-proposal` | Echo's own demo host (`components/echo/demo-host.ts`) | contract | only where the build offers Echo to the demo (`NEXT_PUBLIC_ECHO_MODE=demo` or `on`); elsewhere the still explanation | `echo-typed-entry`, `echo-review` |
| `solace-diary-writing` | A replica over synthetic state | contract | anywhere | `diary-library`, `diary-writing`, `diary-autosave-finish` |
| `personal-note-navigation` | A dock replica | contract | anywhere | `personal-note-shortcut` |
| `dock-interaction` | A dock and wheel replica | contract | anywhere | `radial-command-dock`, `log-today-crown` |
| `daily-capture-connected` | The existing Daily Capture walkthrough, in its sandbox | contract | anywhere | `form-walkthroughs` |
| `responsive-walkthrough` | The existing habits walkthrough at phone size | contract | anywhere | `walkthroughs-on-phones` |

Every entry carries the same frozen `DEMO_ISOLATION` object, with all of these set to `false`:
- `accountStore`
- `sync`
- `network`
- `storage`
- `microphone`
- `modelDownload`
- `realTimers`
- `themePreference`
- `notifications`

A test requires each entry to hold that exact object, so no entry can ask for more. `startDemonstration(id)` (`demos/index.ts`) starts only registered, engine-ready entries with a pure engine. Unknown ids, path-like ids and contract entries throw.

## Why these engines

Each was chosen because the real code is already pure:
- **INTENT:** `recognizeIntent` uses a bounded string and regular expressions, with no network and no model.
- **Focus:** `lib/focus/engine.ts` turns a session and a time into a new session; elapsed time comes from timestamps.
- **Themes:** each theme's tokens are on `[data-surface]` without `:root`, so attributes on one element preview a theme.
- **Loaders:** they are CSS animations.

They were not rebuilt for the demonstrations, so what a student tries is what they'll get.

What wasn't reused, and why:
- **Echo's engine.** `tests/echo-isolation.test.ts` allows only Echo's own components to import it. Echo already has a demo host on the sample account in memory, so Discover's Echo demonstration must open that host, never the account host. Phase 02 implements it as a component in `components/echo` or behind Echo's provider.
- **Focus's controller**, which stores and syncs real sessions.
- **The account store and the walkthrough player's sandbox.** The player is reused as it is for the two walkthrough entries.

## The runtime

`demo-runtime.ts` provides a session over an engine with these properties:

- **Deterministic.** `init` builds state from frozen fixtures (`demos/fixtures.ts`: made-up subjects, a fixed Monday, a short Pomodoro, synthetic sentences). `reduce` returns the next state. The same actions give the same states, which is tested by running every script twice.
- **Virtual time.** `advance(ms)` moves a clock that exists only in the session. Nothing calls `setTimeout`, `setInterval` or `requestAnimationFrame`. Phase 02 drives `advance` from its own visible animation frame, or from buttons.
- **Frozen state.** Every state is deep-frozen on the way out, so an engine or component can't change it in place (tested).
- **Resettable.** `reset()` returns to the first state.
- **Safe to leave.** `dispose()` drops the state and listeners, and every later call throws `DemonstrationDisposedError`.
- **Account-bound.** A session records the account it was opened under. `accountChanged(id)` disposes it for any other account, including signing out, and keeps it for the same account (tested).
- **Simulated saves.** The INTENT "save" sets `saved: true` and nothing else. An INTENT answer that would open another form (`href`) is shown as a sentence and never followed. The Focus summary works out before and after hours on made-up journal hours and credits nothing. Every produced object carries `simulated: true`, and synthetic ids such as `discover-sample` can never be a real (UUID) account id.

## Isolation, proven

**By source** (`tests/discover-demonstrations.test.ts`):

1. A transitive walk of value imports from every file under `src/lib/discover` reaches none of these:
   - `lib/store.ts`, `lib/sync/*`, `lib/supabase*`, `lib/account/*`, `lib/push*`, file storage, reports;
   - `lib/platform/client`, `lib/platform/live-updates`, `lib/platform/server/*`, `lib/popups/client-api`, `lib/popups/server/*`;
   - `lib/echo/*`, Focus's controller and records, `lib/demo/*`, `lib/runtime-features.ts`;
   - any component or route;
   - the packages `@supabase/*`, `next`, `react`, `react-dom`, `zustand` and `framer-motion`.

   It does reach `lib/intent/recognize.ts`, `lib/focus/engine.ts` and `lib/theme.ts`, which are pure.
2. With comments and string contents removed, no file under `src/lib/discover` names `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `localStorage`, `sessionStorage`, `indexedDB`, `caches`, `navigator`, `document`, `window`, a timer, `getUserMedia`, `sendBeacon`, `postMessage`, `eval`, `new Function` or a dynamic `import()`.
3. Nothing outside `src/lib/discover` imports it, so no page loads any of it in Phase 01.

**By running:** every engine-ready demonstration plays a full script. The scripts cover typing, examples, simulated saves, a Focus session started, paused, resumed and finished, every theme, and the loader settings. Each script plays with these traps in place:

- **Browser doors.** Every one listed above is replaced by a proxy that records any access or call.
- **Account storage.** It points at an empty in-memory store, with an account active and writes on.
- **The account store.** It is subscribed for changes.

After the scripts, nothing was touched, the account store changed 0 times (the same state object), and account storage is empty.

To check the trap test itself, I planted a `setTimeout` call in the loaders engine. The test failed with "setTimeout called during a demonstration". With the call removed, it passes again.

What this covers from the brief:

| Rule | How |
| --- | --- |
| Synthetic data never enters a real account | No path to the store or storage (source); store and storage unchanged (running); synthetic ids are never UUIDs |
| No production synchronization | No path to sync or Supabase; no network door touched |
| No unexpected network mutations | Every network door trapped; none touched |
| No microphone activation | `navigator` trapped; no path to Echo's capture |
| No model download | No path to Echo's model store; `caches` and `fetch` trapped |
| No real timer started | Timers trapped; the virtual clock moves only on `advance` |
| No real theme preference change | The preview returns attributes for one element; `document` trapped; no path to the store or `applyThemeMode` callers. Retired and unknown themes are refused |
| Safe account switching | `accountChanged` disposes a session opened for another account |
| Safe disposal | After `dispose`, state is gone and every call throws |

## Lifecycle in the workspace (Phase 02 obligations)

- Open a session when a demonstration becomes visible, keyed by the account the way `RuntimeFeaturesProvider` is. Call `accountChanged` from the account context, and `dispose` on leaving the chapter, closing the workspace or hiding the page.
- Drive `advance` only while the demonstration is on screen and motion is allowed. With reduced motion, show the final state of each step.
- Label a demonstration as an example. Keep "Use it yourself" buttons outside it, resolved by `actionAvailability`.
- Load engines with `import("@/lib/discover/demos")` only when a demonstration starts. A replica must import no store, sync or network module; extend the source test to cover `components/discover/replicas`.
- Echo's demonstration opens only through Echo's demo host, where `demonstrationRunnable(def, { echoDemoHost })` is true. Elsewhere it shows the chapter's still explanation.
- The two walkthrough entries open the existing player (`useWalkthrough`) with its own sandbox. Their progress is the walkthrough's, as today.

## Phase 02

All 11 registered demonstrations now run in the workspace: 9 on pure engines (`engine-ready`), Echo's on its own sample host (`host`), and the phone walkthrough from captured screenshots (`evidence`). How each is built, loaded and isolated is in `DEMONSTRATION_IMPLEMENTATION.md`.

