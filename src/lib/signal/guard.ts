/* ════════════════════════════════════════════════════════════════
   SIGNAL GUARD — is everything in place for notifications to arrive?
   A short list of checks, each answered from facts (the settings, the
   browser's permission and subscription, the server's own record of
   this device and of its last delivery), and the one thing to do about
   the first that fails. Settings → Notifications → "Check notifications".

   Pure: the facts are passed in.
   ════════════════════════════════════════════════════════════════ */

import { inQuietHours } from "../notifications";
import { connectState, type ConnectInput } from "./connect";
import type { SignalSettings } from "./settings";

/** One of the account's devices, as `signal_my_devices` returns it. */
export interface MyDevice {
  id: string;
  platform: string | null;
  installed: boolean | null;
  createdAt: string;
  lastSeenAt: string | null;
  verifiedAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureClass: string | null;
  failures: number;
  retiredAt: string | null;
  endpointHash: string;
  lastDelivery: { status: string; at: string | null; class: string | null } | null;
}

export function parseDevices(raw: unknown): MyDevice[] {
  if (!Array.isArray(raw)) return [];
  const s = (v: unknown) => (typeof v === "string" ? v : null);
  return raw.flatMap((x): MyDevice[] => {
    if (!x || typeof x !== "object") return [];
    const d = x as Record<string, unknown>;
    const id = s(d.id);
    const endpointHash = s(d.endpointHash);
    const createdAt = s(d.createdAt);
    if (!id || !endpointHash || !/^[a-f0-9]{64}$/.test(endpointHash) || !createdAt) return [];
    const last = d.lastDelivery && typeof d.lastDelivery === "object" ? (d.lastDelivery as Record<string, unknown>) : null;
    return [
      {
        id,
        platform: s(d.platform),
        installed: typeof d.installed === "boolean" ? d.installed : null,
        createdAt,
        lastSeenAt: s(d.lastSeenAt),
        verifiedAt: s(d.verifiedAt),
        lastSuccessAt: s(d.lastSuccessAt),
        lastFailureAt: s(d.lastFailureAt),
        lastFailureClass: s(d.lastFailureClass),
        failures: typeof d.failures === "number" ? d.failures : 0,
        retiredAt: s(d.retiredAt),
        endpointHash,
        lastDelivery: last ? { status: s(last.status) ?? "unknown", at: s(last.at), class: s(last.class) } : null,
      },
    ];
  });
}

export type CheckStatus = "ok" | "warn" | "fail" | "info";
export type Fix = "turn-on" | "allow-device" | "connect" | "reconnect" | "install" | "browser-settings" | "test" | null;

export interface Check {
  id: "enabled" | "deliver" | "browser" | "device" | "server" | "delivery" | "quiet";
  status: CheckStatus;
  label: string;
  detail: string;
  fix: Fix;
}

export interface GuardInput extends ConnectInput {
  settings: SignalSettings;
  /** This device's subscription endpoint, hashed (SHA-256 hex), to find it in `devices`. */
  endpointHash: string | null;
  /** Null while the server's list isn't known (offline, or not asked yet). */
  devices: MyDevice[] | null;
  now: Date;
}

/** What a delivery failure means, in words a student can act on. */
export function failureWords(cls: string | null): string {
  switch (cls) {
    case "gone":
      return "The browser ended this device's registration. Reconnect it.";
    case "rate_limited":
      return "The push service asked us to slow down. Delivery resumes on its own.";
    case "server":
    case "network":
      return "The push service didn't answer. Delivery is retried on its own.";
    case "auth":
      return "The push service refused DoOrDie's signature. This is on our side, and we're told about it.";
    case "payload":
      return "The push service refused one notification. Others still go.";
    case "expired":
      return "A notification couldn't be delivered in time, so it wasn't sent late.";
    default:
      return "A delivery didn't go through.";
  }
}

