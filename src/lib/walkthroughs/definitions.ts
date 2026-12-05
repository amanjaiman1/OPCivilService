import type { DemoPrefs, WalkthroughId } from "./types";
import { echoWorld, type DemoWorld } from "./fixtures";
import { dailyCapture, echo, focus } from "./lessons/intelligence";
import { diary, goals, habits, home, journal, life, roadmap, sleep } from "./lessons/journey";
import { coach, currentAffairs, feedback, knowledgeGraph, library, mistakes, mocks, performanceReview, productReview, revision, subjects } from "./lessons/knowledge";
import type { Definition } from "./lessons/shared";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the lessons
   Every lesson, built from the example world and the person's own
   preferences: Show me's chapters, any deeper chapters, the replica's
   starting values and Let me try. Pure data, so the player carries no
   content of its own and a lesson reads the same in tests as on screen.

   The lessons live by phase:
     lessons/intelligence.ts   Daily Capture, Echo, Focus Mode
     lessons/journey.ts        Home, Daily Journal, Goals, Habits, Roadmap,
                               My Health, Sleep, Personal Diary
     lessons/knowledge.ts      Subjects, Revision, Mocks, Current Affairs,
                               Library, Mistakes, Performance Review, Coach,
                               Knowledge Graph, Help & feedback, Review
   ════════════════════════════════════════════════════════════════ */

export type { Definition } from "./lessons/shared";

export function buildDefinition(id: WalkthroughId, world: DemoWorld, prefs: DemoPrefs): Definition {
  switch (id) {
    case "home": return home(world);
    case "daily-capture": return dailyCapture(world, prefs);
    case "focus": return focus(world);
    // Echo's example: this morning's Polity is already recorded, so Echo has something to ask.
    case "echo": return echo(echoWorld(world.today, world.weekStart), prefs);
    case "journal": return journal(world);
    case "goals": return goals(world);
    case "habits": return habits(world);
    case "roadmap": return roadmap(world, prefs);
    case "subjects": return subjects(world);
    case "revision": return revision(world);
    case "life": return life(world, prefs);
    case "sleep": return sleep(world, prefs);
    case "mocks": return mocks();
    case "current-affairs": return currentAffairs();
    case "library": return library();
    case "mistakes": return mistakes();
    case "diary": return diary();
    case "performance-review": return performanceReview(world);
    case "coach": return coach(world);
    case "knowledge-graph": return knowledgeGraph(world);
    case "feedback": return feedback();
    case "product-review": return productReview();
  }
}
