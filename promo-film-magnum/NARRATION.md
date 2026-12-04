# Narration

THE UNSEEN JOURNEY, as placed in the mix (`src/lib/timeline.json`). Generated
with Kokoro-82M (Apache-2.0) by `scripts/audio/vo.py`, one line at a time.

**The voice.** A blend chosen by measurement (`scripts/audio/audition.py`):
`af_heart` 75 % with `hf_alpha` 25 %, read with British English phonemes
(Kokoro `lang_code="b"`), speed 0.84 to 0.90 per line. Six candidates read the
same three lines and were scored for predicted naturalness (UTMOS-22,
SpeechMOS), transcription errors (faster-whisper) and pitch:

| Candidate | UTMOS-22 | Errors | Median pitch |
| --- | --- | --- | --- |
| **af_heart 75 % + hf_alpha 25 %, British phonemes** (chosen, at 0.88) | **4.55** | 0 | 196 Hz |
| af_heart, American | 4.53 | 0 | 189 Hz |
| af_heart, British | 4.53 | 0 | 190 Hz |
| af_heart 60 % + bf_emma 40 %, British | 4.52 | 0 | 186 Hz |
| bf_emma, British | 4.42 | 0 | 177 Hz |
| af_bella, American | 4.40 | 0 | 192 Hz |

The Hindi voice in the blend gives the refined international English a light
Indian colour. The brand is spoken "Do or Die" (its phonemes are given to
Kokoro so the three words stay distinct); captions use the written form.

**Treatment** (per line): high-pass 85 Hz, +1.2 dB warmth at 190 Hz, −1.6 dB
at 340 Hz, +1.4 dB presence at 3.1 kHz, +1.2 dB air at 10.5 kHz, a split-band
de-esser at 6.8 kHz, a slow 2.4:1 compressor. No breath effects; the mix adds
a short, quiet room.

**Checked:** every line transcribed back with Whisper medium.en: 0 errors in
220 words (`public/audio/vo/vo.json`). The finished mix, music and all, was
transcribed as one file: 1 error in 220 words ("task" heard as "toss").

| In | Line |
| --- | --- |
| 0:00.80 | Every extraordinary dream begins with an ordinary day. |
| 0:04.85 | The early mornings. |
| 0:06.42 | The late nights. |
| 0:07.95 | The pages that never seem to end. |
| 0:10.95 | Am I moving forward? |
| 0:13.45 | Preparation is already difficult. |
| 0:16.65 | Managing it shouldn't be. |
| 0:19.60 | Introducing DoOrDie. |
| 0:21.95 | A personal operating system for your civil services preparation. |
| 0:27.55 | Turn your ambition into direction. |
| 0:30.05 | Your direction into plans. |
| 0:32.25 | And your plans into meaningful daily progress. |
| 0:36.05 | Capture your study hours, completed topics, goals and habits. |
| 0:40.55 | Record your work once. |
| 0:42.55 | Let your preparation come together. |
| 0:46.60 | Understand what you've learned. |
| 0:48.90 | Know what to revise. |
| 0:53.10 | Discover where you need to improve. |
| 0:55.95 | Because every mistake has something to teach you. |
| 1:00.30 | Focus without distractions. |
| 1:02.75 | Build discipline that lasts. |
| 1:06.20 | And remember, preparation isn't only about studying. |
| 1:09.90 | It's about taking care of yourself. |
| 1:12.45 | For the thoughts that belong only to you, there's a little space of your own. |
| 1:17.40 | After an entire day of preparation, the last thing you need is another task. |
| 1:24.20 | Meet Echo. |
| 1:25.85 | Simply tell Echo about your day, in your own words. |
| 1:30.70 | Review what you've shared. |
| 1:32.55 | Confirm. |
| 1:33.95 | And get back to what matters. |
| 1:36.10 | An entire ecosystem. |
| 1:38.15 | Designed around your journey. |
| 1:40.40 | And what does all of this cost? |
| 1:43.45 | Nothing. |
| 1:45.00 | Because the tools that help you pursue your dream shouldn't stand between you and it. |
| 1:50.40 | DoOrDie. |
| 1:51.90 | You bring the ambition. |
| 1:53.75 | We bring the system. |
| 1:55.80 | Start your journey. |
| 1:57.35 | For free. |

**Changes from the brief's script, and why.** The Echo sequence (19 s) had to
fit inside the 120 seconds, so three lines were cut ("And somewhere between
ambition and exhaustion, a question remains.", "One beautifully connected
experience.", "Becoming a little better than yesterday.") and two shortened
("Capture your study hours, completed topics, goals and habits."; "It's about
taking care of yourself."). "Simply tell DoOrDie about your day" became
"Simply tell Echo about your day, in your own words": the film shows typed
entry, the way students use Echo where it is switched on, and the phrase says
so without claiming voice.

To record a human voice instead, read each line to the same length (± 0.2 s),
save it as `public/audio/vo/<id>.wav` (48 kHz) and run `scripts/audio/score.py`.

## The Focus Edition

As placed in `src/lib/timeline-focus.json`: the film's lines on their
scenes' new clocks, without L21 "Focus without distractions.", L22 "Build
discipline that lasts.", L24 "It's about taking care of yourself." and L34
"Designed around your journey.", and with THE ART OF FOCUS read by the same
narrator, the same blend and the same treatment (`scripts/audio/vo.py F01 F02
F03A F03B F03C F04`; every line transcribed back with no errors):

| Time | Line | Speed |
| --- | --- | --- |
| 0:57.25 | In a world constantly competing for your attention, every focused moment matters. (F01) | 0.88 |
| 1:02.55 | Introducing Focus Mode. (F02) | 0.86 |
| 1:04.55 | Choose your session. (F03A) | 0.88 |
| 1:05.95 | Silence the noise. (F03B) | 0.86 |
| 1:07.30 | Immerse yourself in what matters. (F03C) | 0.88 |
| 1:09.45 | And turn your time into meaningful progress. (F04) | 0.88 |

The brief's third sentence is read as three lines (F03A–C) so each lands on
its picture: the choice of mode, the press of Start, the session. The whole
sentence as one line (F03) is in `vo.json` too, unused. To replace the voice,
record these lines the same way and run `scripts/audio/score_focus.py`.
