# Popup Studio: the native app

The native app (`apps/mobile`, Expo, on `feat/phase-05-native-exact-parity`)
was not changed by this work. This is what it needs to show campaigns.

## What it can reuse as it is

Everything in `src/lib/popups/` is free of the DOM, React and web-only
packages (`tests/popups-shared.test.ts` checks this):

- `types.ts`: the campaign definition and every database answer.
- `schema.ts`: `parseDefinition` to check a campaign again before drawing it.
- `client-api.ts`: `popupApi(supabaseClient)`, the seven student functions,
  with "unavailable" when the migration hasn't run.
- `delivery.ts`: openings (`resolveOpening`, with the same 15-minute rule),
  `holdReason` for safe moments, `pickCandidate`, `examYearOf`, `clockOffset`.
- `actions.ts`: `planAction` turns a button into a plan (close, route,
  overlay, link, submit, unavailable). The plan is the contract: each platform
  carries it out its own way.
- `text.ts`: `parseText` for the light formatting, as text runs.
- `youtube.ts`: ids, start times, `embedUrl`, `watchUrl`, error messages.

## What it has to build

1. A host, like `popup-host.tsx`: on each opening, ask
   `platform_my_popups(zone, { platform: "android" | "ios", examYear })`, wait
   for a safe moment (no sheet or modal open, no keyboard up, not in setup or a
   capture), then claim, show, `present`, and `release` if the moment passed.
   Store the opening in memory or `AsyncStorage` for the app's foreground
   session.
2. A renderer for the definition's blocks, buttons and dismissal options with
   the app's own components, in the theme's colours. Unknown blocks are left
   out.
3. Route plans to the app's screens by feature key (`NAV_TARGETS`); overlays to
   Appearance, Daily Capture and Help.
4. Videos: the same click-to-load rule and consent text, then
   `https://www.youtube-nocookie.com/embed/<id>` in a WebView (or a maintained
   YouTube player library) with `playsinline`, reporting `video_started`,
   `video_ended` and `video_failed` with the code.
5. Images: the same public URL rule (`popupMediaUrl` in
   `src/components/popups/media.ts` is web-side but trivial to copy).

Audiences narrowed to `android` or `ios` reach nobody until the native app
reports those platforms.
