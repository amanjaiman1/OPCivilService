"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, CornerDownLeft, Dumbbell, Flag, MessageCircleQuestion, Mic, Search, Sparkles, Timer } from "lucide-react";
import { SignatureOrb } from "@/components/nexus/signature-orb";
import { cn } from "@/lib/utils";
import nexus from "@/components/nexus/nexus.module.css";
import styles from "./concepts.module.css";

/* PROJECT NEXUS — three ways Echo could open, drawn on the same made-up
   records, for the comparison in docs/nexus/07-UX-DESIGN.md. Static: the
   buttons here only switch pictures. */

type ConceptId = "thread" | "studio" | "command";

const CONCEPTS: { id: ConceptId; name: string; idea: string }[] = [
  { id: "thread", name: "A · Thread", idea: "A conversation: Echo speaks first, you reply, answers and reviews arrive as messages." },
  { id: "studio", name: "B · Studio", idea: "One calm surface: greeting, orb, one composer, the most useful suggestions, four shortcuts, Discover." },
  { id: "command", name: "C · Command", idea: "A command bar: one big input that shows what it understood as you type, with results below." },
];

const SUGGESTIONS = [
  { title: "Revise Fundamental Rights", reason: "You completed it yesterday, and its first revision is due today.", go: "Tell Echo when it's done" },
  { title: "Continue yesterday's Polity preparation", reason: "Yesterday's journal has 3 hours of Polity.", go: "Focus on Polity" },
  { title: "Run 30 km this week", reason: "This goal is behind the pace it needs. About 4.3 km a day would reach it.", go: "Open the goal" },
];

const SHORTCUTS = [
  { icon: BookOpen, label: "Record my day", hint: "Study, topics, revision" },
  { icon: Flag, label: "Set a goal", hint: "Study, runs, revision" },
  { icon: MessageCircleQuestion, label: "Ask about progress", hint: "Answers from your records" },
  { icon: Dumbbell, label: "Log health", hint: "Runs, sleep, water" },
];

function Thread() {
  return (
    <div className={styles.thread} data-testid="concept-thread">
      <div className={styles.threadTop}>
        <SignatureOrb state="idle" />
        <div>
          <p className={styles.threadName}>Echo</p>
          <p className={styles.threadSub}>Reads and writes your own records only</p>
        </div>
      </div>
      <div className={styles.messages}>
        <p className={styles.echoSays}>Good evening. Yesterday you completed Fundamental Rights. Its first revision is due today.</p>
        <p className={styles.echoSays}>You could revise it now, continue Polity, or tell me about today.</p>
        <p className={styles.youSay}>How much have I studied this week?</p>
        <div className={styles.echoCard}>
          <p className={styles.cardFigure}>7.5 hours</p>
          <p className={styles.cardText}>this week, Mon 23 – Sun 29 Nov · Polity 3 h · Modern History 1.5 h · Economy 3 h</p>
        </div>
        <p className={styles.youSay}>I ran 4 km today</p>
        <div className={styles.echoCard}>
          <p className={styles.cardText}>My Health: 4 km today. Saving this would also move Run 30 km this week from 0 to 4 of 30 km.</p>
          <span className={styles.cardButton}>Confirm and save</span>
        </div>
      </div>
      <div className={styles.threadComposer}>
        <span className={styles.fakeInput}>Message Echo…</span>
        <Mic className="h-4 w-4" aria-hidden />
      </div>
    </div>
  );
}

