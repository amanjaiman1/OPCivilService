#!/usr/bin/env node
/*
   What a build would ship for each setting of Focus's and Echo's switches,
   read from next.config.mjs itself (nothing is built: ECHO_RUNTIME=skip).

     node scripts/rollout-matrix.mjs            the standard cases
     NEXT_PUBLIC_ECHO_MODE=demo VERCEL_ENV=production node scripts/rollout-matrix.mjs --current
                                                just the values in this shell

   Each row: the Focus rollout, the Echo rollout, Echo's voice, the
   microphone permission every page is served with, and any warning the
   build prints (an unknown value is off, with a warning).
*/
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const KEYS = ["VERCEL_ENV", "NEXT_PUBLIC_FOCUS_MODE", "NEXT_PUBLIC_ECHO_MODE", "NEXT_PUBLIC_ECHO_VOICE"];

const CASES = [
  ["production, nothing set", { VERCEL_ENV: "production" }],
  ["preview, nothing set", { VERCEL_ENV: "preview" }],
  ["local build, nothing set", {}],
  ["production, ECHO_MODE=demo", { VERCEL_ENV: "production", NEXT_PUBLIC_ECHO_MODE: "demo" }],
  ["production, ECHO_MODE=demo, VOICE=off", { VERCEL_ENV: "production", NEXT_PUBLIC_ECHO_MODE: "demo", NEXT_PUBLIC_ECHO_VOICE: "off" }],
  ["preview, ECHO_MODE=off", { VERCEL_ENV: "preview", NEXT_PUBLIC_ECHO_MODE: "off" }],
  ["preview, ECHO_MODE=on", { VERCEL_ENV: "preview", NEXT_PUBLIC_ECHO_MODE: "on" }],
  ["production, ECHO_MODE=on, VOICE=off (typed only)", { VERCEL_ENV: "production", NEXT_PUBLIC_ECHO_MODE: "on", NEXT_PUBLIC_ECHO_VOICE: "off" }],
  ["production, ECHO_MODE=ON (typo)", { VERCEL_ENV: "production", NEXT_PUBLIC_ECHO_MODE: "ON" }],
  ["preview, VOICE=hi", { VERCEL_ENV: "preview", NEXT_PUBLIC_ECHO_VOICE: "hi" }],
  ["preview, VOICE=hinglish", { VERCEL_ENV: "preview", NEXT_PUBLIC_ECHO_VOICE: "hinglish" }],
  ["preview, VOICE=EN (typo)", { VERCEL_ENV: "preview", NEXT_PUBLIC_ECHO_VOICE: "EN" }],
  ["preview, ECHO_MODE=off, VOICE=en", { VERCEL_ENV: "preview", NEXT_PUBLIC_ECHO_MODE: "off", NEXT_PUBLIC_ECHO_VOICE: "en" }],
  ["production, FOCUS_MODE=on", { VERCEL_ENV: "production", NEXT_PUBLIC_FOCUS_MODE: "on" }],
  ["production, FOCUS_MODE=OFF (typo)", { VERCEL_ENV: "production", NEXT_PUBLIC_FOCUS_MODE: "OFF" }],
];

const PROBE = `
const c = (await import(${JSON.stringify(join(root, "next.config.mjs"))})).default;
const cfg = typeof c === "function" ? await c("phase-production-build", {}) : c;
const policies = (await cfg.headers()).flatMap((h) => h.headers.filter((x) => x.key === "Permissions-Policy").map((x) => x.value));
const mic = [...new Set(policies.map((v) => (v.match(/microphone=\\([^)]*\\)/) || ["?"])[0]))].join(" / ");
console.log("RESULT " + JSON.stringify({ focus: cfg.env.NEXT_PUBLIC_FOCUS_MODE, echo: cfg.env.NEXT_PUBLIC_ECHO_MODE, voice: cfg.env.NEXT_PUBLIC_ECHO_VOICE, mic }));
`;

function resolve(extra) {
  const env = { ...process.env, ECHO_RUNTIME: "skip" };
  for (const k of KEYS) delete env[k];
  Object.assign(env, extra);
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", PROBE], { cwd: root, env, encoding: "utf8" });
  const line = (run.stdout || "").split("\n").find((l) => l.startsWith("RESULT "));
  if (!line) throw new Error(`next.config.mjs didn't resolve:\n${run.stderr}`);
  const warning = ((run.stdout || "") + (run.stderr || "")).match(/\[(echo|focus)\][^\n]*/g) ?? [];
  return { ...JSON.parse(line.slice(7)), warning: warning.join(" ") };
}

const current = process.argv.includes("--current");
const cases = current ? [["this shell", Object.fromEntries(KEYS.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]))]] : CASES;
const rows = ["| Build | Focus | Echo | Voice | Microphone | Warning |", "|---|---|---|---|---|---|"];
for (const [label, extra] of cases) {
  const r = resolve(extra);
  rows.push(`| ${label} | ${r.focus} | ${r.echo} | ${r.voice} | \`${r.mic}\` | ${r.warning.replace(/\|/g, "\\|")} |`);
}
console.log(rows.join("\n"));
