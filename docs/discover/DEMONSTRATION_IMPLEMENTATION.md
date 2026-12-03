# Project DISCOVER: how the samples are built

"Experience it" in each chapter offers samples: synthetic, isolated copies of a feature a student can play with. This document says what each one runs, what it can't touch, and how it's loaded. The registry is `src/lib/discover/demonstrations.ts`; the components are `src/components/discover/demos/`.

## 1. The rules every sample keeps

- **Registered.** A chapter offers only ids in the registry, and the workspace runs only ids in its one table (`demo-stage.tsx`, `LOADERS`); a test holds the two together.
- **Loaded on request.** No sample's code is in any page's first load. "Try it" imports it; the card shows a loading state, and a failed load says so with Try again.
- **One at a time.** Opening a sample ends the one running. Ending one (its button, or Escape inside it) disposes its session.
- **Synthetic.** Every sample starts from frozen fixtures (`demos/fixtures.ts`) or the walkthroughs' made-up world. The person's own records are never read.
- **No doors.** No sample reaches the account store, sync, Supabase, storage, the network, notifications, the microphone or a model download. `DEMO_ISOLATION` records it per entry; `tests/discover-demonstrations.test.ts` proves it by source (the import closure of every sample file) and by running every engine with those doors trapped.
- **Virtual time.** Engines are pure: a state and an action give the next state. Time is the session's virtual clock, which `useVirtualTime` moves with `requestAnimationFrame` only while the sample is on screen, the page is visible and the state asks for time to pass.
- **Owned by the account.** A session belongs to the account it was opened under, and a change of account disposes it.
- **Labelled.** Each card says "Sample · nothing is kept", and the real feature's buttons stay outside it, under "Use it yourself".

## 2. The samples

