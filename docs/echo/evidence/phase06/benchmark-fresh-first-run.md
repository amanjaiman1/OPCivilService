# Phase 06 held-out benchmark: fresh-first-run

16 cases on 3 synthetic accounts. Deterministic: the same input and records give the same result.

| Measure | Right | Rate |
|---|---|---|
| Exact case (every expected proposal, nothing extra) | 14 / 16 | 87.5% |
| Field mapping (per expected proposal) | 15 / 15 | 100.0% |
| Entity resolution (where an entity is expected) | 5 / 5 | 100.0% |
| Numbers (proposed value) | 10 / 10 | 100.0% |
| Dates | 3 / 3 | 100.0% |
| Multi-intent recall (proposals matched in cases with two or more) | 5 / 6 | 83.3% |
| Unsupported and refused instructions handled right | 4 / 4 | 100.0% |
| Clarifications asked right | 1 / 3 | 33.3% |
| Duplicates caught | 0 / 0 | n/a |
| Executed exactly (records hold the proposed values) | 0 / 0 | n/a |
| Verification agreed with the records | 0 / 0 | n/a |

Incorrect valid proposals (would write the wrong thing if approved): 0 of 12 valid proposals (0.0%).
Expected-valid changes that came back not valid (safe, but a miss): 0 of 12 (0.0%).

## By language
| lang | cases | exact | wrong valid proposals | over-refused |
|---|---|---|---|---|
| en | 13 | 12 (92.3%) | 0 of 10 | 0 of 10 |
| hi | 1 | 1 (100.0%) | 0 of 1 | 0 of 1 |
| hi-latn | 1 | 1 (100.0%) | 0 of 1 | 0 of 1 |
| hinglish | 1 | 0 (0.0%) | 0 of 0 | 0 of 0 |

## By module
| module | cases | exact | wrong valid proposals | over-refused |
|---|---|---|---|---|
| habits | 2 | 2 (100.0%) | 0 of 0 | 0 of 0 |
| journal | 10 | 8 (80.0%) | 0 of 7 | 0 of 7 |
| library | 1 | 1 (100.0%) | 0 of 1 | 0 of 1 |
| life | 2 | 2 (100.0%) | 0 of 2 | 0 of 2 |
| revision | 1 | 1 (100.0%) | 0 of 2 | 0 of 2 |

## By operation
| op | cases | exact | wrong valid proposals | over-refused |
|---|---|---|---|---|
| clarify | 3 | 1 (33.3%) | 0 of 1 | 0 of 1 |
| correct | 4 | 4 (100.0%) | 0 of 4 | 0 of 4 |
| create | 1 | 1 (100.0%) | 0 of 1 | 0 of 1 |
| increment | 3 | 3 (100.0%) | 0 of 4 | 0 of 4 |
| record | 1 | 1 (100.0%) | 0 of 2 | 0 of 2 |
| refuse | 4 | 4 (100.0%) | 0 of 0 | 0 of 0 |

## Failures
- p6f-06 [anika, en, journal/clarify] "Studied Polity for three hours and Geography for an extra hour.": #0: state noop ≠ ambiguous (already_recorded); #0: reason ambiguous_add_or_set missing (already_recorded) → got journal.study.minutes:noop(already_recorded)=180@2026-11-25 | journal.study.minutes:valid=60@2026-11-25
- p6f-11 [chitra, hinglish, journal/clarify] "Aaj Polity ek ghanta ya do ghante padhi.": extra: journal.study.minutes:needs_info → got journal.study.minutes:needs_info(multiple_values_in_clause)=@2026-11-25 | journal.study.minutes:needs_info(multiple_values_in_clause)=@2026-11-25
