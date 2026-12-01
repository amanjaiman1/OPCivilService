// The native app's lint: Expo's flat config. The web keeps its own
// (eslint.config.mjs at the repository root), which only lints `src`.
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "android/*", "ios/*", "node_modules/*"],
  },
  {
    // Run by Jest in Node, not in the app.
    files: ["jest.resolver.js"],
    languageOptions: { globals: { __dirname: "readonly", require: "readonly", module: "writable" } },
  },
]);
