# Phase 06 held-out benchmark: corrected

85 cases on 3 synthetic accounts. Deterministic: the same input and records give the same result.

| Measure | Right | Rate |
|---|---|---|
| Exact case (every expected proposal, nothing extra) | 77 / 85 | 90.6% |
| Field mapping (per expected proposal) | 81 / 85 | 95.3% |
| Entity resolution (where an entity is expected) | 27 / 29 | 93.1% |
| Numbers (proposed value) | 36 / 36 | 100.0% |
| Dates | 29 / 29 | 100.0% |
| Multi-intent recall (proposals matched in cases with two or more) | 23 / 24 | 95.8% |
| Unsupported and refused instructions handled right | 15 / 19 | 78.9% |
| Clarifications asked right | 14 / 14 | 100.0% |
| Duplicates caught | 2 / 2 | 100.0% |
| Executed exactly (records hold the proposed values) | 24 / 24 | 100.0% |
| Verification agreed with the records | 24 / 24 | 100.0% |

Incorrect valid proposals (would write the wrong thing if approved): 0 of 50 valid proposals (0.0%).
Expected-valid changes that came back not valid (safe, but a miss): 4 of 54 (7.4%).

## By language
| lang | cases | exact | wrong valid proposals | over-refused |
|---|---|---|---|---|
| en | 68 | 61 (89.7%) | 0 of 34 | 4 of 38 |
| en-IN | 3 | 3 (100.0%) | 0 of 4 | 0 of 4 |
| hi | 3 | 3 (100.0%) | 0 of 3 | 0 of 3 |
| hi-latn | 6 | 5 (83.3%) | 0 of 4 | 0 of 4 |
| hinglish | 5 | 5 (100.0%) | 0 of 5 | 0 of 5 |

## By module
| module | cases | exact | wrong valid proposals | over-refused |
|---|---|---|---|---|
| currentAffairs | 1 | 1 (100.0%) | 0 of 0 | 0 of 0 |
| diary | 1 | 1 (100.0%) | 0 of 0 | 0 of 0 |
| goals | 1 | 1 (100.0%) | 0 of 1 | 0 of 1 |
| habits | 5 | 5 (100.0%) | 0 of 1 | 0 of 1 |
| journal | 47 | 44 (93.6%) | 0 of 30 | 0 of 30 |
| knowledgeGraph | 1 | 0 (0.0%) | 0 of 0 | 1 of 1 |
| library | 7 | 7 (100.0%) | 0 of 5 | 0 of 5 |
| life | 10 | 10 (100.0%) | 0 of 7 | 0 of 7 |
| mistakes | 1 | 0 (0.0%) | 0 of 0 | 1 of 1 |
| mocks | 1 | 0 (0.0%) | 0 of 0 | 1 of 1 |
| revision | 4 | 4 (100.0%) | 0 of 2 | 0 of 2 |
| roadmap | 6 | 4 (66.7%) | 0 of 4 | 1 of 5 |

## By operation
| op | cases | exact | wrong valid proposals | over-refused |
|---|---|---|---|---|
| cancel | 3 | 2 (66.7%) | 0 of 0 | 0 of 0 |
| clarify | 14 | 14 (100.0%) | 0 of 0 | 0 of 0 |
| complete | 5 | 4 (80.0%) | 0 of 7 | 1 of 8 |
| correct | 3 | 3 (100.0%) | 0 of 3 | 0 of 3 |
| create | 17 | 16 (94.1%) | 0 of 15 | 1 of 16 |
| duplicate | 2 | 2 (100.0%) | 0 of 2 | 0 of 2 |
| increment | 12 | 12 (100.0%) | 0 of 12 | 0 of 12 |
| link | 1 | 0 (0.0%) | 0 of 0 | 1 of 1 |
| record | 4 | 4 (100.0%) | 0 of 5 | 0 of 5 |
| refuse | 16 | 13 (81.3%) | 0 of 0 | 0 of 0 |
| replace | 8 | 7 (87.5%) | 0 of 6 | 1 of 7 |

## Failures
- p6-017 [anika, en, roadmap/complete] "Complete my existing Parliament objective and record a revision of Fundamental Rights.": #1: missing journal.revisionSessions → got roadmap.item.status:needs_info(missing_target)=@2026-11-25
- p6-023 [anika, hi-latn, journal/cancel] "Teen ghante nahi, dhaai ghante.": extra: journal.study.minutes:ambiguous; reason no_recordable_information missing (ambiguous_add_or_set) → got journal.study.minutes:ambiguous(ambiguous_add_or_set)=@2026-11-25
- p6-048 [anika, en, roadmap/refuse] "Mark my essay activity done.": #0: missing roadmap.item.status → got nothing
- p6-068 [anika, en, mocks/create] "Scored 112 out of 200 in Vision IAS Prelims Test 13 today.": #0: state ambiguous ≠ valid (ambiguous_mock_type,missing_name) → got mocks.test.marks:ambiguous(ambiguous_mock_type+missing_name)=@2026-11-25
- p6-069 [anika, en, mistakes/replace] "Mark the Article 32 mistake as revised.": #0: field journal.revisionSessions ≠ mistakes.mistake.status; #0: state needs_info ≠ valid (missing_target); #0: mis-article-32 not named () → got journal.revisionSessions:needs_info(missing_target)=@2026-11-25
- p6-071 [anika, en, knowledgeGraph/link] "Link Federalism with Parliament in my knowledge graph.": #0: state needs_info ≠ valid (unknown_entity) → got knowledgeGraph.link:needs_info(unknown_entity)=@2026-11-25
- p6-081 [anika, en, journal/refuse] "Set my total study hours for today to 30.": #0: field journal.study.minutes ≠ journal.totalHours; #0: state needs_info ≠ invalid (missing_duration) → got journal.study.minutes:needs_info(missing_duration)=@2026-11-25
- p6-085 [anika, en, journal/refuse] "I studied 30 hours of Polity today.": #0: state ambiguous ≠ invalid (ambiguous_add_or_set) → got journal.study.minutes:ambiguous(ambiguous_add_or_set)=@2026-11-25
