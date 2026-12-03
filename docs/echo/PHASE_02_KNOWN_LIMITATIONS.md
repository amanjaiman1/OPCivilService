# Project Echo — Phase 02 Known Limitations

## Recognition

- **Hindi and Hinglish speech is not usable yet.** Held-out Hinglish clips
  pass 1/7 for every model; FLEURS Hindi CER is 35% with small and 109%
  (48% script-neutral) with base. Typed Hinglish works.
- **Misheard numbers** become valid-looking proposals: tiny heard
  "chaar kilometre" as "8kms". Tiny isn't offered; the transcript is
  always shown and editable first.
- **Vocabulary** outside the prompt list is often misspelt ("lax macanth"
  without the prompt); a person's own names are only used if they opt in.
- **Fillers and questions**: "Um, I studied…" came out once as "Am I
  studied…?", which Echo reads as a question and records nothing.
- **Partial transcripts** re-run the whole window, so they are offered
  only on WebGPU, or 4+ threads with base.
- No timestamps from the model: segment times come from where the audio
  was cut.

## Evaluation

- Synthetic voices (Kokoro) for the end-to-end set; real speech only from
  FLEURS (read Wikipedia sentences, not study logs). No Indian-English or
  real Hinglish set (Svarah, IndicVoices are gated): `en-hi-voice` is an
  accent proxy only.
- Measured on one machine without a GPU; WebGPU, Safari, Firefox, phones
  and Macs are untested ([DEVICE_COMPATIBILITY.md](DEVICE_COMPATIBILITY.md)).
- The held-out audio set has now been seen: future changes need a new one.

## Product

- Internal only: no product page uses Echo; production execution is off.
- Models download from huggingface.co; small and tiny's ONNX repositories
  declare no licence ([MODEL_LICENSES.md](MODEL_LICENSES.md)).
- A follow-up recording is read as a repair of the unapplied draft only
  when it is one; otherwise it replaces the draft.
- The idempotency ledger is still in memory (Phase 01); a reload forgets
  which changes were applied.
- Synthetic accounts are dated around 25 November 2026; the lab uses that
  date unless "device clock" is ticked.
