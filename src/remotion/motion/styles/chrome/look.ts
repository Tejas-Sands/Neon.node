// ============================================================================
// styles/chrome/look.ts — seed -> look for the Chrome style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        liquid-metal type in a dark photo studio: display type and
//                numbers are polished metal (a CSS gradient that reflects a
//                bright sky, a dark horizon and a bright floor, with a bevel
//                edge underneath), standing in a soft spotlight; small
//                four-point star glints catch on the metal.
//   Ground       a dark radial studio (graphite, midnight, plum, petrol or
//                smoke by seed) with a spot of light on the floor.
//   Easing       cubic-bezier(0.16, 1, 0.3, 1): a fast arrival that glides to
//                rest. Smooth (never on twos).
//   Base unit    10 frames. Stagger 3 frames.
//   Transitions  a chrome wipe: a slanted polished bar crosses the frame
//                and the next scene is behind it. (No window reveal: its
//                letter windows open onto the same dark studio and read as
//                a jumble, not as windows.)
//   Signature    a light sweep across the metal after it lands; glints (at
//                most three a second, each a small star, never full-frame);
//                the reflection's horizon slides into place as type arrives.
//   Captions     a chrome bar: light polished metal, dark type; the spoken
//                word in the deep accent.
//   Hold         once arrived, a scene rests; only a late second sweep.
//
// Distinct from Instrument: no HUD (no grids, brackets, rulers, scanlines or
// readouts). Distinct from Glass: no frosted panels. Distinct from Neon: no
// tubes, glow or wall.
//
// Determinism: own RNG stream (STREAM.chrome). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data only.
// ============================================================================
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";
import { mix } from "../../engine/color";

/** Dark type on a metal plate. */
export const INK = "#11141b";
/** Copy on the studio. */
export const COPY = "#dfe4ec";

export interface Studio {
  name: string;
  /** Spotlit centre, and the dark edge. */
  center: string;
  edge: string;
}

export const STUDIOS: Studio[] = [
  { name: "graphite", center: "#232731", edge: "#07080b" },
  { name: "midnight", center: "#1a2036", edge: "#05060c" },
  { name: "plum", center: "#2a1b30", edge: "#08050a" },
  { name: "petrol", center: "#13272a", edge: "#040809" },
  { name: "smoke", center: "#262626", edge: "#080808" },
];

/** A metal: the six stops of the reflection (sky, upper, horizon, floor
 * line, lower, rim), the bevel under the type, and the two stops of a
 * polished plate (pills, coins, the caption bar). */
export interface Metal {
  name: string;
  stops: [string, string, string, string, string, string];
  bevel: string;
  plate: [string, string];
}

export const METALS: Metal[] = [
  { name: "silver", stops: ["#ffffff", "#c9d1dc", "#8a95a3", "#f3f6f9", "#aeb8c4", "#e9eef3"], bevel: "#3b424d", plate: ["#f4f6f9", "#c4ccd6"] },
  { name: "gold", stops: ["#fff6d8", "#f0c66a", "#bd9349", "#fff0b8", "#d9a441", "#fbe3a0"], bevel: "#4a3412", plate: ["#fff4d6", "#e8c47a"] },
  { name: "rose", stops: ["#fff0f3", "#f2b8c6", "#c08a97", "#ffe6ec", "#d895a8", "#fcd7e0"], bevel: "#4a2731", plate: ["#ffeef2", "#ecbccb"] },
  { name: "ice", stops: ["#f4fbff", "#b9dcf2", "#7799b2", "#eaf7ff", "#9cc4de", "#dff1fc"], bevel: "#243846", plate: ["#f0f9ff", "#bcdcf0"] },
  { name: "holo", stops: ["#fdf3ff", "#c8b6ff", "#8fa9cf", "#e9fff6", "#ffb8e1", "#d4f2ff"], bevel: "#33304a", plate: ["#fbf2ff", "#cfe6ff"] },
];

/** The accent (meters, the leader, lit beads) and its deep shade (the
 * spoken word on the chrome bar). */
