# Project CROWN — Diamond Crystal: implementation report

The dock's central control was a small wheel with the words "Log today" beside it, in a horizontal pill. It is now **the Crown**: one button made of two drawn parts on the dock's centre line. A dark glass **orb** rises out of the capsule, carrying the pen and the four-arc ring. A thin rectangle of cut glass, the **nameplate**, sits inside the capsule over the orb's lower edge and carries the words. Home, Personal note, the radial wheel, Daily Capture, Focus, Echo, Help & feedback, the shortcuts and the feature rules are unchanged. Base: `main` at `37556ea`.

The design summary, with pictures, is in [`../radial-command-dock.md`](../radial-command-dock.md#the-crown-diamond-crystal-3-december-2026). Evidence is in [`evidence/diamond-crystal/`](evidence/diamond-crystal/). Every number below was measured in a local production build, in Chromium 159 against the mock Supabase.

## What changed

| File | Change |
| --- | --- |
| `src/components/layout/dock-today.tsx`, `.module.css` | The Crown's face: the orb (its body, rim, highlight and glow, with the ring, pen, ×, check and count) and the nameplate (cut-glass edges and its three words). Replaces the horizontal face |
| `src/lib/dock-today.ts` | `LOGGED_LABEL`, `todayLabel()`, the new logged name, `dockLayout()` (which controls the dock has), the plate and label timings, `closeRingEnds()` |
| `src/lib/radial-wheel.ts` | `wheelOrigin()`: the wheel's origin, measured from the orb |
| `src/components/layout/bottom-nav.tsx`, `.module.css` | The Crown's slot. The wheel measured from the orb where it rests. The dock publishes its layout and width. The wheel opens above the orb |
| `src/components/layout/radial-action-wheel.module.css` | The wheel's place and its shade allow for the orb (`--dock-rise`) |
| `src/app/globals.css` | The Crown's sizes in one place (`--crown-*`). `--crown-rise` is derived from them. `--bottom-nav-h` includes the rise when the Crown shows |
| `src/components/focus/focus.module.css` | The minimized capsule reads the dock's published width, not a copy of the dock's sizes |

## Geometry

| Width | Dock before | Dock after | Orb (size, rise) | Plate (size, gap to bottom, overlap with orb) |
| --- | --- | --- | --- | --- |
| 320 px | 220 × 50 | 192 × 50 | 56 px, 27 px | 80 × 21, 5 px, 5 px |
| 360–768 px | 246 × 50 | 220 × 50 | 56 px, 27 px | 84 × 21, 5 px, 5 px |
| 1024–1920 px | 278 × 58 | 248 × 58 | 64 px, 30 px | 94 × 24, 6 px, 6 px |

- **Symmetry:** the orb and the plate are centred on the button (within 0.6 px), and the button is centred on the screen.
- **Neighbours:** the orb never reaches over Home's or Personal note's slot, and both stay at least 44 × 44 px.
- **Words:** each of the three words fits the plate with at least 6 px either side and is centred on it.
- **Corners:** 6 px on phones and 7 px on computers, below the brief's starting range. At 21–24 px tall, 8–9 px corners read as a pill.

**Focus's minimized capsule** sits beside the dock at every width, with no overlap and nothing off screen (dock range, then capsule range, in px):

| Width | Before | After |
| --- | --- | --- |
| 320 | 50–270, 276–316 | 64–256, 262–302 |
| 390 | 72–318, 326–370 | 85–305, 313–357 |
| 768 | 261–507, 515–637 | 274–494, 502–624 |
| 1440 | 581–859, 871–993 | 596–844, 856–978 |

## States and names

| State | Plate | Accessible name |
| --- | --- | --- |
| Nothing logged today | Log today; faint ring, dot parked | "Log today, nothing logged yet" |
| Today logged | Logged; ring lit, check on the orb's edge | "Logged, today's entry is saved. Open quick actions" |
| Wheel open | Close; × in the orb, ring quieter | "Close quick actions" |
| Account loading | Log today; nothing parked, nothing moving | "Log today" |
| An answer waiting | Count at the orb's upper right | "… Help & feedback: the team answered a message" |
| No Daily Capture | The plain Plus, unchanged | "Quick actions" |

On a fresh load of a logged day, the Crown's first frame is already "Logged" (131 ms and 153 ms after navigation, measured on two pages). Neither the celebration nor the invitation plays.

## Motion

- **At rest:** nothing moves (0 running animations in the button).
- **Hover** (mouse only): the Crown lifts 1.5 px, one narrow reflection crosses the plate in 0.56 s, the plate's top edge brightens and the orb's shadow deepens.
- **Press:** scale 0.96 for the orb and plate together, on the existing Framer spring, about the object's middle.
- **Today saved:** the ring closes arc by arc, then the check settles at 1.14 s. The reflection crosses the plate from 0.86 s, and the words become Logged at about 1.08–1.38 s. Then nothing moves. The browser test checks this order frame by frame, with the plate still saying Log today as the ring starts.
- **Invitation and ring closing:** these are the existing keyframes, unchanged and still under 5 s. When one word replaces another, the old one fades before the new one appears.
- **Reduced motion:** nothing moves.

## Wheel alignment

- **Origin:** the wheel's origin is the orb's centre where it rests in the dock (`restingBox` + `wheelOrigin`). It is not the button's box, which also holds the plate and whose centre is 24–30 px lower. It is also not the hover-lifted orb, which is 1.5 px off.
- **Accuracy:** after closing, the wheel rests within 0.5 px of the orb's centre in every layout and width tested (0 px in the final capture).
- **Placement:** the wheel opens 14 or 18 px above the orb's top (it used to open above the capsule). It still fits from 320 × 640 to 1920 × 1080 and on phones held sideways.
- **Trade-off:** at 568 × 320 the wheel is 205 px instead of 232 px, to clear the orb.

## Layouts for fewer features

`dockLayout()` is unit-tested for all nine combinations. The 3-control check in the admin suite was stale since Personal note arrived, and now expects Home, Crown and Personal note.

In the browser, every account has every feature today (one access provider), so the other layouts were drawn by hiding the missing controls. The wheel was then opened and closed in each one:

| Layout | 390 px | 1440 px | Wheel rests on the orb |
| --- | --- | --- | --- |
| Home, Crown, Personal note | 220 | 248 | ±0 px |
| Home, Crown / Crown, Personal note | 166 | 186 | ±0 px |
| Crown only | 112 | 124 | ±0 px |
| Home only / Personal note only | 50 (round) | 58 (round) | — |

The published `--quick-actions-w` matched the capsule in every case. The plain-Plus fallback's code path is unchanged and was not re-captured.

## Themes and accessibility

- **Themes:** the Crown looks the same in Lavender, Light, Dark (with a hairline on the black page, as the dock has) and Crimson Liquid Glass. The theme suite finds the dock's computed styles identical under Crimson and Lavender, including the new `--crown-*`, `--dock-rise` and `--quick-actions-w` tokens.
- **One button:** it contains no focusable or interactive child. The orb's top, above the capsule, belongs to the button.
- **Keyboard:** Enter and Space open the wheel. Escape closes it and returns focus. Tab moves on. Focus draws rings round the orb and the plate.
- **Contrast:** the white words on the near-black plate are about 19:1.
- **Reduced transparency:** a solid plate, and the orb's glow is dropped.
- **Forced colours:** system colours with outlines; the light effects are dropped.
- **Lite graphics:** fewer layers to paint.
- **Text and zoom:** text at 125% and browser zoom at 200% scale the whole Crown with no overflow.

## Performance

Medians of 3 runs, CPU slowed 4×, 390 × 844 at 3× (hover at 1440 px), from `scripts/dock/diamond-crystal-perf.mjs`. Raw data: `evidence/diamond-crystal/perf-*.json`.

| Moment | Frames > 33 ms, before → after | p95 frame | Paint time (trace) |
| --- | --- | --- | --- |
| Idle 3 s | 0 → 0 | 16.7 → 16.7 ms | 398 → 403 ms |
| Scroll 2.5 s | 0 → 0 | 16.8 → 16.7 ms | 501 → 491 ms |
| Wheel open/close ×4 | 8 → 5 | 33.3 → 33.2 ms | 849 → 840 ms |
| Invitation | 0 → 1 | 16.7 → 16.7 ms | 131 → 151 ms |
| Hover ×5 | 35 → 35 | 50 → 49.9 ms | 1633 → 1588 ms |

- **Idle:** 0 layouts, and nothing animating at rest, both before and after.
- **Size:** 139 → 143 elements in the dock. The dock's CSS grew from 12.6 to 18.6 KB (2.9 → 4.0 KB gzipped). The layout JS chunk grew from 44.0 to 44.6 KB gzipped.
- **What wasn't added:** no blur, canvas, WebGL, images, new dependencies or animation loops.
- **Reading the numbers:** the differences are within run-to-run noise, except the invitation's 20 ms more paint over 3.8 s, because the orb is bigger.

## Tests

| Check | Result |
| --- | --- |
| `npm test` (includes `tests/dock-today.test.ts` 10, `tests/radial-wheel.test.ts` 15) | 1040/1040 |
| `npm run test:e2e:dock` | 21/21 |
| `npm run test:e2e:theme` | 16/16 |
| `npm run test:e2e:focus` | 15/15 |
| `npm run test:e2e:release` | 20/20 |
| `npm run test:e2e:admin -- --help-only` | 2/2 |
| `npm run lint`, `tsc --noEmit`, `npm run check:classes`, `npm run build` | pass |

## Evidence

`evidence/diamond-crystal/before/` and `after/` contain:

- Close-ups at 320, 360, 390, 430, 768, 1024, 1440 and 1920 px.
- The four themes at 1440 and 390 px.
- Each state: waiting, logged, a count waiting, wheel open and closed, hover, press, keyboard focus, and Home's and Personal note's pages.
- Focus's capsule at six widths, and reduced motion.
- After only: the feature layouts; reduced transparency, forced colours, lite graphics, 125% text and 200% zoom; and frame sequences at 3× (`seq-reflection`, `seq-press`, `seq-release`, `seq-wheel-open`, `seq-wheel-close`, `seq-logged`).
- Six recordings: `1-invitation`, `2-nameplate-reflection`, `3-press`, `4-wheel-open-close`, `5-logged-transition` and `6-home-and-note` (`.webm`).

I checked the recordings frame by frame in Chromium and traced the plate's brightness to find each reflection. All capture output is logged in each folder's `capture-log.txt`. The scripts are `scripts/dock/diamond-crystal-evidence.mjs` and `diamond-crystal-perf.mjs`. All data is synthetic: the demo's sample account and throwaway local accounts.

## What couldn't be verified

- **Feature-limited layouts:** these were simulated in the browser, because no account can have them today.
- **Browsers and devices:** only headless Chromium was used. Safari, Firefox and real phones were not checked, and neither were the phone's virtual keyboard or safe areas on a real device. With the keyboard up, the orb stands 27 px higher above the dock than the old control did.
- **Screen readers:** names, roles and state were checked through the DOM, not with VoiceOver, NVDA or TalkBack.
- **Performance:** lab numbers on a sandbox VM, not a phone. The "after" run came just before the last change, which measures the orb at rest and adds a few offset reads per open or close.
- **Recordings:** Playwright records at 1×, so the motion frames at 3× are screenshot sequences.
- **No blur:** the plate has no backdrop blur. Over a black capsule a blur shows nothing and costs a layer on every page, so the glass is drawn with edges, bevels and light instead. Nothing here claims real refraction.
- **Other suites:** `test:e2e:echo`, `loaders`, `accounts` and the full `admin` suite were not run.
