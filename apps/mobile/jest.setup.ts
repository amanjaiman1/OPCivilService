// Reanimated and Worklets run their web implementation under Jest
// (jest.config.js sets their resolver); this installs its test helpers.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("react-native-reanimated").setUpTests();

// Native modules that have no JavaScript fallback in Jest.
jest.mock("expo-blur", () => {
  // A jest.mock factory can't use imports from outside it, so it requires.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native");
  return { BlurView: View, BlurTargetView: View };
});
