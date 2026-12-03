# Echo: the workspace (Phase 05)

## Opening it

The dock's left sector, labelled **Echo**, accessible name "Echo — Voice data entry". Mouse, touch, or the keyboard (Left from Log entry, then Enter). The wheel closes, the workspace opens, and nothing else happens: no microphone, no download, no worker. Closing returns focus to whatever opened it. Echo has no dot or count on the wheel because it never records in the background.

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
