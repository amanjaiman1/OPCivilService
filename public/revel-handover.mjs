// Shared by the app and the standalone handover page.
export const HANDOVER_PATH = "/updating.html";
export const HANDOVER_KEY = "doordie-update-handover";
export const RELOAD_KEY = "doordie-update-reload";
export const HANDOVER_TTL_MS = 15_000;
export const ACTIVATION_TIMEOUT_MS = 10_000;
export const QUIET_MS = 400;
const FALLBACK = "/dashboard";
const NONCE = /^[a-f0-9]{64}$/;
const ROUTE = /^\/(?:dashboard|books|coach|current-affairs|diary|goals|habits|heatmap|knowledge-graph|mistakes|mocks|performance-review|revision|roadmap|settings|subjects|announcements|journal(?:\/(?:history|\d{4}-\d{2}-\d{2}))?|wellbeing(?:\/[a-z][a-z-]*)?|discover(?:\/[a-z0-9-]+)*|admin(?:\/(?:access|announcements|audit|changelog|feedback|resource-usage|reviews|settings|users|data-guardian(?:\/(?:account|audit|emergency|health|history|import|mass|settings))?|popups(?:\/[a-z0-9-]+(?:\/results)?)?|releases(?:\/[a-z0-9-]+)?))?)$/;

/** @param {unknown} input @param {string} origin */
export function safeUpdateReturn(input, origin) {
  if (typeof input !== "string" || input.length > 2048 || /[\p{Cc}\s\\]/u.test(input)) return FALLBACK;
  const path = input.split(/[?#]/, 1)[0];
  if (!ROUTE.test(path)) return FALLBACK;
  try {
    const decoded = decodeURIComponent(input);
    if (/[\p{Cc}\\]/u.test(decoded) || /%[a-f\d]{2}/i.test(decoded)) return FALLBACK;
    const url = new URL(input, origin);
    if (url.origin !== origin || url.pathname !== path) return FALLBACK;
    return url.pathname + url.search + url.hash;
  } catch {
    return FALLBACK;
  }
}

/**
 * A one-use navigation guard for this tab. Same-origin JavaScript can
 * access sessionStorage and the worker API, so this is a client-side guard.
 * @param {Storage} storage @param {string} fragment @param {string} origin
 * @param {number} now
 */
export function consumeHandover(storage, fragment, origin, now = Date.now()) {
  try {
    const raw = storage.getItem(HANDOVER_KEY);
    storage.removeItem(HANDOVER_KEY);
    const token = fragment.slice(1);
    if (!raw || !NONCE.test(token)) return null;
    const data = JSON.parse(raw);
    if (!data || data.token !== token || !Number.isSafeInteger(data.at) ||
        data.at > now || now - data.at >= HANDOVER_TTL_MS) return null;
    return safeUpdateReturn(data.to, origin);
  } catch {
    return null;
  }
}

export function runHandover() {
  const { hash, search, origin } = location;
  try {
    history.replaceState(null, "", HANDOVER_PATH);
  } catch {
    // The ticket is consumed below even if clearing the fragment fails.
  }
  let to = null;
  try {
    to = consumeHandover(sessionStorage, search ? "" : hash, origin);
    if (!to) sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    // With storage unavailable the update cannot be authorized.
  }
  if (!to) return location.replace(FALLBACK);
  let done = false;
  const back = () => {
    if (done) return;
    done = true;
    location.replace(to);
  };
  if (!("serviceWorker" in navigator)) return back();
  navigator.serviceWorker.addEventListener("controllerchange", back, { once: true });
  setTimeout(async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (done) return;
      if (registration?.waiting) registration.waiting.postMessage({ type: "SKIP_WAITING" });
      else back();
    } catch {
      back();
    }
  }, QUIET_MS);
  setTimeout(back, ACTIVATION_TIMEOUT_MS);
}

if (typeof window !== "undefined" && window.location.pathname === HANDOVER_PATH) runHandover();
