# Final zero-cost report

## What Focus and Echo cost to run

No paid service, no AI or speech API, no server function, no new table and no SQL. Both run in the browser and store their data inside the account's existing row (`chronicle_state.data`). `npm audit`: 0 vulnerabilities.

| Item | Where it runs | Cost |
|---|---|---|
| Echo's interpretation | Deterministic code in the browser | 0 |
| Echo's speech recognition | Whisper base int8 on ONNX Runtime Web, in a worker on the device | 0 |
| Speech runtime (workers and `.wasm`) | Static files from the app's own deployment, cached as immutable | Counts towards Vercel transfer |
| The model (79.4 MB) | Hugging Face's public hosting, once per browser, only after Download | 0 to the app |
| Focus | Timers in the browser; history in `profile.focus` | 0 |
| Focus credit check | One read of the account's whole row per credit | Counts towards Supabase egress |

## The free tiers it depends on

From the providers' pages, checked 2 December 2026:

- [Supabase Free](https://supabase.com/pricing): 500 MB database per project, 5 GB egress, 50,000 monthly active users, 1 GB file storage, 200 concurrent Realtime connections, 2 active projects, no automatic backups, and projects pause after a week without activity.
- [Vercel Hobby](https://vercel.com/docs/plans/hobby): 100 GB Fast Data Transfer, 1,000,000 CDN requests, 1,000,000 function invocations, 4 hours of active CPU a month; going over pauses the feature for up to 30 days. Hobby is restricted to non-commercial personal use ([Vercel](https://vercel.com/docs/image-optimization/limits-and-pricing)).

Content was rephrased for compliance with licensing restrictions.

## The model at 100, 1,000 and 10,000 students

**Inputs.** Measured: a Focus session record is about 516 bytes; an Echo receipt or personal word is 117 bytes (at most 200 of each, 23 KB); synthetic account rows are 40 KB (46 journal days) and 276 KB (a year, 1,822 records); the speech runtime is 15 MB (WebAssembly) or 29 MB (WebGPU) per browser. **Assumed:** an active student runs 2 Focus sessions on 25 days a month and adds each to the journal (50 credits, so 50 row reads a month); a heavy one runs 6. Sizes are uncompressed JSON, an upper bound: Postgres may store large rows compressed, and responses may be compressed in transit. Only what Focus and Echo add is counted; the app's own sync and Realtime use come on top.

### Focus on for real accounts (it is off in production until the owner sets it)

| | 100 students | 1,000 students | 10,000 students |
|---|---|---|---|
| Focus history after a year, active (310 KB each) | 31 MB | 310 MB | 3.1 GB |
| Focus history after a year, heavy (929 KB each) | 93 MB | 929 MB | 9.3 GB |
| Supabase database limit | 500 MB, shared with all the app's data | same | same |
| Credit-check egress a month, rows of 40 KB | 0.2 GB | 2 GB | 20 GB |
| Credit-check egress a month, rows of 586 KB (a year of data plus a year of Focus) | 2.9 GB | 29 GB | 293 GB |
| Supabase egress limit | 5 GB a month | same | same |
| **Fits the free tier?** | **Yes** | **No, within about a year** (database), and egress exceeds 5 GB once rows pass about 100 KB | **No** |

### Echo as released (the demo only)

| | 100 | 1,000 | 10,000 |
|---|---|---|---|
| Database and Supabase egress | 0 (the demo writes nothing) | 0 | 0 |
| Echo code per browser, first open (156 KB) | 16 MB | 156 MB | 1.6 GB |
| Speech runtime, if every one of them chose voice (15–29 MB) | 1.5–2.9 GB | 15–29 GB | 150–290 GB |
| Vercel transfer limit | 100 GB a month | same | same |
| **Fits?** | Yes | Yes | Typed yes; voice for everyone would exceed it |

The runtime is downloaded again only when its content changes (the folder name is its hash). The model's 79.4 MB per browser comes from Hugging Face (10,000 browsers: about 794 GB there); hosting it on the app's own domain would move that onto Vercel's limit.

### Echo for real accounts (not released)

Receipts and personal words add at most about 47 KB per account (1,000 students: 47 MB). Its cloud read-back would read the whole row once per Save, like Focus's credit check.

## What would keep Focus free beyond about 1,000 active students

Not implemented (each needs a schema change or a server function, outside this phase):

1. Check a credit with a narrow read (a function returning one journal day's minutes and markers) instead of the whole row.
2. Move Focus history out of the row into its own table, or cap the history kept in the row.
3. Or move to Supabase Pro ($25 a month: 8 GB disk, 250 GB egress, per the same page).

## Verdict

- **100 students:** zero cost, with room.
- **1,000 students:** zero cost for Echo as released; Focus on for all of them outgrows the free database within about a year and the egress limit sooner, because each credit reads the whole row.
- **10,000 students:** not on the free tiers with Focus on; Echo typed stays within them; Echo voice for everyone doesn't.
