"use client";

import { ChevronRight, FileText, Link2, ListChecks, MessageSquareText } from "lucide-react";
import type { GoalProgress } from "@/lib/goals";
import { achievementGroups, achievementLine } from "@/lib/ascend";
import { formatDate } from "@/lib/utils";
import { GoalGlyph } from "./ascend-parts";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — Look how far you've come.
   The goals already achieved, as they are recorded: newest first, by
   the month each was completed. A goal completed before completion
   days were kept has no date, and none is made up: those come last,
   under "Completed earlier". Each opens its own goal, with its history,
   notes and links, and Reopen there. This is a view of the goals
   themselves; nothing is copied or moved, and there is no score.
   ════════════════════════════════════════════════════════════════ */

export function AscendAchievements({ list, onOpen, highlight }: { list: GoalProgress[]; onOpen: (id: string) => void; highlight: string | null }) {
  const groups = achievementGroups(list);
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <div className={styles.achievements} data-testid="goal-achievements">
      <div className={styles.achievementsHead}>
        <p className={styles.achievementsTitle}>{"Look how far you've come."}</p>
        <p className={styles.achievementsSub}>
          {count === 1 ? "One goal achieved." : `${count} goals achieved.`} Each one is kept with everything that went into it.
        </p>
      </div>
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`ach-${group.key}`} className={styles.achievementGroup}>
          <h3 id={`ach-${group.key}`} className={styles.achievementMonth}>
            {group.label}
          </h3>
          {group.key === "undated" && <p className={styles.achievementNote}>Completed before DoOrDie kept completion dates, so no date is shown.</p>}
          <ol className={styles.achievementList}>
            {group.items.map((p) => {
              const g = p.goal;
              const notes = g.notes?.length ?? 0;
              const links = (g.journalDates?.length ?? 0) + (g.fileIds?.length ?? 0);
              const steps = g.milestones?.length ?? 0;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    className={styles.achievement}
                    onClick={() => onOpen(g.id)}
                    data-testid="goal-achievement"
                    data-goal-id={g.id}
                    data-highlight={highlight === g.id ? "true" : undefined}
                    aria-label={`Open goal: ${g.title}`}
                  >
                    <span className={styles.achievementSeal} aria-hidden>
                      <svg viewBox="0 0 24 24">
                        <path d="M6 12.5l4 4L18 8.5" />
                      </svg>
                    </span>
                    <span className={styles.achievementBody}>
                      <span className={styles.achievementName}>{g.title}</span>
                      <span className={styles.achievementMeta}>
                        <span>{g.completedOn ? `Completed ${formatDate(g.completedOn)}` : "Completion date not recorded"}</span>
                        <span aria-hidden>·</span>
                        <span>{achievementLine(p)}</span>
                      </span>
                      {(notes > 0 || links > 0 || steps > 0) && (
                        <span className={styles.achievementMarks}>
                          {steps > 0 && (
                            <span>
                              <ListChecks className="h-3 w-3" aria-hidden /> {steps} step{steps === 1 ? "" : "s"}
                            </span>
                          )}
                          {notes > 0 && (
                            <span>
                              <MessageSquareText className="h-3 w-3" aria-hidden /> {notes} note{notes === 1 ? "" : "s"}
                            </span>
                          )}
                          {links > 0 && (
                            <span>
                              {g.fileIds?.length ? <FileText className="h-3 w-3" aria-hidden /> : <Link2 className="h-3 w-3" aria-hidden />} {links} linked
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <GoalGlyph goal={g} className={styles.achievementGlyph} />
                    <ChevronRight className="h-4 w-4 shrink-0 text-paper/40" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
