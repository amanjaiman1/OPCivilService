# Echo Phase 05: test results

Run on branch `feat/echo-phase-01-intelligence-foundation` in the Linux sandbox (Chromium headless, no GPU), December 2026.

## Static checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npm run lint` | 0 problems |
| `npm run check:classes` | 595 files clean |
| `npm test` | 870 / 870 (baseline 852; 16 new in `echo-phase05.test.ts`, 2 new radial-wheel cases, others updated) |

Deliberately updated tests: `radial-wheel.test.ts` (Echo holds the left sector; only the top is reserved), `echo-isolation.test.ts` (only Echo's components import the engine; the app reaches Echo only through its provider, which loads the rest with `import()`; no Echo route; the runtime is imported only by `workers/echo`), `popups-csp.test.ts` (the microphone is allowed for this origin only, and only in a build that offers Echo), `tests/e2e/dock.e2e.mjs` (wording: the left is empty for a signed-in account because Echo is demo-only).

## Browser: `npm run test:e2e:echo` (25 scenarios, all pass)

The dock's left sector (mouse, keyboard, hit area); opening asks for nothing; the walkthrough; the mandatory sentence (six changes, values checked against the seeded sample); health asks first; unticking; one keyboard Save recording all six "in the demo" with no cloud claim, no storage written, no request leaving the tab; the Library page shows the new page; repeat flagged; edit drops proposals; clarification, personal word saved, reused, listed, removed; diary permission and exact words; Hinglish and Hindi typed; 15-minute expiry; Focus running alongside; Focus overlap note; every theme at every width; the model's exact size before Download; download in the worker, five files, hash-checked; recording with the orb following the real level; Stop transcribing "Yesterday, I studied two more hours of polity."; pause, resume, cancel; the microphone off on close, another page, a hidden page and pagehide; stored model checked and removed; a refused microphone; a SHA-256 mismatch; phones at 390 px; a signed-in account gets no Echo.

`npm run test:e2e:echo -- --off` (1 scenario, passes): a build with Echo off has no Echo in the demo's wheel, no runtime folder, and `microphone=()`.

## Regressions

| Suite | Result |
|---|---|
| `npm run test:e2e:dock` | 18 / 18 |
| `npm run test:e2e:focus` | 15 / 15 |
| Accounts, theme, popups, admin, echo-lab e2e; `test:db`; `seo:audit:local`; `perf:bundle`; `echo:bench` | Not run in this pass |

The production build's shared First Load JS stayed at 104 kB.

## Browsers

Chromium only. Firefox and WebKit aren't installed in this sandbox, so they weren't run. Safari's WebAssembly and AudioWorklet paths are untested.

## Evidence

61 screenshots in `docs/echo/evidence/phase05/` (3.9 MB): the wheel, first use (desktop, phone), typed review, health prompt, recorded outcome, repeat, clarification, diary, Hindi, expiry, Focus side by side and overlap, settings, walkthrough, voice offer, download, ready, recording, transcript, review (desktop and phone), refused microphone, integrity failure, a signed-in account's wheel, and the review in four themes at eight widths.
