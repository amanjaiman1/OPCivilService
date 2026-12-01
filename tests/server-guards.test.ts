import assert from "node:assert/strict";
import { test } from "node:test";
import { authenticatedAt, isRecentSignIn } from "../src/lib/account/reauth";
import { isAllowedPushEndpoint, parsePushSubscription } from "../src/lib/push-endpoint";
import { chunk, mapWithConcurrency } from "../src/lib/push-dispatch";

const token = (claims: Record<string, unknown>) =>
  `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
const NOW = 1_800_000_000;

/* ── account deletion: a recent sign-in, not a recent token ─────── */

test("the sign-in time comes from amr, which a background refresh keeps", () => {
  // Refreshed a minute ago, signed in with a password two hours ago.
  const refreshed = token({ iat: NOW - 60, amr: [{ method: "password", timestamp: NOW - 7200 }] });
  assert.equal(authenticatedAt(refreshed), NOW - 7200);
  assert.equal(isRecentSignIn(refreshed, 600, NOW), false, "a refreshed token is not a fresh sign-in");

  const signedIn = token({ iat: NOW - 30, amr: [{ method: "password", timestamp: NOW - 30 }] });
  assert.equal(isRecentSignIn(signedIn, 600, NOW), true);
});

test("the latest method counts, and odd claims never pass", () => {
  const two = token({ iat: NOW, amr: [{ method: "password", timestamp: NOW - 9000 }, { method: "totp", timestamp: NOW - 20 }] });
  assert.equal(authenticatedAt(two), NOW - 20);
  assert.equal(authenticatedAt(token({ iat: NOW, amr: [] })), null, "an empty amr doesn't fall back to iat");
  assert.equal(authenticatedAt(token({ amr: [{ method: "password", timestamp: "yesterday" }] })), null);
  assert.equal(authenticatedAt("not-a-token"), null);
  assert.equal(isRecentSignIn("not-a-token", 600, NOW), false);
  assert.equal(isRecentSignIn(token({ amr: [{ method: "password", timestamp: NOW + 3600 }] }), 600, NOW), false, "a sign-in from the future is refused");
});

test("a token without amr falls back to when it was issued", () => {
  assert.equal(authenticatedAt(token({ iat: NOW - 10 })), NOW - 10);
  assert.equal(isRecentSignIn(token({ iat: NOW - 601 }), 600, NOW), false);
});

/* ── push: the server only sends to public push services ──────── */

const KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url");
const AUTH = Buffer.alloc(16, 3).toString("base64url");

test("the push services browsers use are accepted", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAA",
    "https://web.push.apple.com/QH7y",
    "https://wns2-par02p.notify.windows.com/w/?token=BQYAAA",
  ]) {
    assert.equal(isAllowedPushEndpoint(endpoint), true, endpoint);
    assert.deepEqual(parsePushSubscription({ endpoint, p256dh: KEY, auth: AUTH }), { ok: true, value: { endpoint, p256dh: KEY, auth: AUTH } });
  }
});

test("internal, plain-HTTP and local addresses are refused", () => {
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/x",
    "https://169.254.169.254/latest/meta-data",
    "https://127.0.0.1/",
    "https://0x7f.1/",
    "https://2130706433/",
    "https://[::1]/",
    "https://localhost/",
    "https://api.localhost/",
    "https://metadata.google.internal/",
    "https://printer.local/",
    "https://intranet/",
    "https://fcm.googleapis.com:8443/fcm/send/x",
    "https://user:pass@fcm.googleapis.com/fcm/send/x",
    "https://fcm.googleapis.com/fcm/send/x y",
    "file:///etc/passwd",
    `https://fcm.googleapis.com/${"a".repeat(2100)}`,
  ]) {
    assert.equal(isAllowedPushEndpoint(endpoint), false, endpoint);
  }
});

test("keys must have the sizes Web Push encryption uses", () => {
  const endpoint = "https://fcm.googleapis.com/fcm/send/x";
  assert.equal(parsePushSubscription({ endpoint, p256dh: "k", auth: AUTH }).ok, false);
  assert.equal(parsePushSubscription({ endpoint, p256dh: KEY, auth: "a" }).ok, false);
  assert.equal(parsePushSubscription({ endpoint, p256dh: `${KEY}!`, auth: AUTH }).ok, false);
  assert.equal(parsePushSubscription({ endpoint, auth: AUTH }).ok, false);
  assert.equal(parsePushSubscription(null).ok, false);
});

/* ── dispatch batches ─────────────────────────────────────────── */

test("accounts are split into ordered batches", () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 100), []);
  assert.deepEqual(chunk([1, 2], 0), [[1], [2]], "a size below one still makes progress");
});

test("sends run a few at a time and keep their order", async () => {
  let inFlight = 0;
  let peak = 0;
  const out = await mapWithConcurrency([5, 1, 4, 2, 3, 0], 2, async (n) => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, n));
    inFlight--;
    return n * 10;
  });
  assert.deepEqual(out, [50, 10, 40, 20, 30, 0]);
  assert.equal(peak, 2);
  assert.deepEqual(await mapWithConcurrency([], 4, async () => 1), []);
});
