import { openDeviceStorage, SECURE_ITEM } from "../encryptedStore";
import { fakeSecureStore, fakeSqlite, randomBytes } from "../testing/fakes";

function device() {
  return { sqlite: fakeSqlite(), secure: fakeSecureStore(), randomBytes };
}

describe("the device's encrypted storage", () => {
  it("creates a database with a random 256-bit key on first start, and keeps the key in secure storage", () => {
    const d = device();
    const { state } = openDeviceStorage(d);
    expect(state).toMatchObject({ kind: "encrypted", fresh: true, setAside: false });
    const locator = JSON.parse(d.secure.items.get(SECURE_ITEM) as string);
    expect(locator.key).toMatch(/^[0-9a-f]{64}$/);
    expect(locator.file).toMatch(/^doordie-[0-9a-f]{8}\.db$/);
    expect(d.sqlite.files.get(locator.file)?.key).toBe(locator.key);
  });

  it("writes to the database before memory, and the next start reads it back", () => {
    const d = device();
    const first = openDeviceStorage(d).backend;
    first.setItem("upsc-chronicle-store:acct-1", '{"state":{}}');
    first.setItem("upsc-chronicle-device", "3f9a2c1d");
    first.removeItem("upsc-chronicle-device");
    const again = openDeviceStorage(d);
    expect(again.state).toMatchObject({ kind: "encrypted", fresh: false, setAside: false });
    expect(again.backend.getItem("upsc-chronicle-store:acct-1")).toBe('{"state":{}}');
    expect(again.backend.getItem("upsc-chronicle-device")).toBeNull();
    expect(again.backend.length).toBe(1);
    expect(again.backend.key(0)).toBe("upsc-chronicle-store:acct-1");
  });

  it("starts a new database beside one whose key is lost, and never writes over the old file", () => {
    const d = device();
    openDeviceStorage(d).backend.setItem("upsc-chronicle-store:acct-1", "kept");
    const oldFile = JSON.parse(d.secure.items.get(SECURE_ITEM) as string).file;
    // A phone restored from a backup: the file came back, its key didn't.
    d.secure.items.set(SECURE_ITEM, "not a locator");
    const { backend, state } = openDeviceStorage(d);
    expect(state).toMatchObject({ kind: "encrypted", fresh: true, setAside: true });
    expect(backend.getItem("upsc-chronicle-store:acct-1")).toBeNull();
    expect(d.sqlite.files.get(oldFile)?.rows.get("upsc-chronicle-store:acct-1")).toBe("kept");
    expect(JSON.parse(d.secure.items.get(SECURE_ITEM) as string).file).not.toBe(oldFile);
  });

  it("sets a database its key can't read aside, and opens a new one", () => {
    const d = device();
    openDeviceStorage(d).backend.setItem("k", "v");
    const oldFile = JSON.parse(d.secure.items.get(SECURE_ITEM) as string).file;
    d.sqlite.corrupt(oldFile);
    const { backend, state } = openDeviceStorage(d);
    expect(state).toMatchObject({ kind: "encrypted", setAside: true });
    expect(backend.getItem("k")).toBeNull();
    expect(d.sqlite.files.get(oldFile)?.rows.get("k")).toBe("v");
  });

  it("works in memory, touching nothing on disk, while secure storage can't be read", () => {
    const d = device();
    openDeviceStorage(d).backend.setItem("k", "v");
    const files = d.sqlite.files.size;
    d.secure.failing = true;
    const { backend, state } = openDeviceStorage(d);
    expect(state.kind).toBe("memory");
    expect(backend.getItem("k")).toBeNull();
    backend.setItem("k", "in memory");
    expect(d.sqlite.files.size).toBe(files);
    d.secure.failing = false;
    expect(openDeviceStorage(d).backend.getItem("k")).toBe("v");
  });
});
