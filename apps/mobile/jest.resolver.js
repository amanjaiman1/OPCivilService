// Jest's module resolver for the native app.
//
// 1. Packages imported by shared files (<repo>/src) resolve from this app's
//    node_modules, as they do in Metro (metro.config.js), never the web's:
//    the web is on React 18 and the app on React 19.3.
// 2. Everything then goes through Reanimated's resolver, which picks the web
//    implementation of Reanimated and Worklets under Jest.
const path = require("path");
const reanimatedResolver = require("react-native-reanimated/jest/resolver");

const sharedRoot = path.resolve(__dirname, "..", "..", "src") + path.sep;
// 3. Shared code's `@/lib/supabase` is the app's own client, as in Metro.
const webSupabase = path.join(sharedRoot, "lib", "supabase.ts");
const nativeSupabase = path.join(__dirname, "src", "platform", "supabase.ts");

/** @type {import('jest-resolve').SyncResolver} */
module.exports = (request, options) => {
  const bare = !request.startsWith(".") && !path.isAbsolute(request);
  const fromShared = options.basedir.startsWith(sharedRoot);
  const resolved = reanimatedResolver(request, bare && fromShared ? { ...options, basedir: __dirname } : options);
  return resolved === webSupabase ? nativeSupabase : resolved;
};
