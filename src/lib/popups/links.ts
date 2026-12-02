/* Links a campaign may open: https only, the shape the database accepts.
   Shared by the text parser and the action registry. */

/**
 * The shape the database accepts for a link (platform_popup_action_problem):
 * https, a host name with a dot, then a path. No user name, no port, no
 * quotes, spaces or angle brackets anywhere.
 */
const SAFE_LINK = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s"'<>\\]*)?$/;

/** An address a link may open in a new tab. */
export function isSafeExternalUrl(v: unknown): boolean {
  if (typeof v !== "string" || v.length > 300 || !SAFE_LINK.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && !/^[\d.]+$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** "example.com/page" typed without https:// becomes "https://example.com/page"; a bare host gets its slash. */
export function normaliseLink(raw: string): string {
  let v = raw.trim();
  if (!v) return v;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v.replace(/^\/\//, "")}`;
  if (/^https:\/\/[^/?#]+$/i.test(v)) v += "/";
  return v.replace(/^(https:\/\/[^/?#]+)([?#])/i, "$1/$2");
}
