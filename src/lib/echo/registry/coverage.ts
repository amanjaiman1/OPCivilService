import { FIELD_REGISTRY, REGISTRY_VERSION } from "./fields";
import { ELIGIBLE_STATUSES, FIELD_STATUSES, type FieldDefinition, type FieldStatus, type ModuleId } from "./types";

/* ════════════════════════════════════════════════════════════════
   THE FIELD COVERAGE MATRIX
   Where every field stands, counted from the registry itself so the
   figures can't drift from the code. Coverage is measured against
   eligible fields only (ones a person writes in the app: supported,
   partially supported or unsupported); derived figures, the app's
   bookkeeping, settings read for context, legacy fields and what Echo
   leaves out on purpose are listed but not counted against it.
   ════════════════════════════════════════════════════════════════ */

export interface ModuleCoverage {
  module: ModuleId;
  registered: number;
  eligible: number;
  byStatus: Record<FieldStatus, number>;
}

export interface CoverageMatrix {
  registryVersion: string;
  registered: number;
  eligible: number;
  byStatus: Record<FieldStatus, number>;
  /** Supported fields as a share of eligible ones. */
  fullCoverage: number;
  /** Supported and partially supported fields as a share of eligible ones. */
  anyCoverage: number;
  /** Fields Echo can write, by the phase that made them writable. */
  since: { "01": number; "03": number };
  modules: ModuleCoverage[];
}

const zero = (): Record<FieldStatus, number> => Object.fromEntries(FIELD_STATUSES.map((s) => [s, 0])) as Record<FieldStatus, number>;
const isEligible = (f: FieldDefinition) => ELIGIBLE_STATUSES.includes(f.echo.status);

export function coverageMatrix(fields: readonly FieldDefinition[] = FIELD_REGISTRY): CoverageMatrix {
  const byStatus = zero();
  const modules = new Map<ModuleId, ModuleCoverage>();
  const since = { "01": 0, "03": 0 };
  for (const f of fields) {
    byStatus[f.echo.status]++;
    const m = modules.get(f.module) ?? { module: f.module, registered: 0, eligible: 0, byStatus: zero() };
    m.registered++;
    if (isEligible(f)) m.eligible++;
    m.byStatus[f.echo.status]++;
    modules.set(f.module, m);
    if (f.echo.interpretation && f.echo.since) since[f.echo.since]++;
  }
  const eligible = fields.filter(isEligible).length;
  const round = (n: number) => Math.round(n * 1000) / 10;
  return {
    registryVersion: REGISTRY_VERSION,
    registered: fields.length,
    eligible,
    byStatus,
    fullCoverage: eligible ? round(byStatus.supported / eligible) : 0,
    anyCoverage: eligible ? round((byStatus.supported + byStatus.partially_supported) / eligible) : 0,
    since,
    modules: [...modules.values()],
  };
}

const esc = (s: string) => s.replace(/\|/g, "\\|");

/** The matrix as the Markdown document docs/echo/FIELD_COVERAGE_MATRIX.md (scripts/echo-coverage.ts writes it). */
export function coverageMarkdown(fields: readonly FieldDefinition[] = FIELD_REGISTRY): string {
  const c = coverageMatrix(fields);
  const statusCols = FIELD_STATUSES.map((s) => s.replace(/_/g, " "));
  const lines: string[] = [];
  lines.push("# Project Echo — Field Coverage Matrix");
  lines.push("");
  lines.push(`Generated from the registry by \`scripts/echo-coverage.ts\` (\`coverageMatrix()\` in`);
  lines.push(`\`src/lib/echo/registry/coverage.ts\`), registry version \`${c.registryVersion}\` (registry v4).`);
  lines.push("Do not edit by hand: run `npm run echo:coverage`.");
  lines.push("");
  lines.push("Every field ends Phase 03 in exactly one of eight statuses. The first three");
  lines.push("are fields a person writes in the app (**eligible**); coverage is measured");
  lines.push("against those only.");
  lines.push("");
  lines.push("| Status | Eligible | Meaning |");
  lines.push("|---|---|---|");
  lines.push("| supported | yes | Echo interprets it and writes it through the trusted store action that owns it; the write is read back from the store and the cloud. |");
  lines.push("| partially supported | yes | Supported for some values or operations; the rest is refused with the reason given. |");
  lines.push("| unsupported | yes | A person writes it in the app; Echo recognises it and refuses it with the reason given. |");
  lines.push("| excluded | no | Kept out of Echo on purpose: files can't be spoken; diary metadata Echo would have to read. |");
  lines.push("| derived | no | The app calculates it from other records; never written. |");
  lines.push("| system | no | The app's own bookkeeping (Echo's receipts, timestamps). |");
  lines.push("| context | no | Read to interpret what was said (time zone, week start); never a destination. |");
  lines.push("| legacy | no | Kept so older records load; nothing writes it. |");
  lines.push("");
  lines.push("## Totals");
  lines.push("");
  lines.push(`- Registered fields: **${c.registered}**; eligible: **${c.eligible}**.`);
  lines.push(`- Supported: **${c.byStatus.supported}**; partially supported: **${c.byStatus.partially_supported}**; unsupported: **${c.byStatus.unsupported}**.`);
  lines.push(`- Coverage of eligible fields: **${c.fullCoverage}%** fully, **${c.anyCoverage}%** fully or in part.`);
  lines.push(`- Writable by Echo since Phase 01: ${c.since["01"]}; made writable in Phase 03: ${c.since["03"]}.`);
  lines.push(`- Not eligible: excluded ${c.byStatus.excluded}, derived ${c.byStatus.derived}, system ${c.byStatus.system}, context ${c.byStatus.context}, legacy ${c.byStatus.legacy}.`);
  lines.push(`- Writable for a signed-in account: **${fields.filter((f) => f.echo.production).length}**, only through the server's save (echo_commit), while the Admin Center's runtime controls allow it.`);
  lines.push("");
  lines.push("## By module");
  lines.push("");
  lines.push(`| Module | Registered | Eligible | ${statusCols.join(" | ")} |`);
  lines.push(`|---|---|---|${FIELD_STATUSES.map(() => "---").join("|")}|`);
  for (const m of c.modules) lines.push(`| ${m.module} | ${m.registered} | ${m.eligible} | ${FIELD_STATUSES.map((s) => m.byStatus[s]).join(" | ")} |`);
  lines.push(`| **Total** | **${c.registered}** | **${c.eligible}** | ${FIELD_STATUSES.map((s) => `**${c.byStatus[s]}**`).join(" | ")} |`);
  lines.push("");
  lines.push("## Every registered field");
  lines.push("");
  lines.push("| Field | Module | Status | Actions | Operations | Privacy | Trusted writer | Notes |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const f of fields) {
    const note = f.echo.status === "partially_supported" ? f.echo.partial ?? "" : f.echo.interpretation ? (f.echo.since === "03" ? "Phase 03" : "Phase 01") : f.echo.unsupportedReason ?? "";
    lines.push(`| \`${f.id}\` | ${f.module} | ${f.echo.status.replace(/_/g, " ")} | ${f.echo.actions.map((a) => `\`${a}\``).join(", ") || "—"} | ${f.echo.operations.join(", ") || "—"} | ${f.privacy} | ${f.writer ? esc(f.writer.action) : "—"} | ${esc(note)} |`);
  }
  lines.push("");
  return lines.join("\n");
}
