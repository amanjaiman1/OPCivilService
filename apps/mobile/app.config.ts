import type { ExpoConfig } from "expo/config";

/*
 * The native DoOrDie app's configuration, per build variant:
 *   development  a development client, for daily work against a dev project
 *   preview      an internal test build
 *   production   the store build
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

/*
 * The iOS bundle identifier and Android package are DoOrDie's domain,
 * itsdoordie.site, written backwards, so nobody else can claim them. They
 * can't change once the app is in a store. The development and preview
 * builds add a suffix, so all three can sit on one phone.
 */
const STORE_ID = "site.itsdoordie.app";

const IDENTIFIERS: Record<Variant, { name: string; scheme: string; id: string }> = {
  development: { name: "DoOrDie Dev", scheme: "doordie-dev", id: `${STORE_ID}.dev` },
  preview: { name: "DoOrDie Preview", scheme: "doordie-preview", id: `${STORE_ID}.preview` },
  production: { name: "DoOrDie", scheme: "doordie", id: STORE_ID },
};

const ids = IDENTIFIERS[variant];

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
    bundleIdentifier: ids.id,
    supportsTablet: true,
  },
  android: {
    package: ids.id,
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
