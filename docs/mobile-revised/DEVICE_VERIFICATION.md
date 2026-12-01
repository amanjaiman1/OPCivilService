# Device verification

This records what has been verified on real native renderers, where, and what is blocked. No device or simulator result is claimed unless it is listed here with its evidence.

## What this sandbox can and cannot do

| Check | Possible here | Why |
| --- | --- | --- |
| TypeScript, lint and unit tests for the native app | Yes | Node 22.23.4 |
| Bundle the JavaScript for iOS and Android (`npx expo export --platform ios` / `android`) | Yes | Metro runs on Linux. This proves the app bundles, not that it renders |
| Compile an Android debug build (`expo prebuild` + Gradle) | Yes, slowly | Needs the Android SDK and NDK downloaded (several GB) and JDK 17. It proves native modules link, including SQLCipher |
| Run the Android emulator | **No** | No `/dev/kvm`. The emulator needs hardware acceleration for x86_64 images, and ARM64 images run only on ARM hosts |
| Build or run for iOS | **No** | Needs macOS and Xcode 26.4 or newer |
| Screenshots or recordings of the native app | **No** | Needs one of the above |
| React Native Web preview of native components | Yes | It renders the native component tree through the browser. **It is not native evidence**: blur, shadows, fonts and text layout differ from iOS and Android. It is used only to catch layout mistakes early, and every preview image will be labelled as such |

## Who verifies what

| Platform | Where | By |
| --- | --- | --- |
| iOS Simulator | Product owner's MacBook Air (Apple Silicon, 16 GB), Xcode 26.4 or newer | Product owner, following `DEVELOPMENT.md` |
| Android emulator | Same Mac, Android Studio with an ARM64 system image (API 35 or 36) | Product owner |
| Physical iPhone and Android phone | Product owner's devices, through a development build | Product owner |
| Tablets | iPad simulator; Android tablet emulator | Product owner |

To keep the 16 GB Mac responsive, run one platform at a time. Close Android Studio while building for iOS, and the other way round.

## The gate's screenshots, in three commands

Every screen the design gate is judged against (the 56 web references git keeps) has a link in development and preview builds (`apps/mobile/app/gate.tsx`): the theme, reduced transparency, and what's open, scrolled as the web reference was. A script walks a simulator through all of them, and another puts each beside its web reference.

On the product owner's Mac, with Xcode 26.4 and the **iPhone 16e** simulator (390 × 844 points, the references' size), from the repository root:

```sh
npm install && npx playwright install chromium          # once: the scripts use Playwright
(cd apps/mobile && npm install && npx expo run:ios)     # builds, installs and opens the demo; leave it running
node scripts/mobile-parity/capture-device.mjs --platform ios     # 56 screens, about 4 minutes
node scripts/mobile-parity/compare-native.mjs --platform ios     # writes evidence/compare/ios/index.html
```

- **Android:** start an emulator, `npx expo run:android`, then the same two scripts with `--platform android`.
- **Release timing** instead of a development build: `APP_VARIANT=preview EXPO_PUBLIC_PREVIEW=1 npx expo run:ios --configuration Release`, then add `--scheme doordie-preview` to `capture-device.mjs`.
- **One screen again:** `--only lavender/overlay-search,dark/dashboard--01`. A slow machine: `--wait 5000`.
- The screenshots land in `evidence/native/<platform>/<theme>/`, named as the web references are; git keeps the gate's (`evidence/.gitignore`). Commit them with a row in the verification log below.
- `--platform preview` walks the same links through the browser preview. That is how the links were checked in the sandbox (all 56 open the right screen); it is not native evidence.

## Evidence to collect for each screen

1. Screenshots at 390 × 844 logical points where possible (iPhone 16 or 17; Pixel 9), in Light, Dark and Lavender:
   - iOS: `xcrun simctl io booted screenshot <file>.png`
   - Android: `adb exec-out screencap -p > <file>.png`
2. Recordings for motion (drawer, dock lens, Capture, theme switching):
   - iOS: `xcrun simctl io booted recordVideo <file>.mov`
   - Android: `adb shell screenrecord /sdcard/<file>.mp4`
3. Store them in `docs/mobile-revised/evidence/native/<platform>/<theme>/` with the same names as the web references in `evidence/web/`, so each pair can be compared side by side.
4. For the shell's overlays (Appearance, search, the notification centre), also check:
   - the theme cards' miniatures and the switch on both platforms, and that changing the theme repaints the app at once;
   - search with the keyboard up: the list scrolls above it, a drag dismisses it, and a tap on a row opens the page with the keyboard still up;
   - that "Device" in Appearance's clock follows the phone's locale as a browser's does (it uses the same `Intl` reading), and whether it should follow iOS's and Android's own 24-hour switch instead;
   - the notification centre's panel under the top bar and above the home indicator, and its settings' choice sheets over it.

## Verification log

| Date | Platform | Build | What was checked | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| None yet | | | | | |

## Release blockers from this file

- No native screen has been seen on iOS or Android yet. The design acceptance gate (after 05C) needs at least iOS Simulator and Android emulator screenshots of the shell, drawer, dock, Home, Daily Capture and the shell's overlays in all three themes.
- Physical-device checks (notifications, background actions, secure storage, biometrics if added, performance) have to be done on real phones before release.
