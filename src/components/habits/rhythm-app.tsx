"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, CloudOff, X } from "lucide-react";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail } from "@/lib/account/scope";
import type { AccountMode } from "@/lib/account/session";
import type { Habit, HabitMetric, HabitSource } from "@/lib/types";
import { habitPresets, isActiveHabit, type HabitPreset, type HabitToday } from "@/lib/habit-engine";
import { saveLabel, type SaveStatus } from "@/lib/save-state";
import { freshStart, statsOf, todayRhythm } from "@/lib/rhythm";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import { Loading } from "@/components/ui/loading";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useHabitContext } from "./habit-ui";
import { RhythmCollection } from "./rhythm-collection";
import { RhythmJourney } from "./rhythm-journey";
import { RhythmStudio, type StudioResult } from "./rhythm-studio";
import { RhythmFirst, RhythmHero, TodayRhythmList } from "./rhythm-today";
import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — My Habits
   Begin. Repeat. Recover. Continue.

   One view at a time, each a history entry, so Back and Forward move
   between them inside the page, and no dialog ever stands over the list
   (the overlay that stayed over the page after saving, PR #100, can't
   come back):

     /habits                  Today's Rhythm, then the collection
     /habits?habit=<id>       a habit's journey
     /habits?studio=new       the Habit Studio, a new habit
     /habits?edit=<id>        the Habit Studio, editing one

   Links from elsewhere keep working: ?new=1 (with &intent= from the
   goal form) opens the Studio, ?habit=<id> a journey.
   ════════════════════════════════════════════════════════════════ */

type Screen =
  | { kind: "space" }
  | { kind: "journey"; id: string }
  | { kind: "studio"; habit: Habit | null; intent?: string; preset?: HabitPreset | null; connect?: { source: HabitSource; metric: HabitMetric } | null; from: "space" | "journey"; key: number };

interface HistoryState {
  habits: "space" | "journey" | "studio";
  id?: string;
  depth: number;
}

interface SavedNote {
  id: string;
  name: string;
  isNew: boolean;
  status: SaveStatus;
}

const stateOf = (s: Screen, d: number): HistoryState =>
  s.kind === "space" ? { habits: "space", depth: 0 } : s.kind === "journey" ? { habits: "journey", id: s.id, depth: d } : { habits: "studio", id: s.habit?.id ?? "new", depth: d };
const urlOf = (s: Screen) =>
  s.kind === "space" ? "/habits" : s.kind === "journey" ? `/habits?habit=${encodeURIComponent(s.id)}` : s.habit ? `/habits?edit=${encodeURIComponent(s.habit.id)}` : "/habits?studio=new";
const main = () => document.querySelector<HTMLElement>("main");
const HIGHLIGHT_MS = 2600;
let studioKey = 0;

