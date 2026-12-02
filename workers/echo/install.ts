/*
 * PROJECT ECHO — the app's model download worker. It holds the only permission to
 * reach the model host (its response's Content-Security-Policy, next.config.mjs),
 * and installs an approved model into Cache Storage when the page asks.
 */
import { runInstallWorker, type InstallScope } from "@/lib/echo/browser/install-worker";

runInstallWorker(self as unknown as InstallScope);
