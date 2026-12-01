/*
 * Development only: the demo's sample account, the same made-up data the
 * web's demo and its reference screenshots use, on the references' clock,
 * so native screens can be compared with docs/mobile-revised/evidence/web/
 * number for number. Never used for a real account.
 */
import { loadSampleAccount } from "@/lib/demo/load";

/**
 * Whether this build opens the preview: development builds, and builds made
 * with EXPO_PUBLIC_PREVIEW=1 (the browser preview, which a development
 * bundle can't serve statically). Store builds have neither.
 */
export const PREVIEW_BUILD = __DEV__ || process.env.EXPO_PUBLIC_PREVIEW === "1";

/**
 * 10:00 on Tuesday 1 December 2026, in the device's own time zone: the
 * references were taken at that local time (in India), so the date, the
 * greeting and every day-based figure match whatever zone the simulator
 * is set to.
 */
export const PREVIEW_NOW = new Date(2026, 11, 1, 10, 0, 0);

/**
 * The sample account in the shared store, in memory only, exactly as the
 * web's demo loads it: no account is active, so nothing is written to the
 * device or synced (lib/account/scope.ts).
 */
let loading: Promise<void> | null = null;

/** Loads it once per launch, so changes made while trying the app stay until it restarts, as in the web's demo tab. */
export function loadPreviewAccount(): Promise<void> {
  loading ??= loadSampleAccount(PREVIEW_NOW);
  return loading;
}
