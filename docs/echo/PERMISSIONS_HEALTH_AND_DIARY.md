# Echo: health and diary permissions (Phase 05)

Health readings and the diary each need their own yes, for one sitting.

## Health readings

- Off by default. Without permission the demo host gives Echo no `lifeLog` at all, so Echo can't read water, sleep, exercise or weight.
- A change to a reading is shown as **Can't record** with "Health readings need your permission to be read and written." It can't be ticked.
- Above the review: **Allow health readings for this entry?** with a plain explanation and **Allow health readings**. Allowing it works the same words out again with the readings (water 2.7 L → 3.7 L in the mandatory sentence).

## The diary

- Off by default. Echo never reads the diary: `snapshotFromStore` has no place for its contents.
- A diary entry is written only when asked for ("Write in my diary: …"). Without permission it is **Can't record**, and its words aren't shown.
- With **Allow the diary**, the card shows "These exact words go into your diary:" and the full text before it can be saved. The confirmation contract itself carries only the length; the workspace reads the exact text from the proposal's parameters.

## Lifetime

Both are switches in Echo's settings as well. They reset when the workspace closes. If anything was proposed with them, it is worked out again without them, so a saved permission can never outlive the sitting. A save already running finishes first, with what it was approved with.

Tested: `tests/e2e/echo.e2e.mjs` (health asks first, diary exact text, permissions off after closing), `tests/echo-phase05.test.ts` (no health readings without permission).
