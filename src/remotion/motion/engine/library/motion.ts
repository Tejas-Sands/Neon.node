// motion/engine/library/motion.ts — how a library object enters and idles.
// A shared vocabulary every style picks from; a style may restyle a pose
// (its own easing, a glow on the stamp) but never invents a new kind.
//
// Pure functions of (frame, start, duration, salt): no state, no Date.now,
// no Math.random, no CSS animation. A pose is applied by the caller:
// opacity, a CSS transform (poseTransform), a stroke draw-on (draw: the
// visible fraction of the path length) and a left-to-right clip (clip: the
// visible fraction of the width).
import { clamp, hash } from "../rng";

export type Entrance = "draw" | "pop" | "drop" | "slide" | "spin" | "flip" | "wipe" | "flicker" | "stamp" | "rise";
export const ENTRANCES: readonly Entrance[] = ["draw", "pop", "drop", "slide", "spin", "flip", "wipe", "flicker", "stamp", "rise"];

export type Idle = "none" | "bob" | "sway" | "pulse" | "wiggle" | "drift";
export const IDLES: readonly Idle[] = ["none", "bob", "sway", "pulse", "wiggle", "drift"];

/** x and y are fractions of the object's size; rot is in degrees. */
export interface Pose {
  opacity: number;
  x: number;
  y: number;
  scale: number;
  rot: number;
  draw: number;
  clip: number;
}

export const REST: Readonly<Pose> = Object.freeze({ opacity: 1, x: 0, y: 0, scale: 1, rot: 0, draw: 1, clip: 1 });

const rest = (over: Partial<Pose> = {}): Pose => ({ ...REST, ...over });
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Ends exactly at 1 after overshooting it by about 10%. */
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
const sign = (salt: number, k: number) => (hash(salt, k) < 0.5 ? -1 : 1);

/** Flicker: fast 2-frame blinks for 6 frames, then 10-frame steps that end
 * lit before `dur`, so visibility changes at most 3 times in any 30 frames
 * after the first 6. */
function flickerOn(k: number, dur: number, salt: number): boolean {
  if (k < 6) {
    const b = Math.floor(k / 2);
    return b === 1 || (b === 2 && hash(salt, 101) < 0.5);
  }
  const start = 6 + 10 * Math.floor((k - 6) / 10);
  if (start >= dur - 20) return true;
  return hash(salt, 200 + start) < 0.35 + 0.5 * (start / dur);
}

/** The pose of an entrance at frame f; unseen before `at`, REST from at+dur. */
export function enterPose(kind: Entrance, f: number, at: number, dur: number, salt: number): Pose {
  const d = Math.max(1, dur);
  if (f >= at + d) return rest();
  const t = clamp((f - at) / d);
  const before = f < at;
  const fade = before ? 0 : clamp(t * 3);
  const e = easeOut(t);
  switch (kind) {
    case "draw":
      return rest({ draw: before ? 0 : e });
    case "wipe":
      return rest({ clip: before ? 0 : e });
    case "pop":
      return rest({ opacity: fade, scale: easeOutBack(t) });
    case "stamp": {
      // Slams down from 1.6x in the first 45%, then a small settle.
      const s = clamp(t / 0.45);
      const settle = t > 0.45 ? 0.04 * Math.sin((Math.PI * (t - 0.45)) / 0.55) : 0;
      return rest({ opacity: fade, scale: 1.6 - 0.6 * s * s - settle });
    }
    case "drop":
      return rest({ opacity: fade, y: -0.6 * (1 - easeOutBack(t)) });
    case "rise":
      return rest({ opacity: fade, y: 0.4 * (1 - e) });
    case "slide":
      return rest({ opacity: fade, x: sign(salt, 11) * 0.5 * (1 - e) });
    case "spin":
      return rest({ opacity: fade, rot: sign(salt, 13) * 90 * (1 - e) });
    case "flip":
      // A card turning face-on: the width a rotateY projects, applied uniformly.
      return rest({ opacity: fade, scale: Math.sin((e * Math.PI) / 2) });
    case "flicker":
      return rest({ opacity: before ? 0 : flickerOn(Math.floor(f - at), d, salt) ? 1 : 0 });
  }
}

/** REST plus a small loop from `since` (amplitude eases in over 12 frames). */
export function idlePose(kind: Idle, f: number, since: number, salt: number): Pose {
  if (kind === "none" || f < since) return rest();
  const k = f - since;
  const amp = clamp(k / 12);
  const period = 50 + Math.floor(hash(salt, 21) * 40);
  const wave = (p: number) => amp * Math.sin((2 * Math.PI * k) / p);
  switch (kind) {
    case "bob":
      return rest({ y: -0.022 * wave(period) });
    case "sway":
      return rest({ rot: 2.4 * wave(period) });
    case "pulse":
      return rest({ scale: 1 + 0.022 * wave(period) });
    case "wiggle":
      return rest({ rot: 1.6 * wave(period / 4) });
    case "drift":
      return rest({ x: 0.032 * wave(period * 2), y: 0.012 * wave(period * 1.5) });
  }
}

/** Enter, then idle from at+dur. */
export function objectPose(enter: Entrance, idle: Idle, f: number, at: number, dur: number, salt: number): Pose {
  const d = Math.max(1, dur);
  return f < at + d ? enterPose(enter, f, at, d, salt) : idlePose(idle, f, at + d, salt);
}

const num = (v: number) => Number(v.toFixed(3));

/** CSS transform for a pose of an object `size` px wide; "none" at rest. */
export function poseTransform(p: Pose, size: number): string {
  const parts: string[] = [];
  if (p.x || p.y) parts.push(`translate(${num(p.x * size)}px, ${num(p.y * size)}px)`);
  if (p.rot) parts.push(`rotate(${num(p.rot)}deg)`);
  if (p.scale !== 1) parts.push(`scale(${num(p.scale)})`);
  return parts.length ? parts.join(" ") : "none";
}