| Id | Chapter | What runs | What the student can do | Gzipped size |
| --- | --- | --- | --- | --- |
| `echo-instruction-to-proposal` | 01 | the real Echo workspace and engine over Discover's sample host | review and confirm "Today I studied two more hours of Polity, revised Parliament and drank another litre of water." through Tell, Review and Done | 1.0 KB, plus Echo's own engine chunk (149.6 KB, shared with Echo) |
| `focus-session-preview` | 01 | Focus's real timer engine (`lib/focus/engine.ts`) on a clock running 60× | choose any of the four modes, customise the length, start, pause, resume, minimise to the capsule, take and skip a break, finish, add the session to the sample journal, see history and insights | 8.3 KB |
| `intent-goal` | 01 | INTENT's real recogniser and capabilities | write a goal ("Study 40 hours this week") and see what's understood, which record keeps it up to date, and "Save in the sample" | 6.5 KB (shared with `intent-habit`) |
| `intent-habit` | 01 | the same, for habits | "Wake up before 6 AM" (checked automatically), "Read the newspaper daily" (ticked off by hand) | — |
| `solace-diary-writing` | 02 | SOLACE's own rules (`lib/diary-session.ts`, `lib/diary.ts`) over a made-up diary | search ("Find a memory"), filter, read an entry, write one that says "Saving..." then "Saved in the sample" 1.2 s after the last key, distraction-free writing, Finish | 5.3 KB |
| `personal-note-navigation` | 02 | the dock engine, the real dock faces | tap Personal note and Home and watch each arrive | 3.3 KB (shared with `dock-interaction`) |
| `dock-interaction` | 03 | the dock engine (`lib/dock-today.ts`'s words), the real capsule and faces, a copy of the wheel laid out as the real one | open the wheel, choose Log entry (the Crown turns to Logged), Focus, Help or Echo (each says what the real one opens) | — |
| `appearance-preview` | 04 | the theme's tokens on one element (`data-surface`) | preview all four themes and Reduce transparency on real components, without changing the chosen theme | 2.5 KB |
| `fluid-loaders` | 04 | the real Liquid Ripple and Three-Body | switch loaders, hold them still as with reduced motion, see Reduce transparency | 2.3 KB |
| `daily-capture-connected` | 05 | the Daily Capture walkthrough's own outcome (`buildDefinition`) | record the sample entry and see every connected module's before turn into its after | 3.3 KB |
| `responsive-walkthrough` | 05 | nothing: two screenshots of the real app on a 390 px phone, captured from this build | look at How to fill and a walkthrough playing on a phone | 0.6 KB, plus two WebP images (99 KB) |

Chapters 06 (A Stronger Foundation) and 07 (A Growing DoOrDie) offer no sample: their changes work where they live, and the step says so instead of inventing one.

## 3. Echo's sample, in detail

Echo is the one sample that runs another feature's own code, so it has its own host and its own entry.

- **Host.** `src/components/echo/sample-host.ts` is a third Echo host beside the demo's and a signed-in account's. Its records are a scratch copy of the made-up sample account (`createScratchChronicle` over `buildSampleChronicle`): the store's own actions on a copy in memory, which nothing persists, syncs or shares. Its account id carries the synthetic prefix that execution requires. Its switches hold only while the build offers Echo to the demo and the sample is open; after that every step is refused.
- **Workspace.** The real FLOW workspace, mounted with mode "demo", typed input only and the sentence typed in. The workspace reads every record through `useEchoRecords`, so in the sample it shows the copy's subjects, books and journal, never the person's. In the sample there is no walkthrough button (the walkthrough records the account's progress), no "See it in" links to the account's pages, and the Tell step says "This sample is typed only".
- **Entry.** `src/components/discover/demos/echo-demo.tsx` loads `@/components/echo/echo-sample` with `import()`; `tests/echo-isolation.test.ts` allows exactly that one file and refuses a static import.
- **Where it runs.** Only where the build offers Echo to the demo (`NEXT_PUBLIC_ECHO_MODE=demo` or `on`), which the provider reports (`useEchoOffer().demo`). Elsewhere the card explains Tell, Review and Done in words.
- **Proof.** `tests/discover-echo-sample.test.ts` runs the real engine on the sentence: at least three valid proposals (study time, revision, water), applied and read back from the copy, the app's store unchanged, nothing in storage, no request, and a closed sample refusing to propose. The browser suite does it again in the real workspace and checks the account's journal, health log, subjects, books and revisions are unchanged and no Echo request reached the server.

## 4. The pieces each sample component uses

| Component | Engine import | App components reused |
| --- | --- | --- |
| `focus-demo.tsx` | `lib/discover/demos/focus` | `MODE_CARDS`, `clockText` (Focus) |
| `intent-demo.tsx` | `lib/discover/demos/intent` | `IntentInput`, `TrackingNote` (INTENT); options that would open another form are said, not followed |
| `diary-demo.tsx` | `lib/discover/demos/diary` | — (SOLACE's rules come through the engine) |
| `dock-demo.tsx` | `lib/discover/demos/dock` | `DockReplica` (`HomeFace`, `NoteFace`, `DockTodayFace`, `bottom-nav.module.css`), `WHEEL_LAYOUT` |
| `appearance-demo.tsx` | `lib/discover/demos/appearance` | `Button`, `surfaceFor` |
| `fluid-demo.tsx` | `lib/discover/demos/loaders` | `LiquidRipple`, `ThreeBody` |
| `connected-demo.tsx` | `lib/discover/demos/connected` | — |
| `phone-evidence.tsx` | — | — |
| `echo-demo.tsx` | — (Echo's own) | `EchoSample` (dynamic) |

Each sample component imports its own engine, never `lib/discover/demos/index.ts` (the table of all of them), so a chunk carries only what it runs. `useDemoSession` checks the id is a registered, engine-ready demonstration of that engine before anything starts, as `startDemonstration` does for the registry.

## 5. Adding a sample

1. Register it in `demonstrations.ts` with `isolation: DEMO_ISOLATION`.
2. Write a pure engine in `lib/discover/demos/` and add it to `demos/index.ts` (the registry's table, used by tests and the server).
3. Write the component in `components/discover/demos/`, importing only its engine, and add one line to `LOADERS` in `demo-stage.tsx`.
4. Name it from an inventory entry's `demonstration` or a chapter's `demonstration`.
5. Run `npm run discover:validate`, `npm test` and `npm run test:e2e:discover`.
