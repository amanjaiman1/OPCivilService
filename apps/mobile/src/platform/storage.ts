/*
 * The browser preview's device storage: the browser's own localStorage,
 * which the shared scope (lib/account/scope.ts) uses when nothing else is
 * put in place, exactly as on the web. iOS and Android put the encrypted
 * database in place instead (./storage.native.ts).
 */
import type { DeviceStorageState } from "./encryptedStore";

/** Where this run keeps its data. */
export const deviceStorage: DeviceStorageState | { kind: "browser" } = { kind: "browser" };