export interface Accent {
  name: string;
  hex: string;
  deep: string;
}

export const ACCENTS: Accent[] = [
  { name: "blue", hex: "#3d8bff", deep: "#163fae" },
  { name: "magenta", hex: "#ff4fd8", deep: "#9a1278" },
  { name: "lime", hex: "#b6ff3b", deep: "#355e00" },
  { name: "amber", hex: "#ffb02e", deep: "#7f4300" },
];

// ---------------------------------------------------------------------------
// Type pairings: a wide display face for the metal over Syne copy, and a
// plain sans for the small labels on plates (Syne-800 caps read S as 8 at
// label sizes). All passed the font proof.
// ---------------------------------------------------------------------------
export interface ChromePairing {
  name: string;
  display: FaceKey;
  num: FaceKey;
  copy: FaceKey;
  /** Labels on plates. */
  label: FaceKey;
  /** Display line-height. */
  lh: number;
  /** Display tracking, em. */
  track: number;
}

export const PAIRINGS: ChromePairing[] = [
  { name: "unbounded", display: "Unbounded-900", num: "Unbounded-900", copy: "Syne-600", label: "Outfit-700", lh: 1.08, track: -0.01 },
  { name: "syne", display: "Syne-800", num: "Unbounded-900", copy: "Syne-600", label: "Sora-700", lh: 1.0, track: -0.01 },
  { name: "krona", display: "KronaOne-400", num: "KronaOne-400", copy: "Syne-600", label: "Michroma-400", lh: 1.1, track: 0 },
];

export interface ChromeLook {
  studio: Studio;
  metal: Metal;
  accent: Accent;
  pairing: ChromePairing;
  /** Angle of the light sweeps and of the cut's metal bar, deg. */
  sweep: number;
  /** Which way the cut's bar crosses the frame. */
  side: 1 | -1;
  /** Glints per scene (1..3). */
  glints: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene choices. */
  kindSalt: number;
}

export function deriveLook(seed: number): ChromeLook {
  const rng = lookRng(seed, STREAM.chrome);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rStudio = rng();
  const rMetal = rng();
  const rAccent = rng();
  const rPair = rng();
  const rSweep = rng();
  const rSide = rng();
  const rGlints = rng();
  const rScale = rng();
  const rSalt = rng();
  return {
    studio: pickOf(STUDIOS, rStudio),
    metal: pickOf(METALS, rMetal),
    accent: pickOf(ACCENTS, rAccent),
    pairing: pickOf(PAIRINGS, rPair),
    sweep: 100 + Math.round(rSweep * 30),
    side: rSide < 0.5 ? 1 : -1,
    glints: 1 + Math.floor(rGlints * 3),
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

/** The lightest tone of a big move's machined backdrop (moves.tsx). */
export const darkMetal = (look: ChromeLook) => mix(look.studio.center, look.metal.stops[2], 0.12);

/** Text/background pairs this style paints. The studio is measured at its
 * spotlit centre (its lightest point). */
export const contrastPairs = (look: ChromeLook): ContrastPair[] => [
  { fg: COPY, bg: look.studio.center, min: 7, what: "copy on the studio" },
  { fg: look.metal.stops[2], bg: look.studio.center, min: 4.5, what: "the metal's darkest reflection on the studio (display type, numbers)" },
  { fg: INK, bg: look.metal.plate[1], min: 7, what: "dark type on a metal plate (labels, letters, the caption bar)" },
  { fg: INK, bg: look.metal.stops[2], min: 4.5, what: "dark type on a metal coin's darkest band (icons, the reveal mark)" },
  { fg: look.accent.deep, bg: look.metal.plate[1], min: 4.5, what: "the spoken word on the chrome bar" },
  { fg: look.metal.stops[2], bg: darkMetal(look), min: 3, what: "the metal's darkest reflection on a machined backdrop (giant type)" },
  { fg: look.accent.hex, bg: darkMetal(look), min: 3, what: "giant accent type on a machined backdrop" },
];
