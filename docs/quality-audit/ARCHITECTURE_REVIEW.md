# Architecture review

## Shape of the system

```
Browser (Next.js 15 App Router, React 18, all app pages client-rendered behind an account gate)
  ├─ Zustand store (lib/store.ts) ── persisted per account in localStorage (lib/account/scope.ts)
  │     └─ domain logic in pure modules: journal, revision, topics, subjects, roadmap, goals,
  │        habit-engine (activity layer), life/sleep, performance, coach/mentor, notifications
  ├─ Sync engine (lib/sync/engine.ts): head/fetch/save/init against chronicle_* functions,
  │     three-way merge, holds, recovery; transport, store and base injected
  └─ Platform client (lib/platform): Admin API, feedback, reviews, presence, live updates

Server (Vercel functions)
  ├─ /api/admin/*: one route table, requireAdmin → platform_admin_* (service role, re-checked in SQL)
  ├─ /api/push/*: subscribe, unsubscribe, test, bedtime action, dispatch (cron)
  ├─ /api/feedback, /api/reviews, /api/presence, /api/report, /api/account/delete
  └─ public pages: server-rendered, no account code

Supabase: one snapshot row per account + platform tables, all behind RLS and definer functions
```

## Assessment

| Area | Finding | Verdict |
| --- | --- | --- |
| Data ownership | Each module owns one record type in one snapshot; other modules read it. The activity layer derives cross-module events with stable ids instead of copying. | Sound. It is why habits, reviews and the coach agree. |
| Sync | Versioned compare-and-swap, stamps, three-way merge, server-side destructive-save holds. Every failure is a named state. | Strongest part of the codebase. Unchanged. |
| Server authority | Admin, feedback, reviews and presence act through definer functions keyed to the caller; ids from bodies are never trusted. Push subscriptions were the exception (QA-002), now closed. | Sound after QA-002. |
| Client vs server responsibilities | Personal records are written and validated on the client and stored as one JSON document; the server guards shape-level safety (blank or destructive saves, schema floor), not per-field business rules. | Appropriate for a single-owner private chronicle. Any future shared or paid capability must be enforced server-side (see SECURITY_REVIEW). |
| Domain purity | Domain modules have no React and no browser globals (checked: the only matches in `lib/coach.ts`, `goals.ts`, `notifications.ts` and similar are a property called `window`). The dispatcher runs the browser's own notification engine on the server. | Ready for reuse by other clients. |
| Size of modules | `store.ts` 2,181 lines (every action), `roadmap.ts` 1,615, `mentor.ts` 1,364, `habit-engine.ts` 1,283; pages up to 1,092 (`subjects/page.tsx`). | Large but cohesive; the logic in pages is mostly presentation. Splitting the store by domain (slices) is the one restructuring worth planning before native work; not done here because it touches every action and the persisted shape for no user-visible gain today. |
| Dependency direction | One inversion: `lib/platform/client.ts` imported `useAdminUpdates` from `components/platform/live-updates`. | Moved to `lib/platform/live-updates.ts` (QA-021); `lib/` no longer imports from `components/`. |
| Duplication | Two "today" mechanisms (render-time reads and per-component minute timers) | Unified in `useToday()` (QA-006). |
| Duplication | `safeNext` lived in a UI file | Moved to `lib/safe-next.ts` with tests (QA-001). |
| Testability | Pure modules and injected engines are tested in Node; the dispatcher's orchestration was untested I/O. | Dispatcher pass extracted with injected dependencies and 8 tests (QA-005). |
| Rendering model | App pages are static shells that render after the account gate; nothing personal is server-rendered or cached. | Correct for privacy and offline use. Page titles needed a client hook (QA-010). |

## Changes made to structure

- `lib/safe-next.ts`, `lib/push-endpoint.ts`, `lib/account/reauth.ts`: trust-boundary checks as pure, tested functions.
- `lib/push-dispatch-run.ts`: the scheduled pass, with the database and push services injected; the route is wiring.
- `lib/hooks.ts`: `useToday()` (shared day clock) and `useDocumentTitle()`.
- `lib/nav.ts`: `appPageTitle()` beside the navigation it reads.
- `lib/entry-guides.ts`: each guide's example and effects as data, read by the guide dialog and Daily Capture alike (`components/tour/guide-example.tsx` draws them).
- `lib/platform/live-updates.ts`: moved from `components/` (QA-021).
- `eslint.config.mjs`: the flat config that replaces `.eslintrc.json` and `next lint`.

No other module was moved, renamed or split. No runtime dependency was added; the development dependencies moved to ESLint 9 and gained `@eslint/eslintrc`.

## Readiness for native clients

| Reusable as is | Needs an adapter | Web only |
| --- | --- | --- |
| Domain modules (journal, revision, topics, roadmap, goals, habit engine, life, sleep, performance, coach, notifications engine), sync merge and engine, integrity rules, types | Store persistence (`localStorage` → device storage), sync base store (IndexedDB) and tab coordination (Web Locks), file storage, push (Web Push → APNs/FCM with the same single-action bedtime credential), theme application | Service worker, install prompt, pre-paint theme script, marketing site |

The snapshot contract (`SNAPSHOT_KEYS`, `STORE_VERSION` 19, the schema floor) is the integration point a native client must honour; `docs/transformation/NATIVE_READINESS.md` lists the rest. Recommended before native work: split the store into per-domain slices behind the same persisted shape, and extract the snapshot schema (types plus `normalizeSnapshot`) into a package-like folder with no web imports. A monorepo is not needed for that.
