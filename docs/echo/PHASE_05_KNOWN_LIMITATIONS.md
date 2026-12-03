# Echo Phase 05: known limitations

1. **Demo only.** No real account can use Echo. Execution refuses non-synthetic accounts by design (`productionExecution: false`).
2. **No runtime kill switch.** The rollout is build-time; the run-time checks are the demo host's isolation checks. A server-read setting needs a migration and is Phase 06 work.
3. **Voice is English only.** Spoken Hindi and Hinglish aren't accurate enough with the approved model; they can be typed.
4. **One model.** Whisper base int8 (79.4 MB). Small (about 252 MB) and tiny stay disabled until their pinned exports declare a licence.
5. **One thread on WebAssembly.** The app isn't cross-origin isolated, so transcription on a processor is slower than in the lab.
6. **No partial transcripts.** Words appear after Stop. Re-transcribing while someone speaks wasn't affordable on one thread.
7. **Interpretation and record resolution are one state.** There's no separate signal for "resolving existing records".
8. **Cloud states unreachable in the demo.** Waiting to sync, Synced, Verified in your account and Conflict are implemented and unit-tested, not seen in the browser.
9. **Focus overlap is shown once the change is settled.** An add-or-replace question has no exact minutes yet, so the overlap note appears after the answer.
10. **Chromium only.** Firefox and WebKit weren't available in the sandbox.
11. **Download tested from local files.** The e2e suite answers the model host's addresses from `.echo-cache/models`; a real download over the network was verified in Phase 02, not in this pass.
12. **The demo resets on reload.** Its records, drafts and personal words live in the tab's memory.
13. **Several regression suites weren't re-run** (accounts, theme, popups, admin, echo-lab e2e, database, SEO, bundle report). See [PHASE_05_TEST_RESULTS.md](PHASE_05_TEST_RESULTS.md).

**Phase 06 update.** These are carried into the consolidated [ISSUE_REGISTER.md](ISSUE_REGISTER.md), with priorities and release restrictions. Item 13 is closed: every regression suite was rerun in Phase 06 ([FINAL_TEST_RESULTS.md](FINAL_TEST_RESULTS.md)). Item 2 remains open (register #11, [EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md)). Voice now has its own switch, `NEXT_PUBLIC_ECHO_VOICE` ([FEATURE_ACTIVATION_GUIDE.md](FEATURE_ACTIVATION_GUIDE.md)).
