# Phase 03 privacy and security review

| Area | Control | Evidence |
|---|---|---|
| Data leaves the device | No external AI, no upload. Echo's only fetch is model files (`browser/model-store.ts`, SHA-256 checked) | lab e2e: 53 requests, all GET to localhost, none with a body |
| Audio | Held in memory while recording and dropped once transcribed; the microphone is released on stop, cancel, pause, account switch, sign-out and pagehide | lab e2e scenarios |
| Diary | Diary entries are written only from the words said, with the diary permission. Existing entries are never read into Echo's context, and an entry's words are never scanned for flags | `tests/echo-phase03-safety.test.ts` |
| Health | Life clauses need the health permission | `tests/echo-phase03-safety.test.ts` |
| Other accounts | Scope and generation checked at every step; a mention of another account refuses the request | safety and runtime tests |
| Prompt injection | Instructions, markup and account references refuse the whole request, including inside dictated titles, names and notes | corpus v3 security cases; lab e2e |
| Destructive or bulk commands | "Delete all my mocks", "mark every topic completed": refused, nothing written | lab e2e, safety tests |
| Trusted writes only | Every write is a store action in the registry's allowlist for that field; parameters are validated before execution | registry and execution tests |
| Approval | Explicit per batch; the approval hash binds the exact proposals; expires after 15 min | execution tests |
| Replay and races | Receipts, the in-memory ledger, per-account lock, preconditions | CONCURRENCY_AND_REPLAY_SAFETY.md |
| Production | `enabled` and `productionExecution` false; runtime off by default with a kill switch; nothing in the app imports Echo | `tests/echo-isolation.test.ts`; the bundle report finds no `lib/echo` module |

Findings from this phase, all fixed:

- Flags weren't read inside dictated words (3 held-out cases). Now they
  are, except in a diary entry.
- A command verb with a bulk word wasn't refused. Now it is.
- A recogniser's trailing comma refused a safe request
  (`interpretation_invalid`). This failed closed, so it wasn't unsafe; it
  is fixed.

Open: the text shown for a refused clause can be cut short ("Delete all
my" / "mocks"). The refusal itself still covers the whole request
(PHASE_03_KNOWN_LIMITATIONS.md).
