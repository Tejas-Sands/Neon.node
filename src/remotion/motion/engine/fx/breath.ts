// engine/fx/breath.ts — how swollen a word is while it is spoken (pure).
import { clamp } from "../rng";
import type { Word } from "../types";

const RISE = 4;
const FALL = 6;

/** 0 -> 1 over the word's first 4 frames, 1 until its end, 1 -> 0 over the
 * 6 frames after. t and the word's times are seconds. */
export function breathAt(t: number, word: Word, fps = 30): number {
  const rise = clamp((t - word.start) / (RISE / fps));
  const fall = t <= word.end ? 1 : clamp(1 - (t - word.end) / (FALL / fps));
  return Math.min(rise, fall);
}
