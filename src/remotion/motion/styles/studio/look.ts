// ============================================================================
// styles/studio/look.ts — seed -> look for the Studio style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        solid 3D on a studio floor: extruded numerals, coins,
//                plinths, buttons and toy primitives in matte clay plastic,
//                lit like a product shot (three.js through @remotion/three,
//                orthographic so HTML type lines up with it exactly); the
//                words are crisp HTML type beside them.
//   Ground       a soft light cyclorama (paper, sky, sage, blush or sand by
//                seed), brightest behind the content and falling to the
//                floor.
//   Easing       cubic-bezier(0.22, 1, 0.36, 1) for arrivals; the camera
//                moves in-out (cubic-bezier(0.65, 0, 0.35, 1)).
//   Base unit    14 frames. Stagger 4 frames.
//   Transitions  a camera move: the outgoing set swings away (orbits by the
//                look's side and pulls back) while the incoming set swings
//                in from the other side and settles.
//   Signature    extruded numerals and objects tumble into place: they drop
//                onto the floor turning, and land square to the camera with
//                a soft contact shadow.
//   Captions     a frosted plate: near-white, dark type; the spoken word in
//                the deep set colour.
//   Hold         once landed, the set rests (a slow turntable drift of a
//                few degrees).
//
// Distinct from all: the only style with real 3D. No HUD, no paper, no ink.
//
// Determinism: own RNG stream (STREAM.studio). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data only.
// ============================================================================
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

/** Type on the cyclorama and on plates. */
export const INK = "#16171d";
/** The frosted plate (labels, captions, letters). */
export const PLATE = "#fbfbfc";

export interface Cyc {
  name: string;
  /** The light behind the content, and the floor's tone. */
  top: string;
  floor: string;
}

export const CYCS: Cyc[] = [
  { name: "paper", top: "#f4f2ed", floor: "#dcd7cc" },
  { name: "sky", top: "#eef3f9", floor: "#cfd9e6" },
  { name: "sage", top: "#eff3ec", floor: "#d2dccb" },
  { name: "blush", top: "#f8efec", floor: "#e5d3cd" },
  { name: "sand", top: "#f6efe3", floor: "#e0d1b9" },
];

/** A set of clay colours: `deep` is the hero colour (numerals, the leader,
 * the spoken word), `a` and `b` are toy colours for objects, `clay` the
 * neutral (plinths, the other bars). */
export interface ClaySet {
  name: string;
  deep: string;
  a: string;
  b: string;
  clay: string;
}

export const SETS: ClaySet[] = [
  { name: "cobalt", deep: "#2346d8", a: "#ff7a59", b: "#ffd04a", clay: "#c9ccd6" },
  { name: "violet", deep: "#5a32d6", a: "#45d19c", b: "#ff8fc0", clay: "#cdc9d8" },
  { name: "teal", deep: "#0a5c57", a: "#ff9a3c", b: "#8fb8ff", clay: "#c7d1cf" },
  { name: "crimson", deep: "#a8201f", a: "#3b6cff", b: "#ffcf5a", clay: "#d6cccb" },
  { name: "forest", deep: "#24613a", a: "#ff6f61", b: "#f2c94c", clay: "#cdd3c9" },
];

export interface StudioPairing {
  name: string;
  display: FaceKey;
  copy: FaceKey;
  label: FaceKey;
  lh: number;
  track: number;
}

/** The 3D numerals are always Unbounded 900 (typeface-unbounded-900.json). */
export const PAIRINGS: StudioPairing[] = [
  { name: "unbounded", display: "Unbounded-900", copy: "Outfit-400", label: "Outfit-700", lh: 1.08, track: -0.01 },
  { name: "outfit", display: "Outfit-700", copy: "Outfit-400", label: "Outfit-700", lh: 1.02, track: -0.02 },
  { name: "sora", display: "Sora-700", copy: "Sora-400", label: "Sora-700", lh: 1.06, track: -0.02 },
];

export interface StudioLook {
  cyc: Cyc;
  set: ClaySet;
  pairing: StudioPairing;
  /** Which way the camera orbits on a cut. */
  side: 1 | -1;
  /** The objects' resting turn toward the camera, rad (shows the
   * extrusion's side). */
  yaw: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene choices. */
  kindSalt: number;
}

export function deriveLook(seed: number): StudioLook {
  const rng = lookRng(seed, STREAM.studio);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rCyc = rng();
  const rSet = rng();
  const rPair = rng();
  const rSide = rng();
  const rYaw = rng();
  const rScale = rng();
  const rSalt = rng();
  const side: 1 | -1 = rSide < 0.5 ? 1 : -1;
  return {
    cyc: pickOf(CYCS, rCyc),
    set: pickOf(SETS, rSet),
    pairing: pickOf(PAIRINGS, rPair),
    side,
    yaw: side * (0.22 + rYaw * 0.14),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

/** Text/background pairs this style paints. The cyclorama is measured at
 * its floor (its darkest point behind type); 3D numerals at their deep
 * colour (the lit front face is held near it). */
export const contrastPairs = (look: StudioLook): ContrastPair[] => [
  { fg: INK, bg: look.cyc.floor, min: 7, what: "type on the cyclorama" },
  { fg: INK, bg: PLATE, min: 7, what: "type on a frosted plate" },
  { fg: look.set.deep, bg: look.cyc.floor, min: 4.5, what: "deep set colour on the cyclorama (3D numerals, the leader)" },
  { fg: look.set.deep, bg: PLATE, min: 4.5, what: "the spoken word on the frosted plate" },
  { fg: PLATE, bg: look.set.deep, min: 4.5, what: "plate-white type on the deep colour (the button)" },
];
