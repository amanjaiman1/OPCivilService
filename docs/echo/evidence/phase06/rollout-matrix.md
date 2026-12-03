| Build | Focus | Echo | Voice | Microphone | Warning |
|---|---|---|---|---|---|
| production, nothing set | off | off | off | `microphone=()` |  |
| preview, nothing set | demo | demo | en | `microphone=(self)` |  |
| local build, nothing set | on | demo | en | `microphone=(self)` |  |
| production, ECHO_MODE=demo | off | demo | en | `microphone=(self)` |  |
| production, ECHO_MODE=demo, VOICE=off | off | demo | off | `microphone=()` |  |
| preview, ECHO_MODE=off | demo | off | off | `microphone=()` |  |
| preview, ECHO_MODE=on (not a value) | demo | off | off | `microphone=()` | [echo] NEXT_PUBLIC_ECHO_MODE=on isn't "demo" or "off": Echo is off. |
| preview, VOICE=hi | demo | demo | off | `microphone=()` | [echo] NEXT_PUBLIC_ECHO_VOICE=hi isn't "en" or "off" (no other spoken language is approved): voice is off, typing still works. |
| preview, VOICE=hinglish | demo | demo | off | `microphone=()` | [echo] NEXT_PUBLIC_ECHO_VOICE=hinglish isn't "en" or "off" (no other spoken language is approved): voice is off, typing still works. |
| preview, VOICE=EN (typo) | demo | demo | off | `microphone=()` | [echo] NEXT_PUBLIC_ECHO_VOICE=EN isn't "en" or "off" (no other spoken language is approved): voice is off, typing still works. |
| preview, ECHO_MODE=off, VOICE=en | demo | off | off | `microphone=()` |  |
| production, FOCUS_MODE=on | on | off | off | `microphone=()` |  |
| production, FOCUS_MODE=OFF (typo) | off | off | off | `microphone=()` | [focus] NEXT_PUBLIC_FOCUS_MODE=OFF isn't "on", "demo" or "off": Focus is off. |
