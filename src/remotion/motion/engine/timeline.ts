// motion/engine/timeline.ts — frame math shared by every style. Everything
// here is a pure function of the frame: no CSS animation, no state.
import { Easing, interpolate } from "remotion";

export const EASE = {
  /** Hard ease-out: fast start, long settle. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Softer ease-out. */
  decel: Easing.bezier(0.22, 1, 0.36, 1),
  in: Easing.bezier(0.5, 0, 0.75, 0),
  inOut: Easing.bezier(0.4, 0, 0.2, 1),
  /** Ease-out with overshoot. */
  back: Easing.bezier(0.34, 1.56, 0.64, 1),
  linear: (x: number) => x,
} as const;

/** 0 -> 1 between frames a and b, clamped. */
export const prog = (f: number, a: number, b: number, ease: (x: number) => number = EASE.out) =>
  interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

/** Decay envelope after the most recent hit. */
export const hitEnv = (f: number, hits: number[], k = 0.16) => {
  let best = Infinity;
  for (const h of hits) if (f >= h) best = Math.min(best, f - h);
  return best === Infinity ? 0 : Math.exp(-best * k);
};

/** Scene start frames; length durs.length + 1, the last entry is the total. */
export function buildStarts(durs: number[]): number[] {
  const s = [0];
  for (const d of durs) s.push(s[s.length - 1] + d);
  return s;
}

/** Index of the scene on screen at frame f (clamped to the last scene). */
export function activeIndex(starts: number[], f: number): number {
  const n = starts.length - 1;
  for (let i = 0; i < n; i++) if (f < starts[i + 1]) return i;
  return Math.max(0, n - 1);
}

/** Hold a value on "twos"/"threes": the frame snapped down to a step. */
export const stepped = (f: number, step: number) => Math.floor(f / step) * step;
