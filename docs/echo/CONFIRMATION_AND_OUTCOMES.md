# Echo: the review, the one Save, and the outcome (Phase 05)

## The review

Each proposal from the `echo.confirmation/1` contract is a card, grouped by module in the order it would be written:

- the field and the records it names (by the names matched in this account);
- the operation (Add, Replace, New, Complete, Mark, Correct), what's there now and what it would be, the amount added, and the day ("Today", "Yesterday");
- the words it came from;
- warnings ("Not on your revision queue", "The day comes from earlier in what you said");
- for a change that can't be saved yet, the reason and the choices that would settle it (which record, add or replace, which day);
- **What else follows**: the registry's downstream effects and what it builds on;
- for a diary entry, the exact words it would hold.

Unresolved text and notices are listed below the cards.

## Selecting

Every approvable change starts ticked. Ticking a change also ticks what it builds on; unticking removes what builds on it (`withPrerequisites`, `withoutDependents`, unit-tested). The bar shows "N of M selected" and how many are private.

## The one Save

**Save N changes** is the only way anything is written. It responds to a pointer or a key press only (`event.detail` tells which, and the approval records it); nothing spoken can reach it. It is disabled while saving, while a repeat is unconfirmed, and once the approval has expired.

- **Edits**: any change to the transcript drops the review and every answer immediately, so nothing prepared from old words can be saved.
- **Repeats**: the same words as an entry saved in the last ten minutes are flagged; Save stays disabled until the person says it's a separate change.
- **Expiry**: an approval lasts 15 minutes from the request (`ECHO_LIMITS.approvalTtlMs`). The bar shows "Good until 9:46 PM"; after that it offers **Prepare again**, which works the words out against the records as they are now. The check also runs when a tab becomes visible again.

## Outcomes, honestly

`outcomeOf()` (in `labels.ts`) describes each change only as far as it was verified:

| Report | Label |
|---|---|
| Applied and read back, demo | Recorded in demo |
| Applied and read back, no cloud confirmation | Saved on this device |
| Saved locally, cloud not confirmed | Waiting to sync |
| Synced, not yet read back | Synced |
| Read back from the cloud as approved | Verified in your account |
| Applied before | Already recorded |
| Cloud copy differs | Conflict |
| Read back differently | Didn't read back as approved |
| Refused, failed, cancelled | Not applied / Failed / Cancelled, with the reason |

In the demo only "Recorded in demo" and the problem labels can occur; the e2e suite checks that no cloud claim appears. After a partial save, **Try the rest again** proposes the same request again: the receipts make applied changes "already applied", so nothing applies twice. Links ("See it in Daily Journal, Library…") open the pages that hold the records.
