"use client";

import Link from "next/link";
import { ChevronRight, HeartPulse, ListChecks, NotebookPen, Repeat, Route, Sparkles, Target, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { FeatureKey } from "@/lib/features";
import type { HomeModel } from "./use-home-model";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — Explore DoOrDie (a new account's Home)
   Where everything is, in one calm list, for whoever wants to look
   around before their first entry. Nothing on it is required, nothing is
   locked, and an aspirant who already knows what they want goes straight
   there. It gives way to Your Growth once there is anything to grow from.
   ════════════════════════════════════════════════════════════════ */

const PLACES: { href: string; feature: FeatureKey; icon: LucideIcon; name: string; line: string }[] = [
  { href: "/journal", feature: "journal", icon: NotebookPen, name: "Daily Journal", line: "Each day's study, recorded in a minute." },
  { href: "/roadmap", feature: "roadmap", icon: Route, name: "Roadmap", line: "Plan the week, the month or the year ahead." },
  { href: "/goals", feature: "goals", icon: Target, name: "Short Term Goals", line: "Set a target; it fills in from what you record." },
  { href: "/habits", feature: "habits", icon: ListChecks, name: "My Habits", line: "Keep a steady daily routine, rest days included." },
  { href: "/revision", feature: "revision", icon: Repeat, name: "Revision", line: "Topics come back on the day they're due." },
  { href: "/wellbeing", feature: "life", icon: HeartPulse, name: "My Health", line: "Sleep and wellbeing, kept private." },
  { href: "/coach", feature: "coach", icon: Sparkles, name: "Study Coach", line: "Suggestions from your records, once there are some." },
];

export function GenesisExplore({ model }: { model: HomeModel }) {
  const places = PLACES.filter((p) => model.can(p.feature));
  return (
    <section className={styles.zone} id="genesis-explore" aria-labelledby="genesis-explore-title">
      <header className={styles.zoneHead}>
        <h2 id="genesis-explore-title" className={styles.zoneTitle} tabIndex={-1} data-genesis-focus="">
          Explore DoOrDie
        </h2>
        <p className={styles.zoneLead}>Everything is here when you want it. None of it is required today.</p>
      </header>
      <Card className={styles.explore}>
        <nav aria-label="Explore DoOrDie">
          <ul className={styles.places}>
            {places.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className={styles.place}>
                  <span className={styles.rowIcon} aria-hidden>
                    <p.icon className="h-[1.05rem] w-[1.05rem]" />
                  </span>
                  <span className={styles.placeText}>
                    <span className={styles.placeName}>{p.name}</span>
                    <span className={styles.placeLine}>{p.line}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-paper/45" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Card>
    </section>
  );
}
