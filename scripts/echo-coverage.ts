import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { coverageMarkdown, coverageMatrix } from "../src/lib/echo/registry/coverage";

/* Writes docs/echo/FIELD_COVERAGE_MATRIX.md from the registry (registry v3). `--check` fails when the file is out of date. */

const target = resolve(process.cwd(), "docs/echo/FIELD_COVERAGE_MATRIX.md");
const markdown = coverageMarkdown();
if (process.argv.includes("--check")) {
  const current = readFileSync(target, "utf8");
  if (current !== markdown) {
    console.error("docs/echo/FIELD_COVERAGE_MATRIX.md is out of date: run npm run echo:coverage");
    process.exit(1);
  }
  console.log("FIELD_COVERAGE_MATRIX.md is up to date.");
} else {
  writeFileSync(target, markdown);
  const c = coverageMatrix();
  console.log(`Wrote ${target}: ${c.registered} fields, ${c.eligible} eligible, ${c.byStatus.supported} supported, ${c.byStatus.partially_supported} partially, ${c.byStatus.unsupported} unsupported (${c.fullCoverage}% / ${c.anyCoverage}%).`);
}
