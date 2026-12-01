"use client";

import { useEditedSection, type SectionValues } from "@/lib/entry-edit-outline";
import styles from "./entry-edit-outline.module.css";

/**
 * Follow draft edits and ignore new sessions and hidden panels. Which
 * section was just edited is decided in lib/entry-edit-outline.ts, shared
 * with the native app; this turns it into the outline's classes.
 */
export function useEntryEditOutline(sections: SectionValues, session: unknown, enabled = true) {
  const active = useEditedSection(sections, session, enabled);
  return (key: string, compact = false) => key === active
    ? compact ? `${styles.editing} ${styles.compact}` : styles.editing
    : undefined;
}
