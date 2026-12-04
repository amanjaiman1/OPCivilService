import timeline from "./timeline-focus.json";

/** The Focus Edition's timeline (timeline-focus.json): sections, narration and cues in the edition's own time. */
export const FTL = timeline;
export const FCUE = timeline.cues as Record<string, number>;
export const fsection = (id: string) => {
  const s = timeline.sections.find((x) => x.id === id);
  if (!s) throw new Error(`no section ${id}`);
  return s as { id: string; name: string; from: number; to: number; offset?: number };
};
