# Lighthouse (mobile, lab) — 2026-12-01

http://localhost:3430, median of 3 runs per page. Lab results on a simulated phone; real-visitor Core Web Vitals come from Search Console.

| Page | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 94 | 100 | 100 | 100 | 3046 ms | 1360 ms | 26 ms | 0.000 | 343 KB |
| `/upsc-syllabus-tracker` | 95 | 100 | 100 | 100 | 2931 ms | 1359 ms | 45 ms | 0.000 | 344 KB |
| `/blog/how-to-track-upsc-preparation` | 95 | 100 | 100 | 100 | 2820 ms | 1359 ms | 57 ms | 0.000 | 326 KB |

- **warn** /: LCP 3046 ms (lab)
- **warn** /upsc-syllabus-tracker: LCP 2931 ms (lab)
- **warn** /blog/how-to-track-upsc-preparation: LCP 2820 ms (lab)