export function RhythmApp() {
  const hydrated = useHasHydrated();
  const params = useSearchParams();
  const { mode, accountId } = useAccount();
  const habits = useChronicle((s) => s.habits);
  const dailyHourTarget = useChronicle((s) => s.profile.dailyHourTarget);
  const toggleHabit = useChronicle((s) => s.toggleHabit);
  const setHabitArchived = useChronicle((s) => s.setHabitArchived);
  const ctx = useHabitContext();
  const toast = useToast();
  const confirm = useConfirm();
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;

  const [screen, setScreenState] = useState<Screen>({ kind: "space" });
  const [highlight, setHighlight] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedNote | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const screenRef = useRef<Screen>(screen);
  const depth = useRef(0);
  const ownPops = useRef(0);
  const studioDirty = useRef(false);
  const started = useRef(false);
  const account = useRef(accountId);
  const spaceScroll = useRef(0);

  const setScreen = useCallback((next: Screen) => {
    screenRef.current = next;
    setScreenState(next);
  }, []);

  /* ── the records, each habit's figures worked out once ─────── */

  const active = useMemo(() => habits.filter(isActiveHabit), [habits]);
  const archived = useMemo(() => habits.filter((h) => h.archived), [habits]);
  const rhythm = useMemo(() => todayRhythm(habits, ctx), [habits, ctx]);
  const fresh = useMemo(() => freshStart(habits, ctx, (h) => statsOf(h, ctx)), [habits, ctx]);
  const byId = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);

  /* ── moving between views ───────────────────────────────────── */

  const push = useCallback(
    (next: Screen) => {
      if (screenRef.current.kind === "space") spaceScroll.current = main()?.scrollTop ?? 0;
      depth.current += 1;
      window.history.pushState(stateOf(next, depth.current), "", urlOf(next));
      setScreen(next);
      requestAnimationFrame(() => main()?.scrollTo({ top: 0 }));
    },
    [setScreen],
  );

  const pop = useCallback((n: number): boolean => {
    const ours = typeof (window.history.state as HistoryState | null)?.habits === "string";
    if (n > 0 && ours && depth.current >= n) {
      ownPops.current += 1;
      window.history.go(-n);
      depth.current -= n;
      return true;
    }
    return false;
  }, []);

  const toSpace = useCallback(
    (restoreScroll = true) => {
      if (!pop(depth.current)) {
        depth.current = 0;
        window.history.replaceState({ habits: "space", depth: 0 } satisfies HistoryState, "", "/habits");
      }
      setScreen({ kind: "space" });
      if (restoreScroll) requestAnimationFrame(() => main()?.scrollTo({ top: spaceScroll.current }));
    },
    [pop, setScreen],
  );

  const toJourney = useCallback(
    (id: string) => {
      if (!pop(1)) window.history.replaceState(stateOf({ kind: "journey", id }, depth.current), "", urlOf({ kind: "journey", id }));
      setScreen({ kind: "journey", id });
    },
    [pop, setScreen],
  );

  const openHabit = useCallback(
    (h: Habit | string) => {
      const id = typeof h === "string" ? h : h.id;
      if (!useChronicle.getState().habits.some((x) => x.id === id)) {
        setNotice("That habit isn't here any more. It may have been deleted.");
        return;
      }
      setSaved(null);
      if (screenRef.current.kind === "journey") {
        window.history.replaceState(stateOf({ kind: "journey", id }, depth.current), "", urlOf({ kind: "journey", id }));
        setScreen({ kind: "journey", id });
        return;
      }
      push({ kind: "journey", id });
    },
    [push, setScreen],
  );

  const newHabit = useCallback(
    (opts: { intent?: string; preset?: HabitPreset | null } = {}) => {
      setSaved(null);
      push({ kind: "studio", habit: null, intent: opts.intent, preset: opts.preset ?? null, from: "space", key: ++studioKey });
    },
    [push],
  );

  const editHabit = useCallback(
    (id: string, connect: { source: HabitSource; metric: HabitMetric } | null = null) => {
      const h = useChronicle.getState().habits.find((x) => x.id === id);
      if (!h) {
        setNotice("That habit isn't here any more. It may have been deleted.");
        return;
      }
      setSaved(null);
      push({ kind: "studio", habit: h, connect, from: screenRef.current.kind === "journey" ? "journey" : "space", key: ++studioKey });
    },
    [push],
  );

  /** The address as the page opens, or as another page links here while it's open. */
  const enter = useCallback(
    (q: URLSearchParams) => {
      const exists = (id: string) => useChronicle.getState().habits.some((h) => h.id === id);
      const habitId = q.get("habit");
      const editId = q.get("edit");
      depth.current = 0;
      window.history.replaceState({ habits: "space", depth: 0 } satisfies HistoryState, "", "/habits");
      setScreen({ kind: "space" });
      if (q.get("new") === "1" || q.get("studio") === "new") {
        const preset = q.get("preset") ? (habitPresets({ dailyHourTarget }).find((p) => p.key === q.get("preset")) ?? null) : null;
        newHabit({ intent: q.get("intent")?.slice(0, 200) || undefined, preset });
      } else if (editId) {
        if (exists(editId)) {
          push({ kind: "journey", id: editId });
          editHabit(editId);
        } else setNotice("That habit isn't here any more. It may have been deleted.");
      } else if (habitId) {
        if (exists(habitId)) push({ kind: "journey", id: habitId });
        else setNotice("That habit isn't here any more. It may have been deleted.");
      }
    },
    [setScreen, newHabit, editHabit, push, dailyHourTarget],
  );

  useEffect(() => {
    if (!hydrated || started.current) return;
    started.current = true;
    enter(new URLSearchParams(window.location.search));
    // Only once, when the records are ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const query = params?.toString() ?? "";
  useEffect(() => {
    if (!hydrated || !started.current) return;
    if (typeof (window.history.state as HistoryState | null)?.habits === "string") return;
    if (!query) return;
    enter(new URLSearchParams(query));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, hydrated]);

  // The browser's back and forward: the view follows the entry. A Studio with unsaved work asks first.
  const leaveRef = useRef<(s: Screen, r: StudioResult) => void>(() => undefined);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (ownPops.current > 0) {
        ownPops.current -= 1;
        return;
      }
      const cur = screenRef.current;
      if (cur.kind === "studio" && studioDirty.current) {
        // Stay, and ask: the entry comes back until the answer is to leave.
        window.history.pushState(stateOf(cur, depth.current), "", urlOf(cur));
        void confirmRef
          .current({
            title: cur.habit ? "Leave without saving your changes?" : "Leave without building this habit?",
            description: cur.habit ? "The habit stays exactly as it was." : "What you've set up here isn't saved.",
            confirmLabel: cur.habit ? "Discard changes" : "Discard habit",
            cancelLabel: "Keep editing",
            tone: "danger",
          })
          .then((ok) => {
            if (!ok) return;
            studioDirty.current = false;
            leaveRef.current(cur, { kind: "left" });
          });
        return;
      }
      const st = e.state as HistoryState | null;
      const now = useChronicle.getState().habits;
      if (st?.habits === "journey" && st.id && now.some((h) => h.id === st.id)) {
        depth.current = st.depth ?? 1;
        setScreen({ kind: "journey", id: st.id });
      } else if (st?.habits === "studio" && st.id && st.id !== "new" && now.some((h) => h.id === st.id)) {
        depth.current = st.depth ?? 1;
        setScreen({ kind: "studio", habit: now.find((h) => h.id === st.id)!, from: "space", key: ++studioKey });
      } else {
        depth.current = 0;
        setScreen({ kind: "space" });
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [setScreen]);

  // Another account: whatever was open belonged to the last one.
  useEffect(() => {
    if (account.current === accountId) return;
    account.current = accountId;
    studioDirty.current = false;
    setSaved(null);
    setHighlight(null);
    depth.current = 0;
    setScreen({ kind: "space" });
  }, [accountId, setScreen]);

  // A habit open in its journey, deleted elsewhere: back to the habits, saying so.
  useEffect(() => {
    if (screen.kind === "journey" && hydrated && started.current && !byId.has(screen.id)) {
      setNotice("That habit was deleted, so it's no longer here.");
      toSpace(false);
    }
  }, [screen, byId, hydrated, toSpace]);

  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlight]);

  // The habit just saved: brought into view, and the keyboard taken to it.
  useEffect(() => {
    if (!highlight || screen.kind !== "space") return;
    const id = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`main [data-habit-id="${CSS.escape(highlight)}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "auto" });
      el.querySelector<HTMLElement>("button[aria-label^='Open habit']")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [highlight, screen.kind]);

  /* ── Finish, and leaving the Studio ─────────────────────────── */

  const leaveStudio = useCallback(
    (s: Screen, r: StudioResult) => {
      if (s.kind !== "studio") return;
      studioDirty.current = false;
      const backTo = s.from === "journey" && s.habit && useChronicle.getState().habits.some((h) => h.id === s.habit!.id) ? s.habit.id : null;
      if (r.kind === "saved") {
        const h = r.outcome.habit;
        setSaved({ id: h.id, name: h.name, isNew: r.outcome.isNew, status: { phase: "saved", at: r.outcome.at, durability: r.outcome.durability } });
        setHighlight(h.id);
        if (backTo && backTo === h.id) {
          toJourney(h.id);
          return;
        }
        toSpace(false);
        return;
      }
      if (backTo) {
        toJourney(backTo);
        return;
      }
      toSpace(true);
    },
    [toJourney, toSpace],
  );
  leaveRef.current = leaveStudio;

  /* ── today's check-in ───────────────────────────────────────── */

  const onToggle = useCallback(
    (t: HabitToday) => {
      const h = t.habit;
      batchAccountWrites(() => toggleHabit(h.id, t.day.date));
      if (mode !== "demo" && didAccountSnapshotWriteFail()) {
        // Not kept by this browser: put it back as it was, and say so.
        toggleHabit(h.id, t.day.date);
        setNotice("Couldn't save that check-in: this browser didn't keep it. Try again.");
      }
    },
    [toggleHabit, mode],
  );

  const restore = useCallback(
    (h: Habit) => {
      setHabitArchived(h.id, false);
      toast({ title: `“${h.name}” restored`, description: "It's back in today's list, with its history.", action: { label: "Undo", onClick: () => setHabitArchived(h.id, true) } });
      setHighlight(h.id);
    },
    [setHabitArchived, toast],
  );

  if (!hydrated) return <Loading />;

  const empty = habits.length === 0;
  const current = screen.kind === "journey" ? byId.get(screen.id) : undefined;

  return (
    <div className={styles.rhythm} data-screen={screen.kind}>
      {screen.kind === "studio" ? (
        <RhythmStudio
          key={screen.key}
          initial={screen.habit}
          preset={screen.preset}
          connect={screen.connect}
          intent={screen.intent}
          backLabel={screen.from === "journey" ? "Back to the habit" : "Back to My Habits"}
          dirtyRef={studioDirty}
          onDone={(r) => leaveStudio(screenRef.current, r)}
        />
      ) : screen.kind === "journey" && current ? (
        <RhythmJourney
          key={current.id}
          habit={current}
          highlight={highlight === current.id}
          onBack={() => toSpace(true)}
          onEdit={() => editHabit(current.id)}
          onLeave={(text) => {
            setNotice(text);
            toSpace(false);
          }}
        />
      ) : (
        <div className={styles.space} data-testid="habits-space">
          <RhythmHero empty={empty} onNew={() => newHabit()} />
          {saved && <SaveNote saved={saved} mode={mode} onDismiss={() => setSaved(null)} onOpen={() => openHabit(saved.id)} />}
          {notice && (
            <p className={styles.notice} role="status" data-testid="habit-notice">
              <span className="min-w-0 flex-1">{notice}</span>
              <button type="button" className={styles.chipClose} onClick={() => setNotice(null)} aria-label="Dismiss">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </p>
          )}
          {empty ? (
            <RhythmFirst onStart={() => newHabit()} onExample={(text) => newHabit({ intent: text })} />
          ) : (
            <>
              {active.length > 0 && <TodayRhythmList rhythm={rhythm} fresh={fresh} today={ctx.today} onOpen={openHabit} onToggle={onToggle} highlight={highlight} />}
              <RhythmCollection
                habits={active}
                archived={archived}
                ctx={ctx}
                onOpen={openHabit}
                onConnect={(h, c) => editHabit(h.id, c)}
                onRestore={restore}
                highlight={highlight}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** After Finish: the habit is saved, and where: this device, then the account once a sync has confirmed it. */
function SaveNote({ saved, mode, onDismiss, onOpen }: { saved: SavedNote; mode: AccountMode; onDismiss: () => void; onOpen: () => void }) {
  const { sync } = useSyncStatus();
  const label = saveLabel(saved.status, { mode, status: sync.status, pending: sync.pending, lastSyncedAt: sync.lastSyncedAt }, "habit");
  return (
    <div className={styles.saveNote} role="status" data-testid="habit-save-note" data-tone={label.tone}>
      <span className={styles.saveNoteIcon} aria-hidden>
        {label.tone === "pending" && label.text === "Saved on this device" ? <CloudOff className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={2.6} />}
      </span>
      <p className="min-w-0 flex-1">
        <span className="font-semibold text-paper">
          “{saved.name}” {saved.isNew ? "is ready." : "is updated."}
        </span>{" "}
        <span className={styles.saveNoteState} data-testid="habit-save-state" title={label.detail}>
          {label.text}
        </span>
      </p>
      <button type="button" className={styles.textButton} onClick={onOpen}>
        Open it
      </button>
      <button type="button" className={styles.chipClose} onClick={onDismiss} aria-label="Dismiss">
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
