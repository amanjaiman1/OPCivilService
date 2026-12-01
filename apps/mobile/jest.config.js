// Component and screen tests for the native app (React Native Testing Library).
// Shared product logic is tested by the web's own suite (`npm test` at the
// repository root); these tests cover how the native app renders and uses it.
module.exports = {
  preset: "jest-expo",
  // Shared files' packages come from this app, and Reanimated and Worklets
  // resolve to their web implementation in tests (jest.resolver.js).
  resolver: "<rootDir>/jest.resolver.js",
  roots: ["<rootDir>/src", "<rootDir>/app"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/../../src/$1",
    "^~/(.*)$": "<rootDir>/src/$1",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|lucide-react-native|@shopify/react-native-skia)",
  ],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
};