function Studio() {
  return (
    <div className={cn(nexus.home, nexus.scope)} data-testid="concept-studio">
      <header className={nexus.greeting}>
        <SignatureOrb state="idle" />
        <div className="min-w-0">
          <p className={nexus.eyebrow}>Good evening</p>
          <h3 className={nexus.title}>Pick up where you left off.</h3>
          <p className={nexus.line} data-personal="true">
            Yesterday you completed Fundamental Rights. Its first revision is due today.
          </p>
        </div>
      </header>
      <div className={nexus.composer}>
        <span className={cn(nexus.field, styles.fakeField)}>Tell Echo what you did, set a goal, or ask about your progress</span>
        <div className={nexus.composerBar}>
          <span className={nexus.composerHint}>English, Hindi or Hinglish · Enter to review</span>
          <div className={nexus.composerActions}>
            <span className={nexus.micButton}>
              <Mic className="h-4 w-4" aria-hidden />
            </span>
            <span className={nexus.send}>
              Review <CornerDownLeft className="h-4 w-4" aria-hidden />
            </span>
          </div>
        </div>
      </div>
      <p className={nexus.sectionLabel}>Suggested from your records</p>
      <div className={nexus.cards} data-count="3">
        {SUGGESTIONS.map((s, i) => (
          <span key={s.title} className={nexus.card} data-primary={i === 0 ? "true" : "false"}>
            <span className="min-w-0">
              <span className={nexus.cardTitle}>{s.title}</span>
              <span className={cn(nexus.cardReason, "block")}>{s.reason}</span>
            </span>
            <span className={nexus.cardGo}>
              {s.go} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          </span>
        ))}
      </div>
      <div className={nexus.shortcuts}>
        {SHORTCUTS.map((s) => (
          <span key={s.label} className={nexus.shortcut}>
            <s.icon className={cn(nexus.shortcutIcon, "h-4 w-4")} aria-hidden />
            <span className={nexus.shortcutLabel}>{s.label}</span>
            <span className={nexus.shortcutHint}>{s.hint}</span>
          </span>
        ))}
      </div>
      <span className={nexus.discoverToggle}>Discover everything Echo can do</span>
    </div>
  );
}

function Command() {
  return (
    <div className={styles.command} data-testid="concept-command">
      <div className={styles.bar}>
        <Search className="h-5 w-5 shrink-0" aria-hidden />
        <span className={styles.barText}>I want to run 30 km this week</span>
        <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden />
      </div>
      <div className={styles.chipsRow}>
        <span className={styles.chip}>Goal</span>
        <span className={styles.chip}>Distance run · 30 km</span>
        <span className={styles.chip}>This week</span>
        <span className={styles.chip}>Health · from My Health</span>
      </div>
      <ul className={styles.results}>
        <li className={styles.result} data-active="true">
          <Flag className="h-4 w-4" aria-hidden />
          <span>
            Create the goal &ldquo;Run 30 km this week&rdquo;<small>Measured from My Health, automatically</small>
          </span>
          <kbd>Enter</kbd>
        </li>
        <li className={styles.result}>
          <Timer className="h-4 w-4" aria-hidden />
          <span>
            Make it a daily habit instead<small>About 4.5 km a day</small>
          </span>
        </li>
        <li className={styles.result}>
          <MessageCircleQuestion className="h-4 w-4" aria-hidden />
          <span>
            How far have I run this week?<small>An answer from your records</small>
          </span>
        </li>
      </ul>
    </div>
  );
}

export function Concepts() {
  const [concept, setConcept] = useState<ConceptId>("studio");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("concept");
    if (id === "thread" || id === "studio" || id === "command") setConcept(id);
  }, []);
  const shown = CONCEPTS.find((c) => c.id === concept)!;
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <p className={styles.kicker}>Project NEXUS · design exploration</p>
        <h1 className={styles.h1}>How Echo opens</h1>
        <p className={styles.lede}>Three concepts on the same made-up records. Static pictures: nothing here reads or saves anything.</p>
        <div className={styles.switch} role="group" aria-label="Concept">
          {CONCEPTS.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === concept} onClick={() => setConcept(c.id)} className={styles.switchButton}>
              {c.name}
            </button>
          ))}
        </div>
        <p className={styles.idea}>{shown.idea}</p>
      </header>
      <section className={styles.frame} data-concept={concept}>
        {concept === "thread" ? <Thread /> : concept === "studio" ? <Studio /> : <Command />}
      </section>
    </main>
  );
}
