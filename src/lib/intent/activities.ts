import type { HabitMetric, HabitSource } from "../types";
import type { ActivityId } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — recognising the activity
   An ordered list of word rules, most specific first: "go to bed" is
   a bedtime before it is sleep, "mock score" is a score before it is a
   count of mocks, "newspaper" is the newspaper before it is reading.

   This file imports nothing from the engines, so the Habit Engine can
   use it for its own connection suggestions (`suggestConnection`)
   without a circular import, and there is one set of rules for both.
   ════════════════════════════════════════════════════════════════ */

interface Rule {
  activity: ActivityId;
  test: RegExp;
  /** Words that, when present, mean the rule doesn't apply. */
  unless?: RegExp;
}

/** Ordered: the first rule that matches decides. */
const RULES: Rule[] = [
  { activity: "newspaper", test: /\bnews ?papers?\b|\bthe hindu\b|\bindian express\b|\be-?paper\b|\beditorials?\b/ },
  { activity: "screen", test: /\bscreen ?time\b|\bscreen\b|\bphone (?:use|usage|time)\b|\bsocial media\b/ },
  {
    activity: "bedtime",
    test: /\b(?:go(?:ing)?|get|be) (?:to|in) bed\b|\bin bed\b|\bbed ?time\b|\bto bed\b|\bsleep (?:by|before|early)\b|\bsleep at (?=\d)|\bhit the (?:bed|sack)\b/,
  },
  { activity: "wake", test: /\bwak(?:e|es|ing) ?up\b|\bwake\b|\bget(?:ting)? up\b|\bup early\b|\bup by\b|\bearly ris|\brise early\b|\bwak(?:e|ing) early\b/ },
  { activity: "sleep", test: /\bsleep(?:s|ing)?\b|\bslept\b|\bnap\b/ },
  { activity: "meditation", test: /\bmeditat(?:e|es|ion|ing)\b|\bmindfulness\b|\bpranayam/ },
  { activity: "water", test: /\bwater\b|\bhydrat(?:e|ion|ed)\b/ },
  { activity: "run", test: /\brun(?:s|ning)?\b|\bjog(?:s|ging)?\b/, unless: /\brun (?:through|over|by)\b/ },
  { activity: "walk", test: /\bwalk(?:s|ing|ed)?\b|\bsteps\b/ },
  {
    activity: "exercise",
    test: /\bexercis(?:e|es|ing)\b|\bwork(?:ing)? ?out(?:s)?\b|\bgym\b|\byoga\b|\bcardio\b|\bswim(?:ming)?\b|\bcycl(?:e|ing)\b|\bfitness\b|\bstretch(?:ing)?\b|\bsports?\b/,
  },
  { activity: "oneOff", test: /\b(?:register|enrol|enroll|join|buy|subscribe|sign up|apply|book a|fill)\b.*\b(?:test series|course|coaching|form|exam|mock series|library)\b/ },
  {
    activity: "mockScore",
    test: /\b(?:mocks?|mock tests?|tests?|test series|prelims)\b.*\b(?:scores?|average|avg|marks|accuracy|percentage)\b|\b(?:scores?|average|avg|marks|accuracy)\b.*\b(?:mocks?|mock tests?|tests?)\b|\bscore\b.*%|\b\d+(?:\.\d+)? ?%.*\b(?:mocks?|tests?)\b|\b(?:mocks?|tests?)\b.*\b\d+(?:\.\d+)? ?%/,
  },
  { activity: "mocks", test: /\bmocks?\b|\bmock tests?\b|\bpractice tests?\b|\bfull[- ]length tests?\b|\bsectional tests?\b|\bflts?\b|\btest papers?\b|\btests\b/ },
  { activity: "revision", test: /\brevis(?:e|es|ed|ing|ion|ions)\b|\brecap\b/ },
  { activity: "pages", test: /\bpages?\b/ },
  { activity: "books", test: /\bbooks?\b|\bnovels?\b/ },
  { activity: "currentAffairs", test: /\bcurrent affairs?\b|\bca (?:items?|notes?|entries)\b|\bnews items?\b/ },
  { activity: "diary", test: /\bdiary\b|\breflections?\b|\breflect\b/ },
  { activity: "mistakes", test: /\bmistakes?\b|\bwrong answers?\b|\berror log\b/ },
  { activity: "mastery", test: /\bmaster(?:y|ing)?\b|\bconfiden(?:ce|t)\b/ },
  { activity: "plannedActivities", test: /\bplanned (?:activities|activity|tasks?|work)\b|\broadmap\b|\bplan(?:ned)? items?\b|\b(?:my|the|weekly) plan\b/ },
  { activity: "topics", test: /\btopics?\b|\bsub-?topics?\b/ },
  { activity: "answerWriting", test: /\banswer[- ]?writing\b|\bwrite (?:\d+ )?answers?\b|\bmains answers?\b|\bessays?\b/ },
  { activity: "deepWork", test: /\bdeep[- ]?work\b|\bfocus(?:ed)? (?:hours|time|work|sessions?)\b/ },
  { activity: "study", test: /\bstud(?:y|ies|ying|ied)\b|\bself[- ]study\b|\bprep(?:aration)?\b/ },
];

