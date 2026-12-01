/*
 * The device's storage in the native app: one SQLCipher database, encrypted
 * with a random 256-bit key kept in the Keychain (iOS) or Keystore (Android),
 * holding the same keys a browser keeps in localStorage (lib/account/scope.ts):
 * each account's copy under its own id, its last-synced copy, the saved
 * session and the device's label. Account isolation is the shared scope's,
 * exactly as on the web.
 *
 * Reads come from a copy in memory, loaded when the database opens, so the
 * store rehydrates synchronously as it does on the web. Every write goes to
 * the database first and to memory only once it is committed, so an edit
 * survives the app being killed, and a write that fails is reported as one
 * (`writeKey` returns false and the app says the change couldn't be saved).
 *
 * The key and the database's file name are kept together in one secure item.
 * If the item is missing while a database exists (a phone restored from a
 * backup, which doesn't carry the key), or the database can't be read with
 * its key, a new database is started under a new name and the old file is
 * left as it was, never written over. The accounts then load from the cloud,
 * as on a new phone. If secure storage can't be read at all (the phone not
 * yet unlocked since it started), nothing on disk is touched and the device
 * storage works in memory until the next start.
 */

/** The parts of expo-sqlite this uses, so tests can stand in for it. */
export interface SqliteDatabase {
  execSync(source: string): void;
  getAllSync<T>(source: string, params: (string | number)[]): T[];
  runSync(source: string, params: (string | number)[]): unknown;
  closeSync(): void;
}
export interface SqliteModule {
  openDatabaseSync(name: string): SqliteDatabase;
}
/** The parts of expo-secure-store this uses. */
export interface SecureModule {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** What `lib/account/scope.ts` needs of a storage backend: localStorage's synchronous shape. */
export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export type DeviceStorageState =
  /** The encrypted database is open. `fresh` when it was created just now. */
  | { kind: "encrypted"; file: string; fresh: boolean; setAside: boolean }
  /** Secure storage couldn't be read: nothing is kept past this run. */
  | { kind: "memory"; reason: string };

/** The secure item holding the database's file name and key. */
export const SECURE_ITEM = "doordie.local-database";

interface Locator {
  v: 1;
  file: string;
  /** 64 hex digits: a raw 256-bit SQLCipher key, used as is (no key derivation on every open). */
  key: string;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

function readLocator(raw: string | null): Locator | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Locator;
    return v && v.v === 1 && /^doordie-[0-9a-f]{8}\.db$/.test(v.file) && /^[0-9a-f]{64}$/.test(v.key) ? v : null;
  } catch {
    return null;
  }
}

/** Opens the file with the key, and proves the key reads it. Throws when it doesn't. */
function openWith(sqlite: SqliteModule, locator: Locator): SqliteDatabase {
  const db = sqlite.openDatabaseSync(locator.file);
  try {
    db.execSync(`PRAGMA key = "x'${locator.key}'";`);
    // The first read decrypts the header: a wrong key fails here, not later.
    db.getAllSync("SELECT count(*) AS n FROM sqlite_master", []);
    db.execSync("PRAGMA journal_mode = WAL;");
    db.execSync("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) WITHOUT ROWID;");
    return db;
  } catch (error) {
    try {
      db.closeSync();
    } catch {
      /* already unusable */
    }
    throw error;
  }
}

export function openDeviceStorage({
  sqlite,
  secure,
  randomBytes,
}: {
  sqlite: SqliteModule;
  secure: SecureModule;
  randomBytes: (count: number) => Uint8Array;
}): { backend: StorageBackend; state: DeviceStorageState } {
  let raw: string | null;
  try {
    raw = secure.getItem(SECURE_ITEM);
  } catch (error) {
    return { backend: memoryBackend(), state: { kind: "memory", reason: error instanceof Error ? error.message : String(error) } };
  }

  const newLocator = (): Locator => ({ v: 1, file: `doordie-${hex(randomBytes(4))}.db`, key: hex(randomBytes(32)) });
  let locator = readLocator(raw);
  let fresh = !locator;
  // A missing or damaged item while one was written before: whatever database it pointed at is left alone.
  let setAside = raw !== null && !locator;
  let db: SqliteDatabase | null = null;

  if (locator) {
    try {
      db = openWith(sqlite, locator);
    } catch {
      // Its key doesn't read it (a damaged file, or one from a backup): start another beside it.
      setAside = true;
      locator = null;
    }
  }
  if (!db) {
    locator = newLocator();
    fresh = true;
    // The item goes first: a crash between the two leaves an empty file, never a database without its key.
    secure.setItem(SECURE_ITEM, JSON.stringify(locator));
    db = openWith(sqlite, locator);
  }

  const database = db;
  const memory = new Map<string, string>();
  for (const row of database.getAllSync<{ key: string; value: string }>("SELECT key, value FROM kv", [])) memory.set(row.key, row.value);
  let keys: string[] | null = null;

  const backend: StorageBackend = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      database.runSync("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, value]);
      if (!memory.has(key)) keys = null;
      memory.set(key, value);
    },
    removeItem: (key) => {
      if (!memory.has(key)) return;
      database.runSync("DELETE FROM kv WHERE key = ?", [key]);
      memory.delete(key);
      keys = null;
    },
    key: (index) => (keys ??= [...memory.keys()])[index] ?? null,
    get length() {
      return memory.size;
    },
  };
  return { backend, state: { kind: "encrypted", file: (locator as Locator).file, fresh, setAside } };
}

/** Storage that lasts as long as the app runs: tests, and a phone whose secure storage can't be read yet. */
export function memoryBackend(): StorageBackend {
  const memory = new Map<string, string>();
  return {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => void memory.set(key, value),
    removeItem: (key) => void memory.delete(key),
    key: (index) => [...memory.keys()][index] ?? null,
    get length() {
      return memory.size;
    },
  };
}
