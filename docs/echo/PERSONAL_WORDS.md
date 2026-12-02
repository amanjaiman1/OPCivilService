# Echo: personal words in the workspace (Phase 05)

When the person picks a record for a name Echo didn't match exactly (a near spelling like "Fedralism", or an ambiguous "Indian"), the workspace offers: "You picked Federalism for “Fedralism”." with **Remember this name for this account**.

## Flow

1. **Remember this name for this account** proposes `Remember that "Fedralism" means Federalism` through the same runtime (`personal.alias.set`).
2. The confirmation: "Save “Fedralism” as a personal word for Federalism?" with **Save personal word**. It is a separate explicit approval.
3. Saved: "Echo will read “Fedralism” as Federalism for this account." The next time, the same words need no question.

Offers are made only for names of five words or fewer that differ from the record's name, and only after an explicit pick. In the demo the word lasts as long as the tab.

## Review, remove, reset

Echo's settings list every personal word ("“Fedralism” means Federalism") with **Remove**, and **Reset personal words** with a confirmation step ("Remove every personal word for this account?"). Removal uses the store's `removeEchoAliases(id | null)`.

Tested end to end in `tests/e2e/echo.e2e.mjs` (answer, remember, reuse, list, remove).
