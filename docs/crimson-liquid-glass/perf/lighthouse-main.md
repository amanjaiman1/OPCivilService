# Lighthouse (mobile, lab) — 2026-12-02

http://localhost:3430, median of 3 runs per page. Lab results on a simulated phone; real-visitor Core Web Vitals come from Search Console.

| Page | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 96 | 100 | 100 | 100 | 2714 ms | 1208 ms | 34 ms | 0.000 | 338 KB |
| `/features` | 95 | 100 | 100 | 100 | 2819 ms | 1207 ms | 58 ms | 0.000 | 303 KB |
| `/upsc-mock-test-tracker` | 95 | 100 | 100 | 100 | 2828 ms | 1208 ms | 62 ms | 0.000 | 335 KB |
| `/blog/upsc-mistake-notebook` | 96 | 100 | 100 | 100 | 2819 ms | 1209 ms | 56 ms | 0.000 | 321 KB |

- **warn** /: LCP 2714 ms (lab)
- **warn** /features: LCP 2819 ms (lab)
- **warn** /upsc-mock-test-tracker: LCP 2828 ms (lab)
- **warn** /blog/upsc-mistake-notebook: LCP 2819 ms (lab)
