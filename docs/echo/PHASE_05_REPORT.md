# Project Echo & Focus, Phase 05: final report

Branch `feat/echo-phase-01-intelligence-foundation`, PR #96. Not merged, not deployed to production, no database migration.

## Summary

1. **Outcome.** Echo is in the app. The dock's left sector opens a workspace where the person speaks or types what they did, reads and corrects the words, sees every change Echo would make, answers its questions, and saves once. In Phase 05 it runs on the interactive demo's sample records only, in the tab's memory.
2. **Scope delivered.** Dock action, workspace, voice (model consent and download, recording, on-device recognition), typed entry, review and confirmation, honest outcomes, health and diary permissions, personal words, a walkthrough, Focus coexistence, the self-hosted speech runtime, tests, evidence and docs.
3. **Not delivered.** Echo for real accounts (Phase 06), a runtime kill switch, spoken Hindi and Hinglish, Firefox and WebKit runs.

## The dock

4. **Left sector.** `ECHO_ACTION` in `src/lib/radial-actions.ts`: label "Echo", accessible name "Echo — Voice data entry", AudioLines icon, feature `echo`. Top stays reserved; nothing else in the wheel changed. Tested: radial unit tests, dock e2e 18/18, Echo e2e hit areas.
5. **Opening.** Closes the wheel, opens the workspace, returns focus on close. No microphone, worker or download starts (counted in the e2e). No dot or count, because Echo never records in the background.

## The workspace

6. **Design.** Header, status strip ("On this device", "Microphone on/off", "Sample records, this tab only"), Speak/Type switch, voice panel and transcript on the left, review and outcome on the right; one column on narrow screens. Theme tokens only.
7. **Orb.** Glass from gradients and shadows; the core and halo follow the measured microphone level, the waveform the per-block level. Still when the microphone is off and under reduced motion; solid under reduced transparency.
8. **First use.** A still orb, one paragraph, and two choices: Speak (with the exact 79.4 MB download) and Type (nothing to install).
9. **Typed entry.** Works without any model, in English, Hindi and Hinglish. Example phrases fill the box; Ctrl/Cmd+Enter reads it.
10. **UI states.** 21 of the 24 are shown from real signals; "resolving existing records" is merged into "interpreting" (no separate event); pending sync, content verified and conflict are implemented but need a cloud the demo doesn't have. See [UI_STATES.md](UI_STATES.md).

## Voice

11. **Consent and sizes.** Exact manifest figures before anything downloads: 79.4 MB (79,381,170 bytes, five files, SHA-256 each), storage against free space, the device it runs on. Download only on the button.
12. **Licensing gate.** Only `whisper-base-int8` (Apache-2.0) is product-approved; small (about 252 MB) and tiny stay disabled. The download worker refuses unapproved ids.
13. **Languages.** Voice is English only, with exam vocabulary prompts. Hindi and Hinglish are typed.
14. **Runtime hosting.** Self-hosted `public/echo-runtime/<hash>/`, built by esbuild from `next.config.mjs`; immutable caching; per-worker CSP; the download worker alone can reach the model host. See [SPEECH_RUNTIME_HOSTING.md](SPEECH_RUNTIME_HOSTING.md).
15. **Recording lifecycle.** Ready, requesting permission, recording, paused, resuming, transcribing, finalized, cancelled, interrupted, failed. "Stopping" happens in the same step as transcribing.
16. **Microphone shutdown.** Verified in the browser on stop, pause, cancel, close, another page, a hidden page and pagehide; by code on walkthrough, account switch, sign-out, unmount and failures. See [MICROPHONE_LIFECYCLE.md](MICROPHONE_LIFECYCLE.md).
17. **Recognition result.** The committed synthetic clip "Yesterday I studied two more hours of Polity." was transcribed on the device as "Yesterday, I studied two more hours of polity." and became a valid study-time change for yesterday.

## Review and saving

