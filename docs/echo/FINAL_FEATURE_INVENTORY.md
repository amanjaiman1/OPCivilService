# Final feature inventory

| Capability | Status | Where it runs | Evidence |
|---|---|---|---|
| Focus: Pomodoro, Deep Work, Countdown, Stopwatch; pause, resume, extend, breaks, finish, cancel | Verified | Every build where `NEXT_PUBLIC_FOCUS_MODE` allows | Focus e2e 15/15; unit tests |
| Focus: refresh and navigation recovery, minimized pill, history, insights | Verified | as above | Focus e2e |
| Focus: journal credit once per session, overlap flagged | Verified (single device) | as above | Focus e2e; Echo journey e2e |
| Echo: dock left sector, workspace, first use, themes, widths 320–1920 | Verified | Demo only | Echo e2e, 65 screenshots |
| Echo: typed entry, English, Hindi, romanized Hindi, Hinglish | Verified | Demo only | Benchmarks; e2e |
| Echo: in-sentence corrections, clarifications, permissions (health, diary), personal words | Verified | Demo only | e2e; unit |
| Echo: one Save, 15-minute approval, honest outcomes | Verified | Demo only | e2e |
| Echo: English voice (Whisper base int8, on the device) | Verified in Chromium; synthetic speech only | Demo only, `NEXT_PUBLIC_ECHO_VOICE=en` | e2e; audio bench |
| Echo: Hindi and Hinglish voice | Unsupported (blocked by evaluation) | Nowhere | Audio bench |
| Echo: model download, hash checks, removal | Verified (from local files standing in for the host) | Demo only | e2e |
| Echo: execution against real accounts | Blocked | Nowhere (`productionExecution: false`) | Unit: refused |
| Echo walkthrough | Verified | Demo | e2e |
