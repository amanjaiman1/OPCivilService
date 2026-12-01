// Metro for the native app, with the web's shared product logic in reach.
//
// The app imports shared modules from <repo>/src/lib through the `@/` alias
// (tsconfig.json). Those files sit outside this project, so Metro watches
// them, and any package they import (zustand, date-fns, react…) is resolved
// from this app's node_modules, never the web's. The web is on React 18 and
// the app on React 19.3; two copies of React in one bundle would break hooks.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, "../..");
const sharedRoot = path.join(repoRoot, "src");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [path.join(sharedRoot, "lib")];

const isBarePackage = (name) => !name.startsWith(".") && !name.startsWith("/") && !name.startsWith("@/") && !name.startsWith("~/");
const appEntry = path.join(projectRoot, "package.json");
const resolveDefault = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromShared = context.originModulePath.startsWith(sharedRoot + path.sep);
  const next = fromShared && isBarePackage(moduleName) ? { ...context, originModulePath: appEntry } : context;
  return resolveDefault ? resolveDefault(next, moduleName, platform) : next.resolveRequest(next, moduleName, platform);
};

module.exports = config;