18. **Transcript editing.** Every edit applies at once and drops proposals and answers; Save disappears until Read it again.
19. **Clarification.** On the card it's about: which record, add or replace, which day; the same request re-runs with the answer.
20. **Follow-ups.** With a draft waiting, the orb adds to it; spoken corrections ("actually three hours") repair it; **Record again** starts afresh.
21. **Confirmation.** All approvable changes start ticked; ticking adds prerequisites, unticking removes dependants. One **Save N changes**, pointer or keyboard only.
22. **Expiry.** 15 minutes from the request; then **Prepare again**. Tested with a moved clock.
23. **Duplicate prevention.** The same words within ten minutes need "It's a separate change"; retries reuse the request id, so nothing applies twice.
24. **Outcome labels.** "Recorded in demo", "Saved on this device", "Waiting to sync", "Verified in your account", plus problem labels. The demo never claims a cloud (checked in the e2e). See [CONFIRMATION_AND_OUTCOMES.md](CONFIRMATION_AND_OUTCOMES.md).
25. **The mandatory sentence.** In the browser demo, "Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective." became six changes: Polity +2 h, Fundamental Rights completed, Parliament revised (not on the queue), water +1 L after health permission, Spectrum page 212 → 242, the weekly History objective done. One Save recorded all six in the demo; the Library then showed 242 / 640 pp. The sample gained the Spectrum book and the objective for this.

## Safety

26. **Demo isolation.** The demo host re-checks the build mode, demo mode, the demo flag and that no account is active before every step; any breach refuses. No flush, no cloud read. See [DEMO_ISOLATION.md](DEMO_ISOLATION.md).
27. **No production writes.** `productionExecution` stays `false`; execution accepts synthetic ids only; signed-in accounts get no Echo (e2e). In the demo the e2e found no storage writes, no non-GET requests, no requests to the cloud and nothing leaving localhost.
28. **Rollout.** `NEXT_PUBLIC_ECHO_MODE` is `demo` or `off`; anything else is off; unset is off in production. A build with Echo off ships no runtime and `microphone=()` (e2e `--off`). See [FEATURE_AVAILABILITY.md](FEATURE_AVAILABILITY.md).
29. **Permissions.** Health and diary each need their own yes; the diary's exact words show before saving; both reset when the workspace closes. See [PERMISSIONS_HEALTH_AND_DIARY.md](PERMISSIONS_HEALTH_AND_DIARY.md).

## Experience

30. **Personal words.** "Remember this name for this account" after a pick, a second explicit save, then review, remove and reset in settings. See [PERSONAL_WORDS.md](PERSONAL_WORDS.md).
31. **Walkthrough.** "How to use Echo" plays an Echo walkthrough in the per-feature system, on sample values, with source contracts.
32. **Focus independence.** Echo writes neither `profile.focus` nor `focusCredits` nor timer state; it notes a running session and warns when Focus already credited the same subject that day. Both verified in the browser. See [FOCUS_COEXISTENCE.md](FOCUS_COEXISTENCE.md).
33. **Accessibility and themes.** Named controls, focus trap and return, live announcements, 44px targets, reduced motion, reduced transparency, forced colours. Four themes × eight widths (320 to 1920 px) captured, each checked for fit and sideways scrolling.

## Quality

34. **Engine fixes.** Four defects from earlier phases, found by the browser tests and fixed with tests: a clarified topic threw; older health days failed verification; the worklet was blocked by the CSP; speech errors without a draft were invisible. See [PHASE_05_ENGINE_FIXES.md](PHASE_05_ENGINE_FIXES.md).
35. **Tests.** tsc, lint and the class check clean; unit 870/870; Echo e2e 25/25 and `--off` 1/1; dock e2e 18/18; Focus e2e 15/15; shared First Load JS unchanged at 104 kB. Not re-run: accounts, theme, popups, admin, echo-lab e2e, `test:db`, SEO audit, bundle report, `echo:bench`. See [PHASE_05_TEST_RESULTS.md](PHASE_05_TEST_RESULTS.md).
36. **Vercel.** Commit `3483592` was blocked ("Git author kiro-agent must have access to the project on Vercel"; the bot said kiro-agent isn't a member of "amanjaiman1's projects"). Commit `5b0778d`, same author, deployed successfully after the repository became public. This phase's head commit went to "Vercel is deploying your app" rather than blocked, so the block looks transient and tied to the repository's earlier private state. If it recurs, the owner can redeploy from the Vercel dashboard or push a commit of their own; nothing here impersonates the owner.
37. **GO / NO-GO for Phase 06: GO, with conditions.** The workspace, voice path and safety boundaries hold in the browser. Before any real account is offered Echo, Phase 06 must: add a server-read kill switch; run a security review of the cloud host (flush and read-back) with the demo's isolation tests carried over; test Firefox, Safari and a real network download; re-run the suites not run here; and decide spoken Hindi. Do not merge PR #96 on the strength of this phase alone: it should be reviewed by the owner first.

Known limitations: [PHASE_05_KNOWN_LIMITATIONS.md](PHASE_05_KNOWN_LIMITATIONS.md). Architecture: [PHASE_05_ARCHITECTURE.md](PHASE_05_ARCHITECTURE.md).
