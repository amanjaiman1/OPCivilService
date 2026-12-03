import type { CanonicalUnit, Value } from "./types";

/* PROJECT ECHO — amounts as a person reads them, for clarification labels. */

export function formatMinutes(minutes: number): string {
  const m = Math.round(minutes * 100) / 100;
  const h = Math.floor(m / 60);
  const rest = Math.round((m - h * 60) * 100) / 100;
  if (!h) return `${rest} min`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

export function formatAmount(value: number, unit: CanonicalUnit | null): string {
  const n = Math.round(value * 1000) / 1000;
  switch (unit) {
    case "minute":
      return formatMinutes(n);
    case "km":
      return `${n} km`;
    case "liter":
      return `${n} L`;
    case "kg":
      return `${n} kg`;
    case "page":
      return `page ${n}`;
    case "rating":
      return `${n}/5`;
    default:
      return String(n);
  }
}

export function formatValue(v: Value | null): string {
  if (!v) return "nothing";
  switch (v.kind) {
    case "number":
      return formatAmount(v.value, v.unit);
    case "ref":
      return v.label;
    case "flag":
      return v.value ? "done" : "not done";
    case "clock":
      return v.value;
    case "night":
      return [v.bedtime && `bed ${v.bedtime}`, v.wakeTime && `up ${v.wakeTime}`, v.hoursMinutes !== null && `asleep ${formatMinutes(v.hoursMinutes)}`, v.quality !== null && `quality ${v.quality}/5`]
        .filter(Boolean)
        .join(", ") || "no times";
    case "text":
      // Diary text is never shown (it has no `text`); the journal's own words are.
      return v.text !== undefined ? `“${v.text}”` : `${v.length} characters`;
    case "list":
      return v.items.length ? v.items.map((i) => `“${i}”`).join(", ") : "nothing";
    case "record":
      return [v.label, ...v.fields.map((f) => `${f.label}: ${f.value}`)].join("; ");
  }
}
