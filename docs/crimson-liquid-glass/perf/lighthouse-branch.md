# Lighthouse (mobile, lab) — 2026-12-02

http://localhost:3430, median of 3 runs per page. Lab results on a simulated phone; real-visitor Core Web Vitals come from Search Console.

| Page | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 95 | 100 | 100 | 100 | 2867 ms | 1360 ms | 24 ms | 0.000 | 344 KB |
| `/features` | 95 | 100 | 100 | 100 | 2820 ms | 1356 ms | 61 ms | 0.000 | 309 KB |
| `/upsc-mock-test-tracker` | 95 | 100 | 100 | 100 | 2892 ms | 1359 ms | 26 ms | 0.000 | 341 KB |
| `/blog/upsc-mistake-notebook` | 95 | 100 | 100 | 100 | 2823 ms | 1357 ms | 63 ms | 0.000 | 327 KB |

- **warn** /: LCP 2867 ms (lab)
- **warn** /features: LCP 2820 ms (lab)
- **warn** /upsc-mock-test-tracker: LCP 2892 ms (lab)
- **warn** /blog/upsc-mistake-notebook: LCP 2823 ms (lab)
