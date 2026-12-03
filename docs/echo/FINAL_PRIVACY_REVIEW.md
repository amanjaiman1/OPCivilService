# Final privacy review

## Audio and transcripts

- The microphone opens only on a press; verified off on stop, pause, cancel, closing, another page, a hidden page, pagehide (browser), and on account switch, sign-out and disposal (code). `getUserMedia` is counted in the e2e: zero calls until a recording is started.
- Audio lives in one bounded buffer (two minutes) in memory and is dropped once transcribed. Transcripts, proposals and approvals stay in the tab's memory. None is written to storage, Supabase, logs, crash reports, analytics, backups or personalization. Diagnostics carry codes and counts only (tested).
- Cache Storage holds only the approved model files (checked and removed in the e2e).

## Network

Recorded in every browser scenario: in the demo, no request leaves localhost, none reaches the (mock) cloud, and none is a write. The only outside host Echo can reach is the model host, from the download worker, after Download (its own CSP; the pages' policy is unchanged). No inference or speech service exists in the code or the dependencies (`tests/echo-isolation.test.ts`).

## Analytics

Google Analytics and Tag Manager load only in the marketing and sign-in layouts, after consent; the app shell loads none, and the demo starts with a full page load, so the app document doesn't inherit them. The app's own click tracking reports only `data-track` elements, none of which are in Echo or Focus.

**Residual risk (owner-side):** a visitor who consented on a marketing page and then followed an in-app link without a reload keeps Tag Manager in the document. A container with "All clicks" or element-visibility triggers could read text in Echo (a proposal's value). Before Echo is offered on a deployment with Tag Manager, restrict the container's triggers to marketing page paths.

## Health and diary

Health readings reach Echo only with permission for that sitting; the diary is never read, and written only on an explicit request with its exact words shown first (tested, verified).
