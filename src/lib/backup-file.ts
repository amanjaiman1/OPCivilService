/* ════════════════════════════════════════════════════════════════
   RESTORE FROM FILE: WHAT A FILE MAY BE
   Settings → Data → "Restore from file" accepts four shapes:

     export         this app's "Download my data" file {app, schemaVersion, account, data}
     recovery       a Data Guardian account file (the export shape plus a
                    `dataGuardian` block, written by `dg recover` on the owner's Mac)
     device copy    a Recovery panel download {exportedAt, account, data}
     raw            the browser-storage shape {state} or a bare snapshot,
                    for data from before accounts existed

   Rules, all enforced here before anything is applied:
   - at most MAX_RESTORE_BYTES;
   - valid JSON whose snapshot is an object with at least one known list
     or setting, and whose known keys have the right types;
   - a file naming a cloud account (a UUID) restores ONLY into that account:
     a mismatch is refused, not warned about;
   - a Data Guardian file must name its account (no anonymous recovery files);
   - a schema newer than this app is refused (older ones are migrated by
     normalizeSnapshot when applied).
   Pure: no browser or store, so tests/backup-file.test.ts runs it directly.
   ════════════════════════════════════════════════════════════════ */

export const MAX_RESTORE_BYTES = 12 * 1024 * 1024;
export const BACKUP_APP_ID = "the-upsc-chronicle";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The snapshot's lists of records (ChronicleData in lib/types.ts): each must be an array of objects when present. */
const LIST_KEYS = [
  "subjects", "journal", "mocks", "revisions", "currentAffairs", "mistakes", "habits", "sleep", "exercise",
  "lifeLog", "goals", "books", "milestones", "reflections", "reviews", "topicLinks", "selection", "files", "plans",
] as const;
/** Lists of plain values: `accomplished` holds ISO dates. */
const STRING_LIST_KEYS = ["accomplished"] as const;
const OBJECT_KEYS = ["profile", "coach", "notify", "notifyState"] as const;

export type RestoreKind = "export" | "recovery" | "device_copy" | "raw";

export type RestoreCheck =
  | {
      ok: true;
      kind: RestoreKind;
      data: Record<string, unknown>;
      /** The file's own account, when it names one. */
      fileAccount: string | null;
      schemaVersion: number | null;
      /** For Data Guardian files: where it came from. */
      origin: { backupId: string; snapshotVersion: number | null } | null;
      notes: string[];
    }
  | { ok: false; code: RestoreRefusal; message: string };

export type RestoreRefusal = "too_large" | "malformed" | "unrecognised" | "wrong_account" | "newer_schema" | "invalid_shape" | "no_account";

const refuse = (code: RestoreRefusal, message: string) => ({ ok: false as const, code, message });
const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function checkRestoreFile(
  text: string,
  { accountId, appSchema, knownKeys, bytes = text.length }: { accountId: string; appSchema: number; knownKeys: readonly string[]; bytes?: number },
): RestoreCheck {
  if (bytes > MAX_RESTORE_BYTES) return refuse("too_large", "That file is larger than any backup this app makes (12 MB).");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return refuse("malformed", "That file isn't valid JSON. Make sure it's a backup file and not damaged.");
  }
  if (!isObject(parsed)) return refuse("unrecognised", "That doesn't look like a DoOrDie backup file.");

  const dg = isObject(parsed.dataGuardian) ? parsed.dataGuardian : null;
  const kind: RestoreKind = dg ? "recovery" : parsed.app === BACKUP_APP_ID ? "export" : isObject(parsed.data) && "account" in parsed ? "device_copy" : "raw";
  const data = (isObject(parsed.data) ? parsed.data : isObject(parsed.state) ? parsed.state : parsed) as Record<string, unknown>;
  if (!isObject(data) || !knownKeys.some((k) => Object.prototype.hasOwnProperty.call(data, k))) {
    return refuse("unrecognised", "That doesn't look like a DoOrDie backup file.");
  }
  if ((kind === "export" || kind === "recovery") && parsed.app !== BACKUP_APP_ID) {
    return refuse("unrecognised", "That file was made by a different app.");
  }

  const account = isObject(parsed.account) && typeof parsed.account.id === "string" ? parsed.account.id : null;
  if (kind === "recovery" && (!account || !UUID.test(account))) {
    return refuse("no_account", "This recovery file doesn't name its account, so it can't be restored.");
  }
  if (account && UUID.test(account) && account.toLowerCase() !== accountId.toLowerCase()) {
    return refuse(
      "wrong_account",
      kind === "recovery"
        ? "This recovery file belongs to a different account. It can only be restored by signing in to that account."
        : "This file was exported from a different account. Sign in to that account to restore it.",
    );
  }

  const schema = parsed.schemaVersion;
  if (schema !== undefined && (!Number.isSafeInteger(schema) || (schema as number) < 0)) {
    return refuse("invalid_shape", "The file's schema version isn't readable.");
  }
  if (typeof schema === "number" && schema > appSchema) {
    return refuse("newer_schema", "This file comes from a newer version of DoOrDie. Reload the app to update it, then try again.");
  }

  for (const k of LIST_KEYS) {
    if (k in data && data[k] !== undefined && data[k] !== null && !Array.isArray(data[k])) {
      return refuse("invalid_shape", `The file's "${k}" isn't a list. It may be damaged; nothing was changed.`);
    }
    if (Array.isArray(data[k]) && (data[k] as unknown[]).some((item) => item === null || typeof item !== "object")) {
      return refuse("invalid_shape", `The file's "${k}" holds something other than records. It may be damaged; nothing was changed.`);
    }
  }
  for (const k of STRING_LIST_KEYS) {
    if (k in data && data[k] !== undefined && data[k] !== null && (!Array.isArray(data[k]) || (data[k] as unknown[]).some((item) => typeof item !== "string"))) {
      return refuse("invalid_shape", `The file's "${k}" isn't a list of dates. It may be damaged; nothing was changed.`);
    }
  }
  for (const k of OBJECT_KEYS) {
    if (k in data && data[k] !== undefined && data[k] !== null && !isObject(data[k])) {
      return refuse("invalid_shape", `The file's "${k}" isn't the expected kind of value. It may be damaged; nothing was changed.`);
    }
  }

  const notes: string[] = [];
  if (account && !UUID.test(account)) notes.push("This file was made on this device before you had an account.");
  if (kind === "raw") notes.push("This file has no account or version stamp, so it can't be checked against your account.");
  const origin = dg
    ? { backupId: typeof dg.backupId === "string" ? dg.backupId.slice(0, 40) : "unknown", snapshotVersion: Number.isSafeInteger(dg.snapshotVersion) ? (dg.snapshotVersion as number) : null }
    : null;
  return { ok: true, kind, data, fileAccount: account, schemaVersion: typeof schema === "number" ? schema : null, origin, notes };
}