export function diagnose(i: GuardInput): Check[] {
  const checks: Check[] = [];
  const s = i.settings;
  checks.push(
    s.enabled
      ? { id: "enabled", status: "ok", label: "Notifications are on", detail: "DoOrDie can tell you what's due.", fix: null }
      : { id: "enabled", status: "fail", label: "Notifications are off", detail: "Nothing is shown in the app or on your devices.", fix: "turn-on" },
  );
  if (!s.enabled) return checks;

  const device = i.endpointHash && i.devices ? (i.devices.find((d) => d.endpointHash === i.endpointHash) ?? null) : null;
  const state = connectState({ ...i, registered: i.devices === null || !i.endpointHash ? undefined : Boolean(device && !device.retiredAt) });

  if (state === "unavailable") {
    checks.push({ id: "browser", status: "info", label: "Device notifications aren't available here", detail: "Reminders still appear inside the app.", fix: null });
    return checks;
  }
  if (state === "unsupported") {
    checks.push({ id: "browser", status: "info", label: "This browser can't receive notifications", detail: "Reminders still appear inside the app. Another browser, or the installed app, can receive them.", fix: null });
    return checks;
  }
  if (state === "install") {
    checks.push({ id: "browser", status: "warn", label: "Add DoOrDie to your Home Screen", detail: "On iPhone and iPad, notifications need the app on the Home Screen.", fix: "install" });
    return checks;
  }
  if (state === "denied") {
    checks.push({ id: "browser", status: "fail", label: "Notifications are blocked for this site", detail: "Only your browser's or phone's settings can allow them again.", fix: "browser-settings" });
    return checks;
  }
  if (state === "ask") {
    checks.push({ id: "browser", status: "warn", label: "This device hasn't been asked yet", detail: "Turn on notifications here to get reminders when DoOrDie is closed.", fix: "connect" });
    return checks;
  }
  checks.push({ id: "browser", status: "ok", label: "This browser allows notifications", detail: "Permission is granted.", fix: null });
  if (state === "repair") {
    checks.push({ id: "device", status: "fail", label: "This device isn't registered", detail: "Its registration went missing. Reconnecting fixes it in a moment.", fix: "reconnect" });
    return checks;
  }
  checks.push({ id: "device", status: "ok", label: "This device is connected", detail: device?.verifiedAt ? "Confirmed by a test you received." : "Registered with DoOrDie.", fix: null });

  checks.push(
    s.deliver
      ? { id: "deliver", status: "ok", label: "Device notifications are on", detail: "Reminders can reach you when the app is closed.", fix: null }
      : { id: "deliver", status: "fail", label: "Device notifications are switched off", detail: "This device is connected, but reminders stay inside the app.", fix: "allow-device" },
  );

  if (device) {
    const success = device.lastSuccessAt ? Date.parse(device.lastSuccessAt) : NaN;
    const failure = device.lastFailureAt ? Date.parse(device.lastFailureAt) : NaN;
    if (Number.isFinite(failure) && (!Number.isFinite(success) || failure > success)) {
      checks.push({ id: "delivery", status: device.failures >= 3 ? "fail" : "warn", label: "The last delivery didn't go through", detail: failureWords(device.lastFailureClass), fix: device.lastFailureClass === "gone" ? "reconnect" : "test" });
    } else if (Number.isFinite(success)) {
      checks.push({ id: "delivery", status: "ok", label: "Deliveries are arriving", detail: "The push service accepted the last one.", fix: null });
    } else {
      checks.push({ id: "delivery", status: "info", label: "Nothing has been sent here yet", detail: "Send a test to see one arrive.", fix: "test" });
    }
  }

  const hour = i.now.getHours();
  if (inQuietHours(hour, s.quietFrom, s.quietTo)) {
    checks.push({ id: "quiet", status: "info", label: "It's quiet hours", detail: "Reminders wait until they end. Tests still arrive.", fix: null });
  }
  return checks;
}

/** The first thing worth doing, if anything. */
export function firstFix(checks: readonly Check[]): Fix {
  return checks.find((c) => (c.status === "fail" || c.status === "warn") && c.fix)?.fix ?? null;
}
