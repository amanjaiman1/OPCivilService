/**
 * When the person behind an access token last proved who they are, in
 * seconds since the epoch, or null when the token can't say.
 *
 * Supabase writes that moment into the token's `amr` claim (one entry per
 * method: password, otp, recovery…) and keeps it when the session is
 * refreshed. A token's `iat`, by contrast, changes every time the browser
 * refreshes the session in the background, so a recent `iat` says nothing
 * about a recent sign-in. `iat` is only used for a token without `amr`.
 *
 * The token must already have been verified (by Supabase Auth) before this
 * is asked: it only reads the claims.
 */
export function authenticatedAt(token: string): number | null {
  let claims: { amr?: unknown; iat?: unknown };
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof claims;
  } catch {
    return null;
  }
  if (Array.isArray(claims.amr)) {
    const times = claims.amr
      .map((entry) => (entry && typeof entry === "object" ? (entry as { timestamp?: unknown }).timestamp : undefined))
      .filter((t): t is number => typeof t === "number" && Number.isFinite(t));
    return times.length ? Math.max(...times) : null;
  }
  return typeof claims.iat === "number" && Number.isFinite(claims.iat) ? claims.iat : null;
}

/** True when the token's sign-in happened within `maxAgeSeconds` of `nowSeconds`. */
export function isRecentSignIn(token: string, maxAgeSeconds: number, nowSeconds = Date.now() / 1000): boolean {
  const at = authenticatedAt(token);
  return at !== null && nowSeconds - at <= maxAgeSeconds && at <= nowSeconds + 60;
}
