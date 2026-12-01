/* ════════════════════════════════════════════════════════════════
   WHAT A PUSH SUBSCRIPTION MAY BE
   The server sends every background notification, and every test push, to
   the endpoint a browser registered. Without a check, a signed-in account
   could register any address and have the server make requests to it
   (server-side request forgery): an internal host, a cloud metadata address
   or a plain-HTTP service. Browsers' push services all use public HTTPS
   hosts, so the endpoint must be one: https, a hostname rather than an IP
   address, on the default port, with no credentials, and no local names.
   The keys are checked for the sizes the Web Push encryption needs.
   Pure, so the tests can run it.
   ════════════════════════════════════════════════════════════════ */

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type ParsedSubscription = { ok: true; value: PushSubscriptionInput } | { ok: false; error: string };

const MAX_ENDPOINT = 2048;
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;
const LOCAL_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home", ".corp", ".intranet", ".arpa"];

function decodedLength(v: string): number {
  return Buffer.from(v.replace(/=+$/, ""), "base64url").length;
}

/** True for an endpoint the server may send to. */
export function isAllowedPushEndpoint(raw: string): boolean {
  if (raw.length > MAX_ENDPOINT || /[\s\\]/.test(raw)) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  // IPv6 literals arrive bracketed; IPv4 literals, including shortened and
  // numeric forms the parser already normalised, end in a number.
  if (host.startsWith("[") || /^[0-9.]+$/.test(host) || /\.\d+$/.test(host)) return false;
  if (!host.includes(".") || host === "localhost") return false;
  return !LOCAL_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/** Checks a subscription sent by the browser. */
export function parsePushSubscription(body: unknown): ParsedSubscription {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const { endpoint, p256dh, auth } = b;
  if (typeof endpoint !== "string" || typeof p256dh !== "string" || typeof auth !== "string" || !endpoint || !p256dh || !auth) {
    return { ok: false, error: "endpoint, p256dh and auth are all required." };
  }
  if (!isAllowedPushEndpoint(endpoint)) {
    return { ok: false, error: "That isn't a push service address this server can use." };
  }
  // An uncompressed P-256 public key is 65 bytes; the auth secret is 16.
  if (!BASE64URL.test(p256dh) || p256dh.length > 120 || decodedLength(p256dh) !== 65) {
    return { ok: false, error: "The subscription's p256dh key isn't valid." };
  }
  if (!BASE64URL.test(auth) || auth.length > 40 || decodedLength(auth) !== 16) {
    return { ok: false, error: "The subscription's auth secret isn't valid." };
  }
  return { ok: true, value: { endpoint, p256dh, auth } };
}
