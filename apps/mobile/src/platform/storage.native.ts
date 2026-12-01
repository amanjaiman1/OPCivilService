/*
 * Puts the device's storage in place on iOS and Android, before any shared
 * code reads it: the encrypted database (./encryptedStore.ts). Imported
 * first by the app's root layout and by its Supabase client (./supabase.ts),
 * which shared code reaches as `@/lib/supabase`, so it runs before the auth
 * controller looks for a saved session and before the store rehydrates an
 * account. The browser preview has its own version (./storage.ts).
 *
 * It also gives shared code the platform pieces a browser has and a phone
 * doesn't: secure random numbers (`crypto.getRandomValues`, `randomUUID`,
 * from expo-crypto) and the device's kind for the account's trail.
 */
import { Platform } from "react-native";
import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as ExpoCrypto from "expo-crypto";
import { setStorageBackend } from "@/lib/account/scope";
import { setDeviceKind } from "@/lib/sync/device";
import { openDeviceStorage, type DeviceStorageState } from "./encryptedStore";

const g = globalThis as { crypto?: Partial<Crypto> };
g.crypto ??= {};
g.crypto.getRandomValues ??= ((array: ArrayBufferView) => ExpoCrypto.getRandomValues(array as Uint8Array)) as Crypto["getRandomValues"];
g.crypto.randomUUID ??= (() => ExpoCrypto.randomUUID()) as Crypto["randomUUID"];
setDeviceKind({ platform: Platform.OS, mode: "app" });

/** Never leaves the phone, and only after it has been unlocked once since starting. */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

function install(): DeviceStorageState {
  const { backend, state } = openDeviceStorage({
    sqlite: { openDatabaseSync: (name) => SQLite.openDatabaseSync(name) },
    secure: {
      getItem: (key) => SecureStore.getItem(key, SECURE_OPTIONS),
      setItem: (key, value) => SecureStore.setItem(key, value, SECURE_OPTIONS),
    },
    randomBytes: (count) => ExpoCrypto.getRandomBytes(count),
  });
  setStorageBackend(backend);
  return state;
}

/** Where this run keeps its data, for the account screens and diagnostics. */
export const deviceStorage = install();
