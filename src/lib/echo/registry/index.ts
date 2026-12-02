import { FIELD_AUDIT, type AuditEntry } from "./audit";
import { FIELD_REGISTRY, REGISTRY_VERSION } from "./fields";
import type { FieldDefinition, ModuleId } from "./types";

export { FIELD_REGISTRY, REGISTRY_VERSION, JOURNAL_RATING_KEYS, type JournalRatingKey, WRITERS } from "./fields";
export { FIELD_AUDIT, type AuditEntry } from "./audit";
export type * from "./types";

const BY_ID = new Map(FIELD_REGISTRY.map((f) => [f.id, f] as const));

export function fieldById(id: string): FieldDefinition | null {
  return BY_ID.get(id) ?? null;
}

export function requireField(id: string): FieldDefinition {
  const field = BY_ID.get(id);
  if (!field) throw new Error(`Field ${id} is not registered.`);
  return field;
}

export function fieldsForModule(module: ModuleId): FieldDefinition[] {
  return FIELD_REGISTRY.filter((f) => f.module === module);
}

/** One audited property of a record type. */
export interface AuditedProperty {
  type: string;
  property: string;
  entry: AuditEntry;
  /** The registered field it belongs to, if it's a destination. */
  fieldId: string | null;
}

export function auditedProperties(): AuditedProperty[] {
  const out: AuditedProperty[] = [];
  for (const [type, table] of Object.entries(FIELD_AUDIT)) {
    for (const [property, entry] of Object.entries(table as Record<string, AuditEntry>)) {
      out.push({ type, property, entry, fieldId: typeof entry === "string" ? entry : null });
    }
  }
  return out;
}

export interface CoverageSummary {
  registryVersion: string;
  auditedTypes: number;
  auditedProperties: number;
  /** Properties that are destinations, by registered field. */
  propertiesMappedToFields: number;
  propertiesNotDestinations: Record<string, number>;
  registeredFields: number;
  byWritability: Record<string, number>;
  interpretationSupported: number;
  adapters: number;
  productionExecution: number;
  unsupported: number;
  byModule: Record<string, { registered: number; supported: number }>;
}

export function coverageSummary(): CoverageSummary {
  const props = auditedProperties();
  const notDest: Record<string, number> = {};
  for (const p of props) {
    if (typeof p.entry !== "string") notDest[p.entry.class] = (notDest[p.entry.class] ?? 0) + 1;
  }
  const byWritability: Record<string, number> = {};
  const byModule: Record<string, { registered: number; supported: number }> = {};
  for (const f of FIELD_REGISTRY) {
    byWritability[f.writability] = (byWritability[f.writability] ?? 0) + 1;
    const m = (byModule[f.module] ??= { registered: 0, supported: 0 });
    m.registered++;
    if (f.echo.interpretation) m.supported++;
  }
  return {
    registryVersion: REGISTRY_VERSION,
    auditedTypes: Object.keys(FIELD_AUDIT).length,
    auditedProperties: props.length,
    propertiesMappedToFields: props.filter((p) => p.fieldId).length,
    propertiesNotDestinations: notDest,
    registeredFields: FIELD_REGISTRY.length,
    byWritability,
    interpretationSupported: FIELD_REGISTRY.filter((f) => f.echo.interpretation).length,
    adapters: FIELD_REGISTRY.filter((f) => f.echo.adapter).length,
    productionExecution: FIELD_REGISTRY.filter((f) => f.echo.production).length,
    unsupported: FIELD_REGISTRY.filter((f) => !f.echo.interpretation).length,
    byModule,
  };
}
