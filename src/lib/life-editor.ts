/* ════════════════════════════════════════════════════════════════
   A DAY'S LIFE DASHBOARD READINGS AS A DRAFT
   What the web's life forms (components/life/life-form.tsx re-exports it)
   and the native Daily Capture edit: the readings as typed, what is saved
   for the day, and whether they differ. Nothing is saved until the caller
   saves `entry`.
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { ISODate, LifeEntry } from "./types";
import { useChronicle } from "./store";
import { draftFromEntry, draftsDiffer, entryFromDraft, type LifeDraft, type LifeDraftErrors } from "./life-entry";
import { toISODate } from "./utils";

export interface LifeEditor {
  draft: LifeDraft;
  setDraft: Dispatch<SetStateAction<LifeDraft>>;
  /** What's saved for the draft's day, as a draft. */
  base: LifeDraft;
  touched: boolean;
  setTouched: (v: boolean) => void;
  /** Opens a day: what's saved for it, or `restore` (an unsaved draft kept from before). */
  load: (day: ISODate, restore?: LifeDraft) => void;
  dirty: boolean;
  entry: LifeEntry | null;
  errors: LifeDraftErrors;
  valid: boolean;
  /** The saved record for the draft's day. */
  saved?: LifeEntry;
}

/** A draft of one day's Life Dashboard readings. Nothing is saved until the caller saves `entry`. */
export function useLifeEditor(date: ISODate): LifeEditor {
  const lifeLog = useChronicle((s) => s.lifeLog);
  const [draft, setDraft] = useState<LifeDraft>(() => draftFromEntry(date, lifeLog.find((l) => l.date === date)));
  const [base, setBase] = useState<LifeDraft>(draft);
  const [touched, setTouched] = useState(false);
  const saved = lifeLog.find((l) => l.date === draft.date);

  const load = useCallback((day: ISODate, restore?: LifeDraft) => {
    const fresh = draftFromEntry(day, useChronicle.getState().lifeLog.find((l) => l.date === day));
    setDraft(restore && restore.date === day ? restore : fresh);
    setBase(fresh);
    setTouched(false);
  }, []);

  const dirty = draftsDiffer(draft, base);
  const { entry, errors } = useMemo(() => entryFromDraft(draft, toISODate(new Date()), saved), [draft, saved]);
  const valid = Object.keys(errors).length === 0;
  return useMemo(
    () => ({ draft, setDraft, base, touched, setTouched, load, dirty, entry, errors, valid, saved }),
    [draft, base, touched, load, dirty, entry, errors, valid, saved],
  );
}

