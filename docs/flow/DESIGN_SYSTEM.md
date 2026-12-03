# Project FLOW — design system

Shared by Echo and Focus, in [`src/components/flow/`](../../src/components/flow/). These files only
handle presentation. They import nothing from `@/lib/echo` (`tests/echo-isolation.test.ts` allows only
`src/components/echo` to do that).

## Pieces

| Piece | File | What it does |
| --- | --- | --- |
| `StageIndicator` | `stage.tsx` | The three steps (Tell · Review · Done / Choose · Focus · Accomplish). Shows current and done states; `aria-current="step"`. |
| `Stage` | `stage.tsx` | One stage: a scrolling body over a fixed footer. The primary action goes in `footer`, so it stays in reach at every width. Keyed by `stageKey`; it fades and rises in only on entry. No exit animation, so no operation waits on one. |
| `StageHeading` | `stage.tsx` | Eyebrow, title (`data-stage-heading`, focusable), lede. Titles use `text-wrap: balance`. |
| `useStageFocus` | `stage.tsx` | When a stage changes and focus would be lost, it moves focus to the new heading. |
| `useKeyboardInset` | `stage.tsx` | Detects an on-screen keyboard (visualViewport). While it is up, the footer hides and the stage's inline action is the one in reach. |
| `Reveal` | `stage.tsx` | Progressive disclosure ("Customise session"). It clips only while it opens or closes, so focus rings show in full and nothing widens the stage. |
| `Panel` | `stage.tsx` | Quiet glass panel; tones `accent`, `attention`, `danger`, `quiet`. Solid with reduced transparency. |
| Motion | `motion.ts` | `FLOW_MS` small 160 · card 210 · stage 280 · open 340 ms; `FLOW_EASE` `[0.22, 1, 0.36, 1]`; only transform and opacity; framer-motion `motion` only. |

## Rules

- **One primary action per stage.** It is filled and large. Everything else is `outline` or `subtle`, and quieter.
- **Ask one thing at a time.** Echo asks permissions first, then questions. Each answer is worked out again from the contract, so the count shown is always the current one.
- **Show facts when they are needed.** Model details sit under "More information"; advanced Focus settings sit under "Customise session". A setting with a problem opens its fold by itself.
- **Use plain copy.** It names the outcome ("Review changes", "Confirm and save 6 changes", "Add 25 minutes to Journal") and states exactly how far a save went (demo, this device, verified in the cloud).
- **Theme tokens only.** `card`, `paper`, `line`, `accent`, `positive`, `warning`, `danger`, `info`, `shadow`. Lavender, Light, Dark and Crimson Liquid Glass each get their own look, with no theme-specific code (see `evidence/after/themes/`).
- **Preferences are honoured.** Reduced motion turns off transforms and the check-mark drawing. Reduced transparency makes the glass solid. `data-graphics="lite"` drops the extra light. Forced colours use system colours.
- **Nothing scrolls sideways.** No decoration or negative margin may widen a scroll container. `scripts/flow/evidence.mjs` checks this on every captured screen (124/124).
- **Touch targets.** Primary and secondary buttons are at least 40 px tall; chips are 44 px tall on coarse pointers.
- **Glyphs.** Use lucide icons rather than text arrows ("→"), which Poppins doesn't include.

## Echo specifics

- **The orb** (`echo-voice.tsx`) is the single voice control: Enable voice → Start recording/Start speaking → Stop → Resume. The live level is a CSS variable (`--level`) set on the orb root from the meter, so speech doesn't re-render React.
- **The words editor** is a textarea over a mirror, so spoken repairs can be highlighted until the student edits the words.
- **Review cards:** title and change-kind badge on one line, then the record and day, then before/after tiles sized to their values. "Details" holds the student's own words.
- **The footer** is a grid: facts, the select-all toggle, and Confirm. On a phone, Confirm takes a row of its own.

## Focus specifics

- **Mode cards** show name, one-line purpose, current setting and the technical name (Pomodoro, Deep Work, Countdown, Stopwatch).
- **The live readout** (`LiveReadout`) is the only part that re-renders every second. The stopwatch shows an open dotted ring, not a made-up percentage.
- **The primary action** comes from the engine's `allowedActions()` via `primaryAction()` in `presentation.ts`.
- **History, Insights and Settings** are header buttons. They show labels at ≥900 px and icons with accessible names below that.
