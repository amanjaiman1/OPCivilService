import type { Habit, HabitCategory, HabitSchedule } from "@/lib/types";
import { habitMetric, isAutomatic, isPaused } from "@/lib/habit-engine";
import { normName } from "@/lib/topics";
import { takesManualCheckin } from "../context";
import { AdapterError } from "../actions/adapters";
import { blankItem } from "../agents/work";
import type { CanonicalUnit, ParamsOf } from "../types";
import type { ModuleHandler } from "./handler";
import { Checks, field, isDay, isId, isNum, isObj, isText, recordValue } from "./kit";
import { picked } from "./map";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — My Habits
   New habits through addHabit, as the habit form saves a habit you
   tick yourself (source manual, a plain check); a new name, schedule or
   target through updateHabit; a day that didn't happen through
   toggleHabit (a manual check-in taken back) or setHabitOverride (a
   connected habit's day marked missed). Echo never ticks a connected
   habit, and never marks one done: those fill in from the records
   they read.
   ════════════════════════════════════════════════════════════════ */

/** The habit form refuses a name longer than this (habit-form.tsx validate). */
const NAME_MAX = 60;
const CATEGORIES: HabitCategory[] = ["Study", "Revision", "Sleep", "Health", "Mind", "Planning", "Other"];

const SCHEDULE_OPTIONS: { label: string; value: string; schedule: HabitSchedule }[] = [
  { label: "Every day", value: "daily", schedule: { kind: "daily" } },
  { label: "Weekdays (Monday to Friday)", value: "weekdays", schedule: { kind: "weekdays", days: [1, 2, 3, 4, 5] } },
  { label: "3 days a week, any days", value: "weekly:3", schedule: { kind: "weekly", timesPerWeek: 3 } },
];

export function scheduleLabel(s: HabitSchedule): string {
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (s.kind === "daily") return "Every day";
  if (s.kind === "weekly") return `${s.timesPerWeek} day${s.timesPerWeek === 1 ? "" : "s"} a week`;
  if (s.kind === "weekdays") return s.days.length === 5 && [1, 2, 3, 4, 5].every((d) => s.days.includes(d)) ? "Weekdays" : s.days.map((d) => DAYS[d]).join(", ");
  return "The week's total";
}

function validSchedule(s: unknown): s is HabitSchedule {
  if (!isObj(s)) return false;
  if (s.kind === "daily" || s.kind === "weeklyTotal") return true;
  if (s.kind === "weekly") return Number.isInteger(s.timesPerWeek) && (s.timesPerWeek as number) >= 1 && (s.timesPerWeek as number) <= 7;
  if (s.kind === "weekdays") return Array.isArray(s.days) && s.days.length > 0 && s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return false;
}

const nameTaken = (habits: Habit[], name: string, except?: string) => habits.some((h) => !h.archived && h.id !== except && h.name.trim().toLowerCase() === name.trim().toLowerCase());

/* ── a new habit ───────────────────────────────────────────── */

export const habitCreate: ModuleHandler<"habit.create"> = {
  action: "habit.create",
  module: "habits",
  fields: ["habits.habit.name", "habits.habit.schedule", "habits.habit.settings"],
  writer: "addHabit (source manual, a check: the habit form's own input)",
  order: 5,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "habit.create";
    item.operation = "create";
    if (!data.name) return item;
    const name = data.name.trim().replace(/\s+/g, " ");
    const chosen = SCHEDULE_OPTIONS.find((o) => o.value === picked(change, "type"));
    const schedule = data.schedule ?? chosen?.schedule ?? null;
    // addHabit makes the id, so the record is known by its name until then:
    // a habit given this name after the proposal makes the proposal stale.
    item.recordKey = item.writeGroup = `habit-name:${normName(name)}`;
    item.scopes = [`habit-new:${normName(name)}`];
    item.proposed = recordValue(name, [
      field("habits.habit.name", "Habit", name),
      schedule ? field("habits.habit.schedule", "When", scheduleLabel(schedule), data.schedule ? "said" : "said") : null,
      field("habits.habit.settings", "Tracked by", "Your own check-in", "derived"),
      data.category ? field("habits.habit.settings", "Category", data.category, "derived") : null,
    ]);
    if (name.length > NAME_MAX) {
      item.state = "invalid";
      item.reasons.push("text_too_long");
      return item;
    }
    // The form refuses a second habit with the same name.
    if (nameTaken(virtual.ctx.records.habits, name) || virtual.created.has(`habit:${normName(name)}`)) {
      item.state = virtual.created.has(`habit:${normName(name)}`) ? "duplicate" : "noop";
      item.reasons.push(item.state === "duplicate" ? "duplicate_in_request" : "already_exists");
      return item;
    }
    if (!schedule) {
      item.state = "needs_info";
      item.reasons.push("missing_period");
      item.options.push(...SCHEDULE_OPTIONS.map((o) => ({ id: `${change.key}:schedule:${o.value}`, label: o.label, choice: { kind: "value" as const, name: "type" as const, value: o.value } })));
      return item;
    }
    item.downstream = [{ module: "habits", effect: "performance_review_figures" }];
    item.params = { action: "habit.create", name, schedule, ...(data.category && CATEGORIES.includes(data.category as HabitCategory) ? { category: data.category } : {}), createdOn: virtual.ctx.today };
    void request;
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`habit:${normName(p.name)}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    // addHabit makes its own id: a retry finds the habit by its name instead.
    const there = s.habits.find((h) => !h.archived && h.name.trim().toLowerCase() === p.name.toLowerCase());
    if (there) return { status: "already_there", recordKey: `habit:${there.id}` };
    const id = s.addHabit({ name: p.name, source: "manual", metric: "check", schedule: p.schedule, ...(p.category ? { category: p.category as HabitCategory } : {}) });
    return { status: "written", recordKey: `habit:${id}` };
  },
  holds(p, state, written) {
    const id = written?.startsWith("habit:") ? written.slice("habit:".length) : null;
    const h = (state.habits ?? []).find((x) => (id ? x.id === id : x.name === p.name));
    // createdOn is the store's own stamp (the device's day, which execution held to the request's).
    return Boolean(h && h.name === p.name && !isAutomatic(h) && JSON.stringify(h.schedule) === JSON.stringify(p.schedule));
  },
  touches: (p, written) => [{ recordKey: written ?? `habit-name:${normName(p.name)}`, keys: "new" }],
  stampsDeviceDay: () => true,
  check(p) {
    const x = p as Partial<ParamsOf<"habit.create">>;
    return new Checks().ok(isText(x.name, NAME_MAX), "name").ok(validSchedule(x.schedule), "schedule").ok(x.category === undefined || CATEGORIES.includes(x.category as HabitCategory), "category").ok(isDay(x.createdOn), "created_on").problems;
  },
};

/* ── a habit's name, schedule or target ────────────────────── */

/** A target said in Echo's units, in the unit the habit's metric keeps (hours, minutes, km, litres, a count). */
function targetIn(habit: Habit, value: number, unit: CanonicalUnit | null): { value: number } | { problem: "operation_not_allowed" | "ambiguous_unit" | "unsupported_value" } {
  const m = habitMetric(habit);
  if (m.unit === "check") return { problem: "operation_not_allowed" };
  if (m.unit === "time") return { problem: "unsupported_value" };
  if (m.unit === "h") return unit === "minute" ? { value: value / 60 } : unit === null || unit === "count" ? { problem: "ambiguous_unit" } : { problem: "ambiguous_unit" };
  if (m.unit === "min") return unit === "minute" ? { value } : { problem: "ambiguous_unit" };
  if (m.unit === "km") return unit === "km" ? { value } : { problem: "ambiguous_unit" };
  if (m.unit === "L") return unit === "liter" ? { value } : { problem: "ambiguous_unit" };
  return unit === "count" || unit === null ? { value } : { problem: "ambiguous_unit" };
}

export const habitUpdate: ModuleHandler<"habit.update"> = {
  action: "habit.update",
  module: "habits",
  fields: ["habits.habit.name", "habits.habit.schedule"],
  writer: "updateHabit",
  order: 5,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "habit.update";
    item.operation = "replace";
    const habit = data.habitId ? virtual.ctx.records.habits.find((h) => h.id === data.habitId) : undefined;
    if (!data.habitId || item.reasons.length) return item;
    if (!habit) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `habit:${habit.id}`;
    if (habit.archived) {
      item.state = "invalid";
      item.reasons.push("habit_not_active");
      return item;
    }
    if (data.name !== null) {
      const name = data.name.trim().replace(/\s+/g, " ");
      item.scopes = [`habit:${habit.id}|name`];
      item.existing = recordValue(habit.name, [field("habits.habit.name", "Name", habit.name, "existing")]);
      item.proposed = recordValue(name, [field("habits.habit.name", "Name", name)]);
      if (habit.name === name) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (name.length > NAME_MAX) {
        item.state = "invalid";
        item.reasons.push("text_too_long");
        return item;
      }
      if (nameTaken(virtual.ctx.records.habits, name, habit.id)) {
        item.state = "invalid";
        item.reasons.push("name_taken");
        return item;
      }
      item.params = { action: "habit.update", habitId: habit.id, name };
      return item;
    }
    if (data.schedule) {
      item.scopes = [`habit:${habit.id}|schedule`];
      const before = habit.schedule ?? (habit.cadence === "weekly" ? { kind: "weekly" as const, timesPerWeek: habit.targetPerWeek ?? 3 } : { kind: "daily" as const });
      item.existing = recordValue(habit.name, [field("habits.habit.schedule", "When", scheduleLabel(before), "existing")]);
      item.proposed = recordValue(habit.name, [field("habits.habit.schedule", "When", scheduleLabel(data.schedule))]);
      if (JSON.stringify(before) === JSON.stringify(data.schedule)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.params = { action: "habit.update", habitId: habit.id, schedule: data.schedule };
      return item;
    }
    // A target in the habit's own unit.
    item.scopes = [`habit:${habit.id}|target`];
    const m = habitMetric(habit);
    item.existing = recordValue(habit.name, [field("habits.habit.schedule", "Target", habit.target !== undefined ? `${habit.target} ${m.unit}` : "none", "existing")]);
    if (data.target === null) return item;
    const t = targetIn(habit, data.target, data.unit ?? null);
    if ("problem" in t) {
      item.state = t.problem === "ambiguous_unit" ? "needs_info" : "invalid";
      item.reasons.push(t.problem);
      return item;
    }
    item.proposed = recordValue(habit.name, [field("habits.habit.schedule", "Target", `${t.value} ${m.unit}`)]);
    if (t.value < m.min || t.value > m.max) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    if (habit.target === t.value) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    if (habit.target !== undefined && t.value < habit.target) item.warnings.push("lowers_target");
    item.params = { action: "habit.update", habitId: habit.id, target: t.value };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const h = s.habits.find((x) => x.id === p.habitId);
    if (!h || h.archived) throw new AdapterError("rejected_by_rules", "This habit no longer exists.");
    if (p.name !== undefined && nameTaken(s.habits, p.name, h.id)) throw new AdapterError("rejected_by_rules", "Another habit has that name.");
    s.updateHabit(p.habitId, { ...(p.name !== undefined ? { name: p.name } : {}), ...(p.schedule ? { schedule: p.schedule } : {}), ...(p.target !== undefined ? { target: p.target } : {}) });
    return { status: "written" };
  },
  holds(p, state) {
    const h = state.habits?.find((x) => x.id === p.habitId);
    if (!h) return false;
    if (p.name !== undefined && h.name !== p.name) return false;
    if (p.schedule && JSON.stringify(h.schedule) !== JSON.stringify(p.schedule)) return false;
    if (p.target !== undefined && h.target !== p.target) return false;
    return true;
  },
  // updateHabit keeps the older cadence and weekly count in step with the schedule.
  touches: (p) => [{ recordKey: `habit:${p.habitId}`, keys: ["name", "schedule", "cadence", "targetPerWeek", "target"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"habit.update">>;
    return new Checks()
      .ok(isId(x.habitId), "habit")
      .ok([x.name, x.schedule, x.target].filter((v) => v !== undefined).length === 1, "one_change")
      .ok(x.name === undefined || isText(x.name, NAME_MAX), "name")
      .ok(x.schedule === undefined || validSchedule(x.schedule), "schedule")
      .ok(x.target === undefined || isNum(x.target, 0, 100_000), "target").problems;
  },
};

/* ── a day that didn't happen ──────────────────────────────── */

export const habitCorrect: ModuleHandler<"habit.correct"> = {
  action: "habit.correct",
  module: "habits",
  fields: ["habits.checkin", "habits.override"],
  writer: "toggleHabit (a manual check-in taken back) or setHabitOverride (a connected habit's day marked missed)",
  order: 5,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "habit.correct";
    item.operation = "correct";
    const date = change.date?.kind === "date" ? change.date.date : null;
    const habit = data.habitId ? virtual.ctx.records.habits.find((h) => h.id === data.habitId) : undefined;
    if (!data.habitId || !date || item.reasons.length) return item;
    if (!habit) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = `habit:${habit.id}`;
    item.writeGroup = `habit:${habit.id}`;
    item.scopes = [`habit:${habit.id}|${date}`];
    if (habit.archived || isPaused(habit, date) || date < habit.createdOn) {
      item.state = "invalid";
      item.reasons.push("habit_not_active");
      return item;
    }
    const manual = !isAutomatic(habit);
    const override = habit.overrides?.[date];
    if (manual) {
      // A habit you tick yourself: take the tick back, if there is one.
      item.existing = { kind: "flag", value: habit.log?.[date] === true };
      item.proposed = { kind: "flag", value: false };
      if (habit.log?.[date] !== true || virtual.habits.has(`${habit.id}|${date}|undone`)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.warnings.push("unticks_check_in");
      item.params = { action: "habit.correct", habitId: habit.id, date, mode: "untick" };
      return item;
    }
    // A connected habit: its day is settled by a correction, as the Habits page does.
    item.existing = override ? recordValue(habit.name, [field("habits.override", "Correction", override.kind, "existing")]) : null;
    item.proposed = recordValue(habit.name, [field("habits.override", "Correction", "missed")]);
    if (override?.kind === "missed" || virtual.habits.has(`${habit.id}|${date}|undone`)) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    if (!takesManualCheckin(habit) || habit.allowManual) item.warnings.push("connected_habit_override");
    item.params = { action: "habit.correct", habitId: habit.id, date, mode: "override_missed" };
    return item;
  },
  commit(p, virtual) {
    virtual.habits.add(`${p.habitId}|${p.date}|undone`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const h = s.habits.find((x) => x.id === p.habitId);
    if (!h || h.archived) throw new AdapterError("rejected_by_rules", "This habit no longer exists.");
    if (p.mode === "untick") {
      if (h.log?.[p.date] !== true) return { status: "already_there" };
      s.toggleHabit(p.habitId, p.date);
      return { status: "written" };
    }
    if (h.overrides?.[p.date]?.kind === "missed") return { status: "already_there" };
    s.setHabitOverride(p.habitId, p.date, { kind: "missed" });
    return { status: "written" };
  },
  holds(p, state) {
    const h = state.habits?.find((x) => x.id === p.habitId);
    if (!h) return false;
    return p.mode === "untick" ? h.log?.[p.date] !== true : h.overrides?.[p.date]?.kind === "missed";
  },
  touches: (p) => [{ recordKey: `habit:${p.habitId}`, keys: p.mode === "untick" ? ["log"] : ["overrides"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"habit.correct">>;
    return new Checks().ok(isId(x.habitId), "habit").ok(isDay(x.date), "date").ok(x.mode === "untick" || x.mode === "override_missed", "mode").problems;
  },
};
