/*
 * Stand-ins for the native modules the device storage uses, for Jest: an
 * SQLite that keeps each "file" in memory and refuses to read it with any
 * key but the one it was created with (as SQLCipher does), a secure store,
 * and random bytes from Node. Only the statements encryptedStore.ts runs
 * are understood.
 */
import type { SecureModule, SqliteDatabase, SqliteModule } from "../encryptedStore";

interface FakeFile {
  key: string | null;
  rows: Map<string, string>;
}

export function fakeSqlite(): SqliteModule & { files: Map<string, FakeFile>; corrupt(name: string): void } {
  const files = new Map<string, FakeFile>();
  return {
    files,
    corrupt(name) {
      const file = files.get(name);
      if (file) file.key = "damaged";
    },
    openDatabaseSync(name) {
      let file = files.get(name);
      if (!file) {
        file = { key: null, rows: new Map() };
        files.set(name, file);
      }
      const f = file;
      let key: string | null = null;
      const readable = () => {
        if (f.key === null) f.key = key; // a new file takes the first key it's given
        if (f.key !== key) throw new Error("file is not a database");
      };
      const db: SqliteDatabase = {
        execSync(source) {
          const m = /^PRAGMA key = "x'([0-9a-f]+)'";$/.exec(source.trim());
          if (m) {
            key = m[1];
            return;
          }
          readable();
        },
        getAllSync<T>(source: string): T[] {
          readable();
          if (/sqlite_master/.test(source)) return [{ n: 1 } as T];
          if (/SELECT key, value FROM kv/.test(source)) return [...f.rows].map(([k, value]) => ({ key: k, value }) as T);
          throw new Error(`fake sqlite: unexpected query ${source}`);
        },
        runSync(source, params) {
          readable();
          if (/^INSERT INTO kv/.test(source)) f.rows.set(String(params[0]), String(params[1]));
          else if (/^DELETE FROM kv/.test(source)) f.rows.delete(String(params[0]));
          else throw new Error(`fake sqlite: unexpected statement ${source}`);
        },
        closeSync() {},
      };
      return db;
    },
  };
}

export function fakeSecureStore(): SecureModule & { items: Map<string, string>; failing: boolean } {
  const items = new Map<string, string>();
  const store = {
    items,
    failing: false,
    getItem(key: string) {
      if (store.failing) throw new Error("User interaction is not allowed.");
      return items.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (store.failing) throw new Error("User interaction is not allowed.");
      items.set(key, value);
    },
  };
  return store;
}

// Node's Web Crypto, which Jest's environment has.
const webCrypto = (globalThis as unknown as { crypto: { getRandomValues(a: Uint8Array): Uint8Array; randomUUID(): string } }).crypto;
export const randomBytes = (count: number) => webCrypto.getRandomValues(new Uint8Array(count));
export const randomUUID = () => webCrypto.randomUUID();
