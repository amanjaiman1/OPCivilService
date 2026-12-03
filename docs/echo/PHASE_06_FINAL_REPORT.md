# Project Echo & Focus, Phase 06: final report

Branch `feat/echo-phase-01-intelligence-foundation`, PR #96. Not merged, not deployed to production, no database migration, no paid or external AI service. `productionExecution` is still `false`. DoOrDie-DataGuardian was not touched.

## Summary

1. **Outcome.** A release candidate that is safe to merge with everything off. Focus is ready for students after one owner check. Echo stays in the interactive demo, with every change reviewed before it is saved; English voice is demo-only; Hindi and Hinglish voice are off; Echo never writes to a real account.
2. **Delivered in Phase 06.** Main merged twice (conflicts resolved); a held-out typed benchmark on three accounts, recorded before tuning, and five fixes it found; an independent English-voice switch; a fix for Focus's switch failing open; the acceptance journey and the "engine loads only when opened" checks in the browser; every regression suite rerun; a switch-matrix script; this dossier.
3. **Not delivered.** A run-time kill switch, server-authoritative receipts, real-device and human-speech testing, Hindi or Hinglish voice, and the 95% typed target.

## Baseline and merges

4. **First merge.** After Phase 05, main was 18 commits ahead (intent simplification, #100 and #101). Merged in `a7ea914`; conflicts resolved in `mocks/composer.tsx`, `books/page.tsx`, `current-affairs/page.tsx`, `goals/goal-form.tsx` (main's redesign kept) and `mistakes/page.tsx`. Type check and lint clean, unit tests 925/925 after it.
5. **Second merge.** Main then gained the home page redesign (#102, 12 commits). Merged cleanly in `ca04193` (only `package.json` overlapped). Main's new home page suite 15/15 and the creator suite 10/10 on the merged tree.

## Issue register

6. **21 issues, no P0** (`ISSUE_REGISTER.md`). 12 are P1 and 9 are P2. 8 resolved with tests, 3 restricted (the capability stays off), 3 accepted with bounds, 7 open. The unresolved P1s concern capabilities this release keeps off (Hindi and Hinglish voice #9; real-account execution #11, #12, #20), except #13, which is in the app's existing backup restore, predates this PR and doesn't involve Focus or Echo.

## Typed intelligence

7. **Held-out corpus.** 85 cases in `tests/echo/corpus-phase06.ts`, written from the brief's rules before the engine ran on them, on three synthetic accounts whose records give the same words different right answers. Tagged by language, module and operation.
8. **First run, as written.** 65/85 exact (76.5%), 6 wrong valid proposals of 52. By language: English 51/68, Indian English 3/3, Hindi 3/3, romanized Hindi 3/6, Hinglish 5/5.
9. **Triage.** The 6 wrong valid proposals came from 5 general defects (P1). Separately, 5 cases had wrong expectations; their corrections are kept apart (`PHASE06_CORRECTIONS`) and applied only in runs labelled "corrected".
10. **Fixes, as general rules.** In-sentence corrections now apply to typed text in the orchestrator, as they did to speech; incrementality is decided per amount; a clause's own revision word beats a borrowed "complete"; negation carries across a cut without punctuation; "or maybe three" hedges the amount before it.
11. **After the fixes.** 72/85 as written, 0 wrong valid of 50. With the corrected expectations: 77/85 (90.6%); numbers 36/36, dates 29/29, clarifications 14/14, multi-intent 23/24; 4 over-refusals of 54.
12. **Fresh variations.** 16 new wordings of the fixed rules, written after the fixes and run once: 14/16, 0 wrong valid. Both failures are safe.
13. **What still fails.** 8 corrected cases ask or refuse where they could propose (deferred items, total hours, 30 h, mistake status, graph links, mock names). None writes anything wrong (#8).
14. **Regression corpora.** Phase 01–02 dev 86/86 and held-out 118/118, Phase 03 dev 49/49 and held-out 61/61, recall and precision 64/64, on the final tree. One Phase 01 expectation changed on purpose: "Actually set economy to 2 hours" is a repair.
15. **Against the targets.** 95% exact: **not met**. Wrong valid proposals: 0 after the fixes. Critical execution: 24/24 exact and verified.
16. **Speed.** Proposing takes 4.4 ms on 127 records, 3.9 ms on 197 and 12.9 ms on 1,822 (median, cold caches); the 10-clause demo 15.2 ms.

## Audio

17. **Measured.** 60 synthetic clips through Whisper base int8 and the final engine: 45/60 end to end. English 29/32 (90.6%), English in Hindi-accented voices 6/6, Hinglish 6/15, Hindi 1/3, silence 3/4, babble noise 1/3. Amounts kept 55/60. 0 wrong valid proposals. Real-time factor about 0.54.
18. **Not measured.** No human, accented or noisy-room recordings were available. English voice has passed only on synthetic speech.
19. **Hindi and Hinglish voice.** Far below target; no build value can turn them on. Typed Hindi and Hinglish stay.

## Controls

20. **Voice switch.** `NEXT_PUBLIC_ECHO_VOICE`: `en` or `off`; unset is `en` where Echo is offered; anything else is off with a warning. Voice off builds no speech runtime and serves `microphone=()`; typing still works. Browser: `--voice-off` 1/1.
21. **Focus switch fixed.** A mistyped `NEXT_PUBLIC_FOCUS_MODE` (`OFF`, `false`, `disabled`) turned Focus on for every account, production included. Now off with a warning, in `next.config.mjs` and `focusRollout()` (#19, unit-tested).
22. **Independent controls.** Focus, the Echo workspace and English voice each have a build switch. Echo typed shares the workspace's switch, because every spoken request becomes reviewed text read by the same interpreter. Hindi and Hinglish voice have no switch. The model is approved in code (`product.approved`). Real-account execution is a code constant.
23. **Switch matrix.** `node scripts/rollout-matrix.mjs` resolves `next.config.mjs` for 13 combinations: unknown values are off, voice values other than `en` are off, and nothing set on production is Focus off, Echo off, `microphone=()` (`evidence/phase06/rollout-matrix.md`).

## Models

24. **Licences, checked live.** `onnx-community/whisper-base@27a07b4b52b3` declares Apache-2.0: approved, English only. The small and tiny exports declare no licence at their pinned revisions: lab only. `npm audit`: 0 vulnerabilities.

## Security and privacy

25. **Execution boundary.** Every executable proposal is account-, target- and date-bound, typed, explicitly approved within 15 minutes against a digest of what was shown, replay-protected and revalidated. No service-role key in the browser, no execution endpoint (`FINAL_SECURITY_REVIEW.md`).
26. **Isolation.** Zero isolation failures in the tests run; signed-in accounts get no Echo.
27. **Privacy.** The microphone opens only on a press; audio, transcripts and approvals stay in memory; in the demo no request leaves the machine except the model download. Residual: Tag Manager loaded on a marketing page can remain after an in-app link; limit its triggers to marketing paths before Echo goes on (#17).

## Concurrency and verification

28. **One device.** Keys, ledger, receipts, Web Locks, 15-minute approvals and preconditions stop every repeat tested; the browser journey repeats a request and nothing changes twice.
29. **Across devices.** No exactly-once guarantee. Two offline devices that each add to the same field merge to one addition, silently when the amounts are equal (probe in `FINAL_CONCURRENCY_AND_REPLAY_SAFETY.md`, #20). Focus credits have their own merge rule and are unaffected.
30. **Cloud verification.** In the lab, every action ends `content_verified`. The demo never claims the cloud. Focus credits are confirmed against the cloud's copy (mock database). Real Supabase wasn't exercised.
31. **Restore check.** The app's backup restore compares counts, not content: an independent P1 (#13), not redesigned here.

## Devices and performance

32. **Devices.** Only Chromium on Linux, headless, without a GPU, was available. Firefox, Safari, real Macs, Windows and phones are untested. Owner procedure for a MacBook Air M2 16 GB: `FINAL_DEVICE_COMPATIBILITY.md`.
33. **Page weight.** Shared First Load JS 104 kB, unchanged. `/dashboard` 430.7 KB against 394.6 KB on 20 November; Echo's and Focus's eager share is about 1.5 KB. Workspaces and the engine load when opened (Focus 16.6 KB, Echo 19.6 KB plus 136.3 KB).
34. **Voice downloads.** Speech runtime 15 MB (WebAssembly) or 29 MB (WebGPU) from the app's own domain; model 79.4 MB from Hugging Face, once per browser, only on Download.

## Cost

35. **Running cost.** Nothing paid, no server function, no new table. Free tiers relied on: Supabase Free (500 MB database, 5 GB egress) and Vercel Hobby (100 GB transfer, non-commercial use).
36. **100 students.** Free, with room.
37. **1,000 students.** Echo as released is free. Focus on for all of them outgrows the free database within about a year, and the egress limit sooner, because each credit check reads the whole row (#21).
38. **10,000 students.** Not free with Focus on. Typed Echo stays within the limits; voice for everyone would exceed Vercel's transfer (`FINAL_ZERO_COST_REPORT.md`).

## Data Guardian

39. **Compatible, unchanged.** Snapshot schema still 20, no SQL added, `test:db` passes, admin and Data Guardian scenarios 37/37. Focus and Echo data travel inside the profile and journal.

## Tests

40. **Passed.** On the final tree: type check, lint, class check, 940/940 unit tests, `test:db`, Focus 15/15, dock 18/18, accounts 24/24, themes 16/16. After main's second merge: Echo 25/25, Echo off 1/1, voice off 1/1, home 15/15, creator 10/10. Before it: Echo with screenshots 27/27, popups 13/13, admin 37/37, Echo lab 15/15, SEO audit clean (`FINAL_TEST_RESULTS.md`).
41. **Skipped and blocked.** Firefox and WebKit (not installed); real devices, a real microphone, WebGPU, human speech, real Supabase and production backups (unavailable).

## For the owner

42. **Deploying.** Merge with the three switches unset on Production; check the build log, the `Permissions-Policy` header and the dock (`OWNER_DEPLOYMENT_GUIDE.md`).
43. **Activating.** Focus in the demo, Focus for students after a Preview check with its own database, typed Echo in the demo after the Tag Manager check, then English voice after the Mac test (`FEATURE_ACTIVATION_GUIDE.md`).
44. **Disabling.** Instant Rollback to the previous production deployment (no build), or set the switch off and redeploy (one build). There is no run-time kill switch (`EMERGENCY_DISABLEMENT.md`).
45. **On the Mac.** Clone, `npm ci`, start the mock database, build and start on port 3100, test in Chrome and Safari, fill in the results table (`FINAL_DEVICE_COMPATIBILITY.md`).
46. **Blockers.** Per capability in `RELEASE_BLOCKERS.md`.

## Decisions

47. **GO / NO-GO.**

| # | Decision | Verdict |
|---|---|---|
| 1 | Focus timer | **GO** |
| 2 | Focus persistence | **GO** on a single device |
| 3 | Focus journal credit | **GO**, at most once per merged account history (not server-enforced) |
| 4 | Echo typed interpretation | **GO for the demo** with mandatory review (0 wrong valid proposals); **NO-GO** without review (90.6% against 95%) |
| 5 | Typed execution on real accounts | **NO-GO** (#11, #12, #20) |
| 6 | English voice | **NO-GO for general release** (synthetic speech only); **GO for the demo**, with transcript review, after the owner's Mac test |
| 7 | Hindi voice | **NO-GO** |
| 8 | Hinglish voice | **NO-GO** |
| 9 | Model distribution | **GO** for Whisper base int8 only; **NO-GO** for small and tiny (no declared licence) |
| 10 | Production execution (`productionExecution`) | **NO-GO**: stays `false` |
| 11 | Cross-device integrity | **NO-GO** for Echo on real accounts; **conditional GO** for Focus (at most once per merged history, overlaps need a tick) |
| 12 | Account privacy | **GO for the demo**, once the Tag Manager triggers are limited to marketing paths |
| 13 | PR #96 | **Ready for the owner's review and a default-off merge**; not merged by the agent; activation beyond the defaults is not authorised by this report |

48. **Migrations.** None for the default-off release. Real-account execution would need a server-authoritative receipts table or function, not prepared.
49. **Commits.** Phase 06: `a7ea914` (first merge), `95dab91` (held-out benchmark and five fixes), `ae62625` (voice switch and browser journey), `ca04193` (second merge), and the commit carrying the Focus switch fix, the switch matrix and this dossier. Vercel built `a7ea914` successfully; the PR shows the status of the newest commit.
50. **The owner's request to fix merge conflicts after Phase 05.** Done twice: `a7ea914` resolved the conflicts with #100 and #101; `ca04193` merged #102, which had none. Both are pushed, and the PR is mergeable.
