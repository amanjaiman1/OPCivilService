# Lighthouse (mobile, lab) — 2026-12-02

http://localhost:3430, median of 3 runs per page. Lab results on a simulated phone; real-visitor Core Web Vitals come from Search Console.

| Page | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 95 | 100 | 100 | 100 | 2865 ms | 1359 ms | 36 ms | 0.000 | 343 KB |
| `/features` | 95 | 100 | 100 | 100 | 2826 ms | 1358 ms | 65 ms | 0.000 | 308 KB |
| `/upsc-mock-test-tracker` | 95 | 100 | 100 | 100 | 2898 ms | 1359 ms | 29 ms | 0.000 | 340 KB |
| `/blog/upsc-mistake-notebook` | 95 | 100 | 100 | 100 | 2822 ms | 1360 ms | 57 ms | 0.000 | 326 KB |

- **warn** /: LCP 2865 ms (lab)
- **warn** /features: LCP 2826 ms (lab)
- **warn** /upsc-mock-test-tracker: LCP 2898 ms (lab)
- **warn** /blog/upsc-mistake-notebook: LCP 2822 ms (lab)
