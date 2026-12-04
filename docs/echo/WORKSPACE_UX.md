# Echo: the workspace (Phase 05)

Since Project ONE, Echo is shown in one of two places: inside **Your day**
(Daily Capture) for every account that has Daily Capture, and in its own
workspace otherwise. See [Inside Your day](#inside-your-day-project-one). The
rest of this page describes Echo's own workspace; its stages, settings and
accessibility are the same in both places.

## Opening it

The wheel's left sector, labelled **Echo**, accessible name "Echo — Voice data entry". Mouse, touch, or the keyboard (Left from Add entry, then Enter). The wheel closes and Echo opens (inside Your day where the account has Daily Capture), and nothing else happens: no microphone, no download, no worker. Closing returns focus to whatever opened it. Echo has no dot or count on the wheel because it never records in the background.

## Layout

- **Header**: the Echo mark, "Voice data entry · Interactive demo", Settings, Close.
- **Status strip**: "On this device", "Microphone on/off", "Sample records, this tab only", and **How to use Echo** (the walkthrough).
- **First use**: a still glass orb, one paragraph on what Echo does, and two choices: **Speak** (with the exact download size) and **Type** (nothing to install). Shown again, without the intro, until a choice is made in this session.
- **Entry**: Speak/Type switch. On the left the voice panel (orb, waveform, meter, controls) and the transcript; on the right the review and the outcome. One column below 52rem of workspace width (a container query), two above.
- **Settings**: permissions for this sitting, personal words, the stored model, and the privacy facts.

The orb is glass built from gradients and two shadows, tinted with the theme's accent; its core and halo follow the real microphone level. All colours are theme tokens, so it takes on Lavender, Light, Dark and Crimson Liquid Glass.

## Typing

The transcript box is the typed box. Examples ("Studied two hours of Polity today"…) fill it. **Read it** (or Ctrl/Cmd+Enter) asks Echo. English, Hindi and Hinglish work typed. Input is capped at Echo's own 1,200-character limit.

## Accessibility

- A modal dialog named "Echo"; focus is trapped and returned. Every control is a real button, checkbox or switch with a name.
- A polite live region announces state changes ("Recording. Echo is listening.", "6 changes ready to review…", "6 changes recorded.").
- Touch targets: 44px for header buttons and options, 36px for example phrases.
- `prefers-reduced-motion`: the orb, cards and transitions stop moving. `prefers-reduced-transparency`: glass turns solid. `forced-colors`: the orb and cards get system borders.

## The walkthrough

**How to use Echo** opens an Echo walkthrough in the existing per-feature system (`WalkthroughId` `echo`, replica in `schema.ts`, script in `definitions.ts`, contracts in `contracts.ts`, registry entry for the `echo` feature). It plays on sample values: type, Read it, allow health readings, Save 2 changes, "Recorded in demo", then the connected modules. Nothing listens or is saved; a recording in progress pauses while it plays. Its contracts check that "How to tell Echo", "What you did", "Read it", "What Echo would change", "Allow health readings" and "Recorded in demo" still exist in the workspace's source.

## Responsive evidence

`docs/echo/evidence/phase05/echo-review-<theme>-<width>.jpg`: the review of the mandatory sentence in all four themes at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px. At each, the e2e suite checks the dialog fits the viewport, nothing scrolls sideways, and the Save button is at least 40px tall.

## Inside Your day (Project ONE)

Your day opens on one question, "What did you do today?", with Echo at its
centre: **Tell Echo about your day.** "Describe what you studied, how you
felt and what you accomplished." Under it are **Speak** and **Type**. Speak
shows only where voice is really on for the account (the provider's `inputs`,
known before anything of Echo has loaded), and the languages line says what
works: typed English, Hindi and Hinglish, spoken English only. The orb is
still at rest. It turns a thin ring of light while Echo gets ready or reads,
and greys out with the reason when Echo can't be used.

Choosing Speak or Type shows Echo's own stages (Tell → Review → Done) inside
Daily Capture's dialog: one dialog, one focus trap, one Escape.
Nothing of Echo loads before that choice, and neither choice starts the
microphone or a download by itself: Speak opens Echo's voice set-up, which
asks first.

| Echo inside Your day | The review, inside Your day | After saving |
| --- | --- | --- |
| ![Echo's Tell stage inside Your day on a phone](../project-one/evidence/i-echo-in-your-day-390.jpg) | ![Echo's review inside Your day](../project-one/evidence/e-echo-review-1440.jpg) | ![Your day listing what Echo saved](../project-one/evidence/e-your-day-after-echo-1440.jpg) |

**One Echo per account.** The Echo provider (`components/echo/echo-provider.tsx`)
keeps one runtime, one controller and one draft for the account, and shows
it in one place at a time: its own dialog (`open`) or inside Your day
(`embed`, with the runtime's handle in `runtime`). It never shows both.
Inside Your day the stages are rendered by
`components/echo/echo-embedded.tsx`.

**Back to Your day.** "← Your day" (`echo-back-to-day`) returns to the
overview. The microphone turns off, and Echo's words or review wait in memory.
The hero then offers one button back to them: "Back to your words" or "Back
to Echo's review".

**Notes above the stages**, each only when it applies:

- The day open isn't today: "You're adding to Wednesday 2 December. Echo
  reads the day from your words, so start with it, or check it in the
  review."
- Unsaved manual entries in Your day: Echo reads what's saved, so it says
  which categories have unsaved entries, that they stay as they are, and that
  a disagreement will be asked about.
- Echo is paused for the account, or a Focus session is running (Echo
  doesn't touch its timer).

### Which day Echo saves to

Echo reads the day from the words ("yesterday", "on Wednesday"), and a
sentence without one means today. Inside Your day the student may be editing
another day, so before Echo's changes can be saved, each one's day is checked
against the day open in the form (`lib/project-one/echo-gate.ts`). If any
differs, Save waits, and a group named "Which day should Echo save to?"
(`echo-date-gate`) offers two answers:

- **Use Wed 2 Dec** (`echo-date-use-day`) puts the day in the words ("On 2
  December 2026, …"), which Echo reads again and applies to every part of the
  sentence that doesn't name its own day.
- **Keep Fri 4 Dec** (`echo-date-keep`) confirms the days Echo found, for this
  review and this open day only. Changing the form's day checks again.

![Echo's changes for today held while Your day is on yesterday](../project-one/evidence/h-date-gate-1440.jpg)

### Saving, and Your day's own entry

Saving is Echo's own reviewed, server-authorised save (`echo_commit` for an
account, the sample records in the demo). Your day doesn't save Echo's
changes again. Afterwards it reads what Echo saved and keeps its own draft in
step (`lib/project-one/reconcile.ts`):

1. It checks that the record now holds exactly what the record the draft
   started from would hold with Echo's changes. If something else changed it
   too (another device), the draft is left as it was, and saving still asks
   before replacing.
2. Fields the student hasn't touched take the record's new value.
3. Fields the student has touched keep the student's value, with Echo's
   change applied on top where the two add up: a topic or revision Echo
   added, words appended to a reflection, study time said as more ("another
   hour").
4. Where the two can't both be right (Echo saved three hours of Polity after
   the student typed two, without saying "more"), the draft keeps the
   student's value and a question asks which is right. Finishing waits for
   the answer.

Each change is reconciled once, by Echo's idempotency key. Goals, habits and
weekly targets are drafts of wanted states, checked against the records when
they're saved, so a change Echo made there is never applied twice.

Your day then lists what Echo saved ("Echo saved 2 changes to this day",
`day-echo-saved`), and Review & finish shows them apart from the student's own
entries under "Already saved by Echo" (`review-echo`): finishing doesn't save
them again.

| Combined: two hours typed, then "another hour" | A question: two typed, then Echo saved three |
| --- | --- |
| ![The review combining both into three hours](../project-one/evidence/f-combined-review-1440.jpg) | ![A question asking which value is right](../project-one/evidence/g-question-390.jpg) |

### App updates

While Echo is listening, transcribing, reading, saving, downloading its voice,
or holding words or a review in memory, an app update waits for it (REVEL,
see [`docs/pwa.md`](../pwa.md#rolling-out-a-new-version)). Echo on Discover's
sample copy holds nothing, since nothing there is the account's.

### Tests

`tests/project-one.test.ts` runs the real Echo engine on the sample records
(`createSampleRecords`, `createSampleHost`) for the reconciliation and the
day check. `npm run test:e2e:project-one` covers scenarios E to I in a
browser, and `tests/e2e/echo.e2e.mjs` and `tests/e2e/release.e2e.mjs` confirm
the day (`echo-date-keep`) where they now run Echo inside Your day.
