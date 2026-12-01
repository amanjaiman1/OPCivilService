// Reanimated and Worklets run their web implementation under Jest
// (jest.config.js sets their resolver); this installs its test helpers.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("react-native-reanimated").setUpTests();

// The screens are drawn for a phone: React Native's test window is 750 points
// wide, which the theme reads as a tablet. The web references are 390 x 844.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Dimensions } = require("react-native");
const PHONE = { width: 390, height: 844, scale: 3, fontScale: 1 };
Dimensions.set({ window: PHONE, screen: PHONE });

// Native modules that have no JavaScript fallback in Jest.
jest.mock("expo-blur", () => {
  // A jest.mock factory can't use imports from outside it, so it requires.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native");
  return { BlurView: View, BlurTargetView: View };
});

// The device storage's native modules (src/platform/storage.ts): an SQLite
// that behaves like SQLCipher with keys, a secure store and Node's random
// bytes, so the app's own storage code runs in the tests.
jest.mock("expo-sqlite", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fakeSqlite } = require("./src/platform/testing/fakes");
  return fakeSqlite();
});
jest.mock("expo-secure-store", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fakeSecureStore } = require("./src/platform/testing/fakes");
  return { ...fakeSecureStore(), AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 6 };
});
jest.mock("expo-crypto", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { randomBytes, randomUUID } = require("./src/platform/testing/fakes");
  return {
    getRandomBytes: randomBytes,
    randomUUID,
    getRandomValues: (array: Uint8Array) => {
      array.set(randomBytes(array.length));
      return array;
    },
  };
});
