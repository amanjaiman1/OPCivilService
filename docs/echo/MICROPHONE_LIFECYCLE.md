# Echo: the microphone's lifecycle (Phase 05)

The microphone opens only on a press of the orb (or **Add more by voice**, **Record again**, **Try again**). Opening the workspace, choosing Speak, downloading and starting the model never ask for it; the e2e suite counts `getUserMedia` calls to prove it.

## States the person sees

| State | Shown as | Microphone |
|---|---|---|
| Ready | "Ready" | Off |
| Requesting permission | "Allow the microphone" | Being asked |
| Recording | "Listening", red dot and timer, orb follows the level | On |
| Paused | "Paused" | Off (tracks stopped) |
| Resuming | "Turning the microphone back on…" | Being asked again |
| Transcribing | "Transcribing on this device…" | Off |
| Finalized | The transcript, editable | Off |
| Cancelled | Announced "Recording cancelled. Nothing was kept." | Off |
| Interrupted | "Paused: the page was hidden…", or a notice (device disconnected, two-minute limit) | Off |
| Failed | The reason and Try again / Type instead | Off |

"Stopping" isn't shown separately: releasing the microphone and starting transcription happen in the same step.

The header's chip always says **Microphone on** or **Microphone off**.

## What turns it off

| Event | Effect | Tested |
|---|---|---|
| Stop | Transcribes what was said | e2e |
| Pause | Releases the tracks; Resume asks again | e2e |
| Cancel | Drops the audio; nothing kept | e2e |
| Closing the workspace (cross, Escape, outside tap) | Cancels | e2e |
| Another page | The provider closes the workspace, which cancels | e2e |
| The page hidden | Pauses, and says why | e2e |
| `pagehide` (leaving, or the back-forward cache) | Cancels | e2e |
| The walkthrough opening | Pauses | by code |
| Account switch or sign-out | The provider unmounts; the controller is disposed | by code (`dispose()`) |
| Recogniser or device failure | Stops, keeps what was said where possible | unit (`VoiceSession`) |

Audio is held in one bounded in-memory buffer (two minutes) and dropped as soon as the transcript exists. It is never stored or sent.

## The orb's motion is real

The orb's core and halo, and the waveform, are driven by the measured RMS level of each block of audio (`controller.onMeter`). With the microphone off nothing moves, and with reduced motion nothing animates. In the e2e run the level peaked above 0.3 while the clip played and fell below 0.2 in the silence after it.
