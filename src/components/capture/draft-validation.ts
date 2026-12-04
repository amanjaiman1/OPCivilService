import { EXERCISE_TYPES, LIFE_INPUTS } from "@/lib/life-entry";
import { ITEM_STATUSES } from "@/lib/roadmap";
import type { CaptureDraft } from "./draft-store";

type Check = (value: unknown) => boolean;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text: Check = (value) => typeof value === "string";
const number: Check = (value) => typeof value === "number" && Number.isFinite(value);
const flag: Check = (value) => typeof value === "boolean";
const optional = (check: Check): Check => (value) => value === undefined || check(value);
const nullable = (check: Check): Check => (value) => value === null || check(value);
const oneOf = (...values: readonly unknown[]): Check => (value) => values.includes(value);
const list = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
const safeKey = (key: string) => !["__proto__", "constructor", "prototype"].includes(key);
const shape = (fields: Record<string, Check>): Check => (value) =>
  object(value) && Object.keys(value).every((key) => Object.hasOwn(fields, key)) &&
  Object.entries(fields).every(([key, check]) => check(value[key]));
const dictionary = (check: Check): Check => (value) =>
  object(value) && Object.entries(value).every(([key, entry]) => safeKey(key) && check(entry));

const strings = list(text);
const optionalText = optional(text);
const optionalNumber = optional(number);
const ratings = ["mood", "energy", "motivation", "focus"];
const lifeNumbers = LIFE_INPUTS.map(({ key }) => key);
const studyBlock = shape({ subjectId: text, hours: number, topics: optional(strings) });
const weekly = shape({
  planId: text, itemId: text, expectedStatus: oneOf(...ITEM_STATUSES),
  expectedTitle: optionalText, expectedTargetDate: optionalText, expectedCompletedAt: optionalText, complete: flag,
});
const goal = shape({
  value: optionalText, note: optionalText, milestones: optional(dictionary(flag)),
  status: optional(oneOf("Active", "Completed", "Missed", "Paused")),
});
const resolutions: Record<string, Check> = {
  study: shape({ kind: text, subjectId: text, rows: list(studyBlock) }),
  rating: shape({ kind: text, key: oneOf(...ratings), value: number }),
  "life-number": shape({ kind: text, key: oneOf(...lifeNumbers), value: text }),
  "life-night": shape({ kind: text, night: shape({ bedtime: text, wakeTime: text, sleepHours: text, sleepQuality: optionalNumber }) }),
  "life-text": shape({ kind: text, field: oneOf("note", "exerciseType"), value: text }),
  goal: shape({
    kind: text, goalId: text, set: optional(goal), drop: optional(list(oneOf("value", "note", "milestones", "status"))),
    milestone: optional(shape({ id: text, want: nullable(flag) })),
  }),
  habit: shape({ kind: text, habitId: text, want: nullable(flag) }),
  weekly: shape({ kind: text, planId: text, itemId: text, intent: nullable(weekly) }),
  none: shape({ kind: text }),
};
const resolution: Check = (value) =>
  object(value) && typeof value.kind === "string" && Object.hasOwn(resolutions, value.kind) && resolutions[value.kind](value);
const answer = oneOf("mine", "echo", "both");

export function validCaptureDraft(value: unknown, accountId: string, date: string): value is CaptureDraft {
  const day = oneOf(date);
  const journal = shape({
    id: text, date: day, blocks: list(studyBlock), totalHours: number, mood: number, energy: number, focus: number,
    motivation: optionalNumber, wakeTime: optionalText, sleepTime: optionalText,
    completedTopics: optional(list(shape({ id: text, name: text, subjectId: optionalText, topicId: optionalText }))),
    topicsCompleted: optional(strings),
    booksStudied: optional(list(shape({ title: text, bookId: optionalText, fromPage: optionalNumber, toPage: optionalNumber }))),
    revisionSessions: optional(list(shape({
      topic: text, subjectId: optionalText, minutes: optionalNumber, revisionItemId: optionalText, recalled: optional(flag),
    }))),
    mocksAttempted: optional(list(shape({ name: text, mockId: optionalText, score: optionalNumber, max: optionalNumber }))),
    currentAffairs: optional(list(shape({ title: text, caId: optionalText, source: optionalText }))),
    wins: optional(strings), failures: optional(strings), lessons: optional(strings), tags: optional(strings),
    highlights: optionalText, reflection: optionalText, fileIds: optional(strings),
    tasksPlanned: optionalNumber, tasksDone: optionalNumber,
    focusCredits: optional(list(shape({ id: text, sessionId: text, subjectId: text, minutes: number, at: text }))),
  });
  const lifeEntry = shape({
    id: text, date: day, ...Object.fromEntries(lifeNumbers.map((key) => [key, optionalNumber])),
    sleepHoursSource: optional(oneOf("reported", "estimated")), sleepQuality: optionalNumber,
    bedtime: optionalText, wakeTime: optionalText, sleepTimezone: optionalText, note: optionalText,
    exerciseType: optional(oneOf(...EXERCISE_TYPES)), fileIds: optional(strings),
  });
  const life = shape({
    date: day, numbers: shape(Object.fromEntries(lifeNumbers.map((key) => [key, text]))),
    bedtime: text, wakeTime: text, sleepQuality: optionalNumber, exerciseType: oneOf("", ...EXERCISE_TYPES), note: text,
  });
  const file = shape({
    id: text, sha256: (value) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value),
    path: text, name: text, type: text, size: number, width: optionalNumber, height: optionalNumber, addedAt: text,
  });
  const ownedFile: Check = (value) =>
    object(value) && file(value) && value.path === `${accountId}/${value.sha256}`;
  const snapshot = shape({
    draft: journal, sessionFiles: list(shape({ record: ownedFile, created: flag })),
    replaced: dictionary(text), goalIds: strings, scheduleRevision: flag, weeklyTargets: optional(list(weekly)),
  });
  const question = shape({
    id: text, section: oneOf("day", "life", "goals", "habit"), date: day, title: text, detail: text,
    holding: answer, options: list(shape({ id: answer, label: text, resolution })),
  });
  if (!object(value)) return false;
  return shape({
    v: oneOf(1, 2), accountId: value.v === 2 ? oneOf(accountId) : optional(oneOf(accountId)),
    at: text, base: optional(shape({ journal: optional(nullable(journal)), life: optional(nullable(lifeEntry)) })),
    journal: optional(snapshot), life: optional(life), goals: optional(dictionary(goal)),
    links: optional(strings), baseLinks: optional(strings), habits: optional(dictionary(flag)),
    questions: optional(list(question)), echoChanged: optional(flag),
  })(value);
}
