# Student-facing vocabulary

The words DoOrDie uses for goals, habits, plans and progress, so every screen says the same thing the same way. Use this when writing any new student-facing text. Admin, recovery, analytics and engineering text keeps its own precise terms: "Manual" in a recovery tool is correct there.

## Replacements

| Was | Now | Notes |
|---|---|---|
| How it's measured | (removed from creation) | The suggestion card shows the type; "Change" opens the full list |
| What feeds it | Where progress comes from | Goal detail heading |
| Track it myself | I'll update my progress | Goal type list: "Your own progress" |
| Manual tracking | You update it / You check it off | Goals / habits |
| Automatic tracking | Updates automatically | Always followed by one sentence naming the module |
| Hybrid | Let me also mark it done myself | The engine's `allowManual` |
| Horizon | Time period | Choices: Today, This week, This month, This quarter, By a date, Every day/week/month/quarter, No end date |
| Metric | What you're working towards | Shown as the type name: Study hours, Mock tests attempted… |
| Unit | (beside the number) | "40 hours", "130 lectures" |
| Count records from | Start counting from | Habit More options |
| Reading right now | Your current progress | Goal form |
| Readings | Progress updates | Goal detail |
| Milestones (on a goal) | Steps to complete | Roadmap milestones keep their name: they are a different thing |
| Goal it serves | Related goal | Roadmap item form |
| One of its milestones | Related step | Roadmap item form |
| Journal days | Days you worked on this | Roadmap items and goal detail |
| Source | Updates from | "Updates from Daily Journal" |
| Override / correction | Correct progress / Corrected for this day | Habit history |
| From X or your check-in | Updates from X · or mark it done yourself | Habit rows |
| Check-in | Check-off | A tick the student makes |
| Fills in / filled in from | Updates from / completed from | |
| Window closed | Period ended | Goal status |
| Needs setup | Needs attention | Goal status |
| Record (bare button) | The specific action: Log study time, Record wake-up time, Record a mock | From the capability registry |

## Progress states

The same words on every card, row and panel (`goalStatusLabel` in `src/lib/intent/goal-adapter.ts`; habit rows from the Habit Engine):

- **Not started**, **On track**, **At risk**, **Behind** for measured goals during their period.
- **Target reached** for a measured goal at 100% that hasn't been marked complete. The app never marks it complete for the student.
- **Completed**, **Paused**, **Missed** from the goal's own status.
- **Overdue** past a deadline.
- **No record yet** for a measured goal with nothing to measure.
- **Not done yet** for a goal with no number.
- Habits: **Nothing recorded yet**, **4.5 h of 6 h**, **2 of 3 days this week**, **Checked off by you**, **Completed from My Health**, **Corrected for this day**.

## Writing rules

- Say what happens next, in one sentence: "Record your study hours in Daily Journal. When you reach 6 hours, this habit is complete."
- Name the module the student records in, and the action: "Log study time", not "Go to source".
- Never imply automation that doesn't exist. A newspaper habit is "Simply check it off when you're done", never connected to current affairs.
- Corrections are neutral: "Your weekly total is now 28 hours after the correction." No blame, no exclamation marks.
- Short, specific, respectful. No motivational paragraphs, no engineering words (metric, source, horizon, override, hybrid).
- Percentages read as "64% of 80%"; amounts as "17.5 of 50 hours"; times in the student's chosen 12- or 24-hour clock.
