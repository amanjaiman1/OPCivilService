/*
 * Development only: the demo's sample account, the same made-up data the
 * web's demo and its reference screenshots use, on the references' clock,
 * so native screens can be compared with docs/mobile-revised/evidence/web/
 * number for number. Never used for a real account.
 */
import { buildSampleChronicle, type SampleChronicle } from "@/lib/demo/sample-chronicle";
import { toISODate } from "@/lib/utils";

/** 1 December 2026, the references' date. 10:00 UTC is that day from UTC-10 to UTC+13. */
export const PREVIEW_NOW = new Date("2026-12-01T10:00:00Z");
export const PREVIEW_TODAY = toISODate(PREVIEW_NOW);

let sample: SampleChronicle | null = null;

export function previewSample(): SampleChronicle {
  sample ??= buildSampleChronicle(PREVIEW_NOW);
  return sample;
}
