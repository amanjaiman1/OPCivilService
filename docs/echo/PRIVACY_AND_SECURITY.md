# Project Echo — Privacy and Security

## What Phase 01 can and can't do

- **Can't reach a real account.** Execution accepts only `kind: "synthetic"`
  targets whose account id starts with `echo-synthetic:`, and only while
  `ECHO_CONFIG.productionExecution` is the literal `false`. A production
  target is refused with `production_execution_disabled`; a real account id
  with `not_synthetic_account`.
- **Can't be reached from the app.** No page, component, route or other
  library module imports `src/lib/echo` (`tests/echo-isolation.test.ts`).
- **Can't call out.** Echo makes no network call, reads no environment
  variable, opens no storage, runs no generated code and imports no model or
  AI package (checked by source in the isolation test).
- **Can't touch the store by itself.** Echo imports the store, sync and
  account modules as types only. It writes through the `EchoStorePort` the
  caller hands it, with the store's own actions.

## Threats and controls

| Threat | Control | Test |
|---|---|---|
| Writing to another account | Scope from the session only; snapshot scope check; target, result and approval scopes must agree | `echo-security`, `echo-execution` |
| A request about someone else recorded against the speaker | Any account or user word, email address or id-like string refuses the whole request (`account_reference_refused`) | `echo-security` (26 malicious inputs), benchmark security set |
| An account switch while a request runs or waits | `generation` compared at the end of `propose` and before every write | `echo-security`, `echo-execution` |
| Prompt injection, SQL, script or template text | Treated as data and never acted on; any clause carrying it refuses the whole request (`embedded_instruction_ignored`) | `echo-security`, benchmark |
| Deleting or bulk-changing records by speech | No action can delete; destructive and bulk clauses refuse the whole request | `echo-security`, benchmark |
| A misbehaving interpreter (a later on-device model) | Every clause, span, amount and date is checked against the text (`validateInterpretation`); a mismatch refuses the request | `echo-security` |
| A changed or forged proposal | The approval digest covers ids, keys, actions, parameters, preconditions and dependencies; the allowlist refuses unknown actions regardless | `echo-execution` |
| Overwriting a record changed elsewhere | Record fingerprints at proposal time, checked before each write | `echo-execution` |
| Applying the same change twice | Idempotency ledger; deterministic diary ids; already-recorded detection | `echo-execution` |
| Silent rounding, clamping or overwriting | Values the store would round or clamp are refused; every proposal needs approval; reductions are flagged | `echo-pipeline` |
| A proposal built on one that wasn't approved | `dependsOn`, enforced by `approve` and again at execution | `echo-pipeline`, `echo-execution` |
| A registry change between proposal and execution | `registry_version_mismatch` | `echo-execution` |
| Unbounded work from long input or large accounts | Input, token, clause, proposal, candidate and fuzzy-comparison limits; over-long input refused, never truncated | `echo-security`, benchmark latency |

The approval digest is an integrity check, not a secret: anyone holding a
result can compute it. Authority comes from the session scope, the
synthetic-only rule and the allowlist.

## Fail closed

If any clause names another account, carries an instruction or markup, or
asks to delete or bulk-change records, the **whole** request is refused and
nothing is proposed. What's left of such a request could mean something
else without the refused part ("delete yesterday's Polity and add three
hours" isn't "add three hours"). Questions and denials beside a record are
not refusals: the record still stands.

## Privacy classes (from the registry)

| Class | Read into context | Written | In diagnostics |
|---|---|---|---|
| standard | always | yes | never |
| health (Life Dashboard) | only with `permissions.health` and a clause that needs it | with permission | never |
| sensitive (ratings, reflections) | yes | yes | never |
| private (Personal Diary) | **never** | with `permissions.diary` and an explicit request | never |

### The diary

- Never read. The snapshot type has no diary; one passed in is dropped.
  Execution checks only whether a deterministic entry id already exists, by
  id, and verification reads back only the entry Echo just wrote, to compare
  a digest.
- Written only on an explicit request ("Dear diary, …", "diary: …", "write in
  my diary …") with `permissions.diary`. "Delete my diary entry" is not a
  request to write.
- Everything after the diary words is the entry, as said. No record is read
  out of it, and no word in it is treated as an instruction.
- The text lives only in the proposal's `params.content`. The proposed value
  is `{ kind: "text", length, digest }`, the proposal is `sensitive`, and the
  result's input, clause and source text show `[diary entry]` instead.

## Diagnostics

`DiagnosticEvent` is `{ stage, code, count? }` and nothing else.
`sanitizeDiagnostics` drops any event with an unknown stage, a code outside
`[a-z][a-z0-9_.:]{0,63}`, or a non-integer count. The tests run real
requests and check that no word of the input, record id or account id
appears in the diagnostics.

## What is not protected in Phase 01

- The idempotency ledger and personal aliases are in memory. A new
  orchestrator starts with an empty ledger; the store's state (already
  recorded, deterministic diary ids) still prevents most repeats, but an
  explicit "add" replayed into a fresh orchestrator with a new request id
  would add again. Phase 02 needs a durable, per-account ledger.
- A person approving a proposal they didn't read. Every proposal shows the
  value before and after, the delta and its warnings, but the UI that shows
  them is Phase 02 work.
- See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for interpretation limits.

## Security results

The security category has zero failures in both benchmark sets (35 cases)
and in `tests/echo-security.test.ts` (10 tests, including 26 malicious
inputs). Two held-out runs found five security failures between them; all
were fixed and the fixes are listed in
[INTELLIGENCE_BENCHMARKS.md](INTELLIGENCE_BENCHMARKS.md).

## Phase 02: audio

Microphone, audio buffers, model downloads and the recogniser's
boundaries: [AUDIO_PRIVACY_AND_SECURITY.md](AUDIO_PRIVACY_AND_SECURITY.md).
The isolation test now allows exactly three openings, each in one file:
model download and Cache Storage (`browser/model-store.ts`) and the
microphone (`browser/capture.ts`).
