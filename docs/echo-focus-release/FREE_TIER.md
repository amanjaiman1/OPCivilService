# Echo & Focus: what the release costs on free plans

Measured on this branch: `node --import tsx scripts/release-measure.ts` (real migrations in an in-memory Postgres), the release browser suite's network log, and `next build` on main and this branch with the same settings. Estimates multiply those measurements by stated assumptions. None of it is a promise of unlimited use.

## Plan limits

| Service | Free allowance | Source |
|---|---|---|
| Supabase Free | 500 MB database per project, 5 GB egress plus 5 GB cached egress a month, 50,000 monthly active users; projects pause after a week of inactivity | [Supabase pricing](https://supabase.com/pricing), [bandwidth and egress](https://supabase.com/docs/guides/storage/serving/bandwidth) |
| Vercel Hobby | The first 100 GB of Fast Data Transfer and the first million function invocations a month | [Vercel fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) |
| GitHub Actions | Free on standard GitHub-hosted runners for public repositories (this one is public) | [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage) |

Checked 3 December 2026. Content was rephrased for compliance with licensing restrictions.

## Measured, per unit

| Item | Size |
|---|---|
| One Echo receipt (row and indexes, at 10,000 rows) | 264 bytes |
| `platform_my_features` answer | 97 bytes of body; count about 1 KB a call with HTTP overhead |
| `echo_commit` answer | 115 bytes |
| A journal day read back by `chronicle_records` | 694 bytes |
| The whole account, as a full read returns it (the demo's sample: 111 journal days) | 156 KB |
| A credited Focus session in the snapshot (record 792 bytes, journal marker 152 bytes) | 946 bytes |
| Echo's speech runtime, served from Vercel, per browser that chooses voice | one WebAssembly file of 14.8 MB (or 28.7 MB on the WebGPU path) and about 250 KB of scripts; cached by content hash; not built at all with `NEXT_PUBLIC_ECHO_VOICE=off` |
| The speech model (whisper-base-int8), per browser, only on Download | 79.4 MB, from the model host (Hugging Face), not from Supabase or Vercel |
| Client JavaScript | Against `main` with FLOW (`cbfe822`), built the same way: first-load JS shared by all unchanged at 104 kB, and no route's first-load JS larger at the build table's 1 kB resolution; 49.7 KB more (18.3 KB gzipped) across all chunks, in Echo's lazily loaded account path and the Admin Center |

## Estimates

Assumptions for the examples: 1,000 students active each day; each makes 10 Echo operations in 5 saves, 15 control checks and 2 Focus credits a day; 30 days a month. HTTP overhead is counted at about 0.5 KB a call.

| Item | Example | Against the free allowance |
|---|---|---|
| Receipts (kept 7 days) | 1,000 × 10 × 7 = 70,000 rows ≈ 18.5 MB | 3.7% of 500 MB. Worst case per account, at the 600-a-day cap: 4,200 rows ≈ 1.1 MB |
| Recovery counts | One small row per account ever restored | Negligible |
| Control checks | 1,000 × 15 × 30 × ~1 KB ≈ 0.45 GB a month | 9% of 5 GB egress |
| An Echo save, beyond what any edit costs | About 3 KB of egress: the version check before it, the answer, and the read-back of the records written (the control check is counted above). The snapshot goes up as with any save; Supabase meters data sent out, not data received | 1,000 × 5 × 30 × 3 KB ≈ 0.45 GB a month, 9% |
| Focus credit read-backs | Before this release, each read the whole account (156 KB for the sample, more for older accounts): 1,000 × 2 × 30 × 156 KB ≈ 9.4 GB a month, over the allowance. Now about 1.2 KB a credited day with overhead | ≈ 70 MB a month |
| Sync | Unchanged. An Echo save adds one version check (a few hundred bytes) when nothing is pending | — |
| Vercel | No new functions or API routes; Echo saves go from the browser to Supabase | Speech runtime only for students who choose voice: 100 GB / 14.8 MB ≈ 6,700 first-time voice browsers a month if nothing else used the allowance |
| GitHub Actions | The quality job now runs on every app change and includes the database checks, which take a few seconds | Free here because the repository is public |

## Focus history

`profile.focus.sessions` has no bound, and the release doesn't delete any of it. At 946 bytes a credited session and 3 sessions a day, an active student's snapshot grows by about 1 MB a year from Focus alone. For comparison, the whole sample account averages about 1.4 KB per journal day (156 KB over 111 days); three Focus sessions add about 2.8 KB a day on top. Every save sends the whole snapshot, and every other device downloads it when something changed, so a heavy Focus user's syncs get steadily larger.

What would contain it, without deleting history: keep sessions older than about 90 days as a compact summary per day in the snapshot, or move them to a table read on demand. Neither is part of this release. Watch Admin Center → Resource usage, which lists snapshot sizes, and plan the change before about a thousand daily Focus users.
