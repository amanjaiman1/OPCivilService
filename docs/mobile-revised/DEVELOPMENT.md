# Developing the native app

The native app lives in `apps/mobile` and is a standard Expo SDK 58 project. These steps assume the product owner's Apple Silicon MacBook Air (16 GB). Run one platform at a time: an iOS build and an Android build at once will make a 16 GB machine swap.

## 1. Requirements

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 22.13+ on the 22 line, or 24.3+ (not 23 or 25) | Expo SDK 58 requirement |
| Xcode | 26.4 or newer, with an iOS 26 or 27 simulator | Xcode 27 opens simulators through Device Hub; Expo CLI handles this |
| CocoaPods | Installed by Xcode command-line tools, or `brew install cocoapods` | Used by the iOS build |
| Android Studio | Current, with SDK 36 and 37 and an **ARM64** system image (API 35 or 36) | Only needed for Android |
| JDK | 17 | Android Studio ships one |

Expo Go cannot run this app. The encrypted database (SQLCipher) and other native modules need a **development build**, which the commands below make.

## 2. First run

```sh
cd apps/mobile
npm install
cp .env.example .env.local        # then fill in the values (section 3)
npx expo run:ios                  # builds the development app and opens the iOS Simulator
```

The first iOS build takes several minutes. It creates `apps/mobile/ios`, which is generated and not committed. What the app opens depends on section 3:

- **With the Supabase variables set:** the welcome screen. Sign in with an account made in the web app against the same project; the app opens Home with that account's data, and keeps it in the encrypted database on the simulator.
- **Without them:** development and preview builds open the demo's sample account in memory, on the web references' clock, for comparing screens with `evidence/web/`. `/design` shows every primitive; switch themes and Reduce transparency there.

For Android, quit the iOS Simulator first, start an emulator from Android Studio's Device Manager, then:

```sh
npx expo run:android
```

## 3. Environment variables

Put them in `apps/mobile/.env.local`, which git ignores. Only public values belong here.

| Variable | Purpose | Example |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | The Supabase project the app signs in to. Use a development or staging project, never production, while developing | `https://<project>.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | The project's publishable anon key. Row-level security protects the data | from the Supabase dashboard |
| `EXPO_PUBLIC_WEB_ORIGIN` | The web app's origin, for its API routes and links out ("Create your account", "Forgot password?", the Admin Center, and the links in emails). **Not** where the interface loads from: that is always the app's own bundle. Without it, those links are left out | `http://localhost:3000` or a preview URL |
| `APP_VARIANT` | `development` (default), `preview` or `production`. It sets the name, identifier and URL scheme: `site.itsdoordie.app.dev` / `doordie-dev`, `site.itsdoordie.app.preview` / `doordie-preview`, `site.itsdoordie.app` / `doordie` | `development` |

Never put the Supabase service-role key, VAPID private keys or any other server secret in these files.

## 4. Daily work

```sh
cd apps/mobile
npx expo start --dev-client       # starts Metro; the installed development app connects to it
```

- **No rebuild needed** for JavaScript, styles, screens and shared code in `src/lib` (Metro watches it). Changes reload in place.
- **Rebuild with `npx expo run:ios` / `run:android`** after any of these:
  - adding, removing or upgrading a package with native code (anything installed with `npx expo install`)
  - editing `app.config.ts` plugins, permissions or identifiers
  - changing fonts or icons in the native configuration
- **Upgrade packages with `npx expo install <package>`.** It picks versions that match SDK 58.
- **Web design values come from the CSS.** After changing the web's CSS, run `npm run design:tokens` at the repository root, then check the native app against the change. `npm test` fails until the tokens are regenerated.

## 5. Checks

From `apps/mobile`:

```sh
npm run typecheck                 # TypeScript
npm run lint                      # ESLint
npm test                          # Jest component tests
npx expo export --platform ios    # bundles the JavaScript; proves imports resolve
npx expo export --platform android
npx expo-doctor                   # dependency and configuration check
```

From the repository root, the web and shared-code checks still apply: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run test:db`, `npm run test:e2e`, `npm run test:e2e:admin`.

Accounts and sync, end to end, in the app's browser preview against the local mock Supabase (no device needed; the web app runs beside it as the account's other device). After `npm run test:e2e` has built the web app against the mock:

```sh
cd apps/mobile
env $(node ../../scripts/mock-supabase.mjs --print-env | sed 's/^NEXT_PUBLIC_/EXPO_PUBLIC_/' | grep EXPO_PUBLIC_SUPABASE | xargs) \
  EXPO_PUBLIC_WEB_ORIGIN=http://localhost:3100 npx expo export --platform web --output-dir dist/web-cloud
cd ../.. && node scripts/mobile-parity/native-accounts.e2e.mjs      # --shots keeps a picture of each step
```

## 6. Screenshots and recordings for parity

See `DEVICE_VERIFICATION.md`:

- iOS: `xcrun simctl io booted screenshot <file>.png`, and `xcrun simctl io booted recordVideo <file>.mov` for motion.
- Android: `adb exec-out screencap -p > <file>.png`, and `adb shell screenrecord /sdcard/<file>.mp4` for motion.

Name the files after the web references in `evidence/web/` and put them in `evidence/native/<ios|android>/<theme>/`.

## 7. Troubleshooting

| Problem | Fix |
| --- | --- |
| Red screen "Unable to resolve module" for a shared file | Restart Metro with a clean cache: `npx expo start --dev-client -c` |
| The app opens the old JavaScript | Close it, then reopen it from the development menu (shake, or Cmd+D in the iOS Simulator) |
| An iOS build fails after a package change | `npx expo prebuild --clean --platform ios`, then `npx expo run:ios` |
| An Android build fails after a package change | `npx expo prebuild --clean --platform android`, then `npx expo run:android` |
| The emulator is very slow | Use an ARM64 image. Close the iOS Simulator and other heavy apps |
| Fonts look like the system font | The splash screen waits for fonts; if it doesn't, the Metro log shows the font error. Reinstall with `npm install` and rebuild |
| Logs | Metro's terminal shows JavaScript logs. Native logs: Xcode's console (Window › Devices and Simulators) or `adb logcat` |
