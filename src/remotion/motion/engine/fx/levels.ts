// engine/fx/levels.ts — pure helpers for the voice level (no React, no
// Remotion), so Node scripts can test them.

/** Trailing mean over `window` samples, each sample clamped to [0, 1] first.
 * Same length as the input; sample i averages samples max(0, i-window+1)..i. */
export function smoothLevels(raw: readonly number[], window = 3): number[] {
  const w = Math.max(1, Math.floor(window));
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < raw.length; i++) {
    sum += Math.min(1, Math.max(0, raw[i]));
    if (i >= w) sum -= Math.min(1, Math.max(0, raw[i - w]));
    out.push(sum / Math.min(i + 1, w));
  }
  return out;
}
