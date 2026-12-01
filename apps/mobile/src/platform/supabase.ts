/*
 * The native app's Supabase client, in place of the web's `lib/supabase.ts`.
 * Shared code imports `@/lib/supabase` as the web does; Metro and Jest hand
 * it this module instead (metro.config.js, jest.resolver.js), with the same
 * exports. The same project and the same row-level security: one account,
 * one dataset.
 *
 * Differences from the browser's client:
 * - The session is kept in the device's storage (./storage.ts): on a phone,
 *   the encrypted database, whose key is in the Keychain or Keystore. A
 *   session is larger than secure storage holds comfortably (2 KB), so it
 *   isn't kept there itself.
 * - No session in the address bar: email links open the web app.
 * - Tokens refresh while the app is in the foreground, and the refresh
 *   pauses in the background, as Supabase advises for React Native.
 */
import "./storage";
import { AppState, Platform } from "react-native";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readKey, removeKey, writeKey } from "@/lib/account/scope";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** True when Supabase is configured for this build. Without it, the app has no accounts. */
export const isCloudConfigured = Boolean(url && anonKey);

/** Where the signed-in session is kept: the web's key, in the device's storage. */
export const AUTH_STORAGE_KEY = "upsc-chronicle-auth";

/** What an email link carried in the address. Links open the web app, so never anything here. */
export interface AuthRedirect {
  type: string | null;
  error: string | null;
  errorCode: string | null;
}
export const initialAuthRedirect: AuthRedirect | null = null;

const sessionStorage = {
  getItem: (key: string) => readKey(key),
  setItem: (key: string, value: string) => {
    writeKey(key, value);
  },
  removeItem: (key: string) => removeKey(key),
};

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        storage: sessionStorage,
        storageKey: AUTH_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

if (supabase && Platform.OS !== "web") {
  const client = supabase;
  AppState.addEventListener("change", (state) => {
    if (state === "active") void client.auth.startAutoRefresh();
    else void client.auth.stopAutoRefresh();
  });
}

/** Password resets happen in the web app, from the email's link. */
export function isPasswordRecovery(): boolean {
  return false;
}

export function endPasswordRecovery(): void {}
