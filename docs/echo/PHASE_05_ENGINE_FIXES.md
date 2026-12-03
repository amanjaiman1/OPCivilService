# Echo Phase 05: engine fixes found by the browser tests

Putting Echo in front of the real app found four defects in earlier phases' code. Each has a unit test in `tests/echo-phase05.test.ts`.

## 1. Answering "which topic?" threw

"Revised Fedralism" asks whether Federalism was meant. Choosing it re-ran the request, but the mapping agent's `retarget()` didn't fill a topic or revision target from the picked record, so reconciliation returned a change with no parameters, validation called it valid, and `commitToVirtual()` dereferenced `null`. The workspace showed "Echo couldn't read that".

Fix: `retarget()` fills `journal.topic` and `journal.revision` targets from the clarified topic or revision item (`mapping-agent.ts`), and validation never calls a change valid without parameters (`interpretation_invalid`, `validation-agent.ts`).

## 2. A water change "didn't read back as approved"

The app's day writer re-keys a day's health record to `life-<date>` and records `sleepHoursSource: "reported"`. The demo sample (and older records) used other ids and no source, so verification saw two unexpected changes and failed a change that had applied.

Fix: the demo sample now builds days as the app saves them, and verification accepts exactly these two writer normalizations and nothing else (`readback.ts`).

## 3. Recording failed silently in the app

The audio worklet loaded from a Blob URL, which the app's content security policy refuses for worklets. Fix: a same-origin `capture-worklet.js` in the speech runtime ([SPEECH_RUNTIME_HOSTING.md](SPEECH_RUNTIME_HOSTING.md)).

## 4. Speech errors without a draft were invisible

A failure before any transcript existed (a refused microphone) left the workspace saying "Ready". Speech errors now show in the voice panel with Try again and Type instead.
