/* ════════════════════════════════════════════════════════════════
   WHICH PART OF A FORM WAS JUST EDITED
   The web's entry forms (components/ui/entry-edit-outline.ts) and the
   native Daily Capture outline the section a person has just changed, for
   a moment after each change. This decides which section that is; each
   platform draws the outline.
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from "react";

/** Each section's values, compared one by one between renders. */
export type SectionValues = Record<string, readonly unknown[]>;

/** How long the outline stays after the last change. */
export const EDIT_OUTLINE_MS = 1750;

/**
 * The section whose values changed last, for `EDIT_OUTLINE_MS` after the
 * change, or null. A new session (another day or entry) and a hidden panel
 * (`enabled` false) show none, so loading a day never outlines anything.
 */
export function useEditedSection(sections: SectionValues, session: unknown, enabled = true): string | null {
  const previous = useRef<{ sections: SectionValues; session: unknown; enabled: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { sections, session, enabled };
    if (!enabled || !before?.enabled || !Object.is(before.session, session)) {
      clearTimeout(timer.current);
      setActive(null);
      return;
    }

    const changed = Object.keys(sections).find((key) => {
      const oldValues = before.sections[key];
      const newValues = sections[key];
      return oldValues && (oldValues.length !== newValues.length ||
        newValues.some((value, index) => !Object.is(value, oldValues[index])));
    });
    if (!changed) return;

    setActive(changed);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setActive(null), EDIT_OUTLINE_MS);
  }, [sections, session, enabled]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return enabled ? active : null;
}
