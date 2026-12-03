import type { SpeechRegion } from "./vad";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — cutting a recording into recogniser windows
   Whisper hears 30 seconds at a time. A longer recording is cut into
   windows of at most `maxWindow` samples, at the quietest pause near
   each limit. Where there is no pause (someone talking without a
   breath), the cut overlaps the previous window by `overlap` samples so
   no word is lost at the boundary; merge.ts removes the words heard
   twice. Every window keeps its position in the recording, which is
   where a segment's timestamps come from.
   ════════════════════════════════════════════════════════════════ */

export interface AudioWindow {
  index: number;
  /** Sample offsets in the recording [start, end). */
  start: number;
  end: number;
  /** Samples shared with the previous window (0 when cut at a pause). */
  overlap: number;
}

export interface PlanOptions {
  maxWindow?: number;
  /** Search this far back from the limit for a pause. */
  searchBack?: number;
  overlap?: number;
  /** Silence at the start and end of the recording is skipped. */
  trim?: boolean;
  padding?: number;
}

/** Windows covering the speech in a recording of `length` samples. */
export function planWindows(length: number, regions: readonly SpeechRegion[], opts: PlanOptions = {}): AudioWindow[] {
  const sr = 16000;
  const maxWindow = opts.maxWindow ?? 30 * sr;
  const searchBack = opts.searchBack ?? 8 * sr;
  const overlap = opts.overlap ?? 1 * sr;
  const padding = opts.padding ?? Math.round(0.25 * sr);
  if (length <= 0) return [];
  let from = 0;
  let to = length;
  if ((opts.trim ?? true) && regions.length) {
    from = Math.max(0, regions[0].start - padding);
    to = Math.min(length, regions[regions.length - 1].end + padding);
  }
  const windows: AudioWindow[] = [];
  let start = from;
  let shared = 0;
  while (start < to) {
    if (to - start <= maxWindow) {
      windows.push({ index: windows.length, start, end: to, overlap: shared });
      break;
    }
    const limit = start + maxWindow;
    // The longest gap between speech regions that ends before the limit.
    let cut = -1;
    let bestGap = 0;
    for (let i = 0; i + 1 < regions.length; i++) {
      const gapStart = regions[i].end;
      const gapEnd = regions[i + 1].start;
      const mid = Math.floor((gapStart + gapEnd) / 2);
      if (mid <= start || mid > limit || mid < limit - searchBack) continue;
      if (gapEnd - gapStart > bestGap) {
        bestGap = gapEnd - gapStart;
        cut = mid;
      }
    }
    if (cut > start) {
      windows.push({ index: windows.length, start, end: cut, overlap: shared });
      start = cut;
      shared = 0;
    } else {
      windows.push({ index: windows.length, start, end: limit, overlap: shared });
      start = limit - overlap;
      shared = overlap;
    }
  }
  return windows;
}

export const samplesToMs = (samples: number, sampleRate = 16000) => Math.round((samples / sampleRate) * 1000);
