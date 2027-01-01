// motion/engine/rng.ts — deterministic helpers shared by the engine and every
// style. No state, no Math.random(), no Date.now().
import { makeRng } from "../../MyComp/looks";

export { makeRng };

/** Stable pseudo-random in [0,1) for (a, b) — frame-safe, no state. */
export const hash = (a: number, b = 0): number =>
  makeRng(((Math.imul(a + 1, 2654435761) ^ Math.imul(b + 7, 40503)) >>> 0) || 1)();

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** One look stream per style: `seed ^ STREAM[id]`. Fixed draw lists,
 * append-only forever. Must stay distinct from every stream in
 * src/remotion/MyComp (see scripts/check-motion.ts "styles"). */
export const STREAM = {
  instrument: 0x1b873593,
  blueprint: 0x2c1b3c6d,
  paper: 0x297a2d39,
  poster: 0x165667b1,
  terminal: 0x85ebca77,
  glass: 0xc2b2ae3d,
  neon: 0x428a2f98,
  sketch: 0x71374491,
  transit: 0xb5c0fbcf,
  isometric: 0xe9b5dba5,
  dither: 0x3956c25b,
  brutal: 0x59f111f1,
  comic: 0x923f82a4,
  riso: 0xab1c5ed5,
  chrome: 0xd807aa98,
  studio: 0x12835b01,
  tiles: 0x243185be,
  liquid: 0x550c7dc3,
  papercut: 0x72be5d74,
  deco: 0x80deb1fe,
  desktop: 0x9bdc06a7,
} as const;

/** Seeded generator for a style's look. */
export const lookRng = (seed: number, stream: number) => makeRng((((seed >>> 0) ^ stream) >>> 0) || 1);

/** Index pick that can never run off the end. */
export const pickOf = <T,>(arr: readonly T[], r: number): T => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