/**
 * What a habit metric reads from its module, in a few words: "We can use the
 * study hours you already record in Daily Journal." Kept here, beside the
 * rules, so the Habit Engine can say it without loading the whole registry;
 * the registry (capabilities.ts) reads the same table.
 */
export const RECORDS: Record<HabitMetric, string> = {
  check: "check-offs",
  studyHours: "study hours",
  subjectHours: "study hours",
  topicsCompleted: "topics you finish",
  sleepHours: "sleep",
  bedtimeBy: "bedtime",
  wakeBy: "wake-up time",
  exerciseMinutes: "exercise",
  walkKm: "walks",
  runKm: "runs",
  meditationMinutes: "meditation",
  waterLiters: "water",
  screenTimeUnder: "screen time",
  revisionPasses: "topics you revise",
  revisionMinutes: "revision sessions",
  roadmapActivities: "planned activities you finish",
};

/** Words that, before an activity, mean the student wants to do less of it, or none. */
const NEGATION = /\b(?:don'?t|do not|never|stop|quit|avoid|no more|cut down|give up|without)\b/;

/** The activity a phrase is about, or `custom` when no rule recognises it. */
export function recognizeActivity(normalized: string): ActivityId {
  for (const rule of RULES) {
    if (rule.test.test(normalized) && !(rule.unless && rule.unless.test(normalized))) return rule.activity;
  }
  return "custom";
}

/** True when the phrase asks to avoid or stop something rather than do it. */
export function isNegated(normalized: string): boolean {
  return NEGATION.test(normalized);
}

/**
 * The record that could keep a habit about this activity, if there is one.
 * `null` for anything no record proves: reading the newspaper, answer
 * writing, steps, a custom habit.
 */
export function habitRecordFor(activity: ActivityId): { source: HabitSource; metric: HabitMetric } | null {
  switch (activity) {
    case "study":
      return { source: "journal", metric: "studyHours" };
    case "topics":
      return { source: "journal", metric: "topicsCompleted" };
    case "revision":
      return { source: "revision", metric: "revisionPasses" };
    case "sleep":
      return { source: "life", metric: "sleepHours" };
    case "bedtime":
      return { source: "life", metric: "bedtimeBy" };
    case "wake":
      return { source: "life", metric: "wakeBy" };
    case "exercise":
      return { source: "life", metric: "exerciseMinutes" };
    case "walk":
      return { source: "life", metric: "walkKm" };
    case "run":
      return { source: "life", metric: "runKm" };
    case "meditation":
      return { source: "life", metric: "meditationMinutes" };
    case "water":
      return { source: "life", metric: "waterLiters" };
    case "screen":
      return { source: "life", metric: "screenTimeUnder" };
    case "plannedActivities":
      return { source: "roadmap", metric: "roadmapActivities" };
    default:
      return null;
  }
}

/**
 * For a habit you check off yourself, whether its name says a record you
 * already keep could check it off instead. Only ever a suggestion: the
 * Habit Engine's `suggestConnection` turns it into an offer you accept or
 * ignore. A name that says to avoid something is never connected.
 */
export function connectionFor(name: string): { source: HabitSource; metric: HabitMetric } | null {
  const n = name.toLowerCase();
  if (isNegated(n)) return null;
  return habitRecordFor(recognizeActivity(n));
}
