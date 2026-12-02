/**
 * Starts `next dev` for a checkout and resolves once a page answers, so a
 * browser script can run against it in the same process (the evidence and
 * measurement scripts for Project INTENT use this; nothing ships from here).
 */
import { spawn } from "node:child_process";

export async function serve(root, port) {
  const child = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const base = `http://localhost:${port}`;
  const started = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error(`next dev exited:\n${log.slice(-2000)}`);
    try {
      const res = await fetch(`${base}/demo`);
      if (res.ok) break;
    } catch {
      /* not up yet */
    }
    if (Date.now() - started > 300_000) throw new Error(`next dev did not answer:\n${log.slice(-2000)}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { base, stop: () => child.kill("SIGTERM"), log: () => log };
}

/** Opens the interactive demo in a page: the sample account, held in this tab only. */
export async function enterDemo(page, base) {
  await page.goto(`${base}/demo`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => sessionStorage.setItem("doordie-demo", "1"));
  await page.goto(`${base}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  // The demo's own guide sits over the corner of every page; put it away.
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.isVisible().catch(() => false)) await hide.click();
}
