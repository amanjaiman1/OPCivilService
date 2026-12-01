# Lighthouse (mobile, lab) — 2026-12-01

http://localhost:3430, median of 3 runs per page. Lab results on a simulated phone; real-visitor Core Web Vitals come from Search Console.

| Page | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 93 | 100 | 100 | 100 | 3143 ms | 1359 ms | 37 ms | 0.000 | 351 KB |
| `/upsc-syllabus-tracker` | 95 | 100 | 100 | 100 | 2913 ms | 1359 ms | 36 ms | 0.000 | 351 KB |
| `/blog/how-to-track-upsc-preparation` | 95 | 100 | 100 | 100 | 2825 ms | 1358 ms | 58 ms | 0.000 | 333 KB |

- **warn** /: LCP 3143 ms (lab)
- **warn** /upsc-syllabus-tracker: LCP 2913 ms (lab)
- **warn** /blog/how-to-track-upsc-preparation: LCP 2825 ms (lab)
