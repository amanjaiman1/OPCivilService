import type { ExpoConfig } from "expo/config";

/*
 * The native DoOrDie app's configuration, per build variant:
 *   development  a development client, for daily work against a dev project
 *   preview      an internal test build
 *   production   the store build; refuses to build without real identifiers
 *
 * Only public values belong here (the Supabase URL and its anon key are
 * public; row-level security protects the data). Server secrets never do.
 * Every variable is described in docs/mobile-revised/DEVELOPMENT.md.
 */

type Variant = "development" | "preview" | "production";

const variant = (process.env.APP_VARIANT ?? "development") as Variant;
if (!["development", "preview", "production"].includes(variant)) {
  throw new Error(`APP_VARIANT must be development, preview or production, not "${variant}".`);
}

const IDENTIFIERS: Record<Variant, { name: string; scheme: string; ios?: string; android?: string }> = {
  development: { name: "DoOrDie Dev", scheme: "doordie-dev", ios: "app.doordie.mobile.dev", android: "app.doordie.mobile.dev" },
  preview: { name: "DoOrDie Preview", scheme: "doordie-preview", ios: "app.doordie.mobile.preview", android: "app.doordie.mobile.preview" },
  // The store identifiers are the product owner's decision, so they come from the environment.
  production: {
    name: "DoOrDie",
    scheme: "doordie",
    ios: process.env.DOORDIE_IOS_BUNDLE_ID,
    android: process.env.DOORDIE_ANDROID_PACKAGE,
  },
};

const ids = IDENTIFIERS[variant];
if (variant === "production" && (!ids.ios || !ids.android)) {
  throw new Error("A production build needs DOORDIE_IOS_BUNDLE_ID and DOORDIE_ANDROID_PACKAGE.");
}

const config: ExpoConfig = {
  name: ids.name,
  slug: "doordie-mobile",
  version: "0.1.0",
  scheme: ids.scheme,
  orientation: "default",
  icon: "./assets/icon.png",
  // The app follows the account's theme, not the device's.
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: ids.ios,
    supportsTablet: true,
  },
  android: {
    package: ids.android,
    // Drawn by scripts/generate-icons.py from the web's icon renderer. The
    // themed (monochrome) icon needs a mark-only drawing, still to make.
    adaptiveIcon: {
      backgroundColor: "#6C5CE7",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    // Only for the in-browser preview of native components; see DEVICE_VERIFICATION.md.
    bundler: "metro",
    output: "single",
    favicon: "./assets/favicon.png",
  },
  plugins: [
    "expo-router",
    "expo-asset",
    ["expo-splash-screen", { backgroundColor: "#F7F6FC", image: "./assets/splash-icon.png", imageWidth: 120 }],
    "expo-font",
    "expo-secure-store",
    // The local copy of each account is an encrypted SQLCipher database.
    ["expo-sqlite", { useSQLCipher: true }],
  ],
  experiments: {
    typedRoutes: false,
  },
  extra: {
    variant,
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? null,
    webOrigin: process.env.EXPO_PUBLIC_WEB_ORIGIN ?? null,
  },
};

export default config;
