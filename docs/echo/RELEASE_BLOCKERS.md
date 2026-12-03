# Release blockers

What stands between each capability and its release. Numbers refer to `ISSUE_REGISTER.md`. No P0 is open.

| Capability | Status | Blocked by | What clears it |
|---|---|---|---|
| Merging PR #96 with everything off in production | **Not blocked** | — | The owner's review. Nothing set on Production means Focus off, Echo off, `microphone=()` (`evidence/phase06/rollout-matrix.md`) |
| Focus in the demo | Not blocked | — | `NEXT_PUBLIC_FOCUS_MODE=demo` |
| Focus for signed-in students | Owner check | No real Supabase run in this phase | The Preview check in `../focus/FINAL_FOCUS_RELEASE.md`; plan #21 before about 1,000 active students |
| Typed Echo in the demo | Owner check | #17 (Tag Manager in documents reached by client navigation) | Limit the container's triggers to marketing paths |
| English voice in the demo | Owner check | #18 (no real device or microphone tested) | The Mac test in `FINAL_DEVICE_COMPATIBILITY.md`, filled in |
| English voice for general release | **Blocked** | #10: synthetic speech only (29/32 English clips); no human, accented or noisy-room recordings | A consented human test set: at least 90% audio-to-proposal and 95% of critical numbers and dates, 0 wrong valid proposals; Chrome, Safari and a phone tested |
| Hindi voice | **Blocked** | #9: 1/3 clips; no model passed | A licensed model that passes the same targets on human Hindi speech, then a code change to allow it |
| Hinglish voice | **Blocked** | #9: 6/15 clips | The same, for Hinglish |
| Whisper small or tiny | **Blocked** | The pinned ONNX exports declare no licence (`FINAL_MODEL_LICENSES.md`); tiny misheard numbers | A licensed export, then evaluation |
| Typed interpretation without mandatory review | **Blocked** | #8: 90.6% exact on the corrected held-out set (target 95%); 76.5% on the first run | Raise exact proposals to 95% on a new held-out set |
| Echo executing on signed-in students' accounts | **Blocked** | #11 no run-time kill switch; #12 no server-authoritative receipts; #20 concurrent offline additions merge to one | A server-read switch; a receipts table or function written in the same transaction as the change; operation-aware merging for incremental fields; a security review of the server path; then a reviewed change to `productionExecution` |
| Cross-device integrity for Echo | **Blocked** | #12, #20 | As above |
| Recovery operations (restore confirmed by content) | **Blocked** (independent of Echo and Focus) | #13: the restore check compares counts | A content comparison in `cloudMatches()` |
