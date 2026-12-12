// ============================================================================
// styles/isometric/look.ts — seed -> look for the Isometric style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        an isometric tabletop: a floor with an iso grid (lines at
//                +/-30 degrees), toy blocks on it. Data are blocks: values
//                are towers, lists are cubes, cards are slabs. Type is never
//                projected (legibility first): it stands upright, extruded
//                along the iso axis like a toy letter.
//   Ground       a soft pastel floor, or a bold flat one, by seed.
//   Easing       cubic-bezier(0.34, 1.56, 0.64, 1): a toy bounce, small.
//                The camera's pan is a plain in-out (a bounce there would
//                shake the whole frame).
//   Base unit    10 frames. Stagger 3 frames.
//   Transitions  the camera pans along an iso axis to the next patch of the
//                floor (the grid slides with it); blocks drop in from above.
//   Signature    towers rise, tiles flip, extruded numerals and headlines.
//   Hold         once landed, a scene rests.
//
// Determinism: own RNG stream (STREAM.isometric). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data and colour math only.
// ============================================================================
import { contrastRatio, mix } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface Floor {
  name: string;
  bold: boolean;
  bg: string;
  ink: string;
  soft: string;
}

const INK = "#1b1d2a";
const SOFT = "#363a4a";

export const FLOORS: Floor[] = [
  { name: "mint", bold: false, bg: "#dcf2e6", ink: INK, soft: SOFT },
  { name: "lilac", bold: false, bg: "#e7e0f7", ink: INK, soft: SOFT },
  { name: "peach", bold: false, bg: "#fde3d4", ink: INK, soft: SOFT },
  { name: "sky", bold: false, bg: "#d9eafb", ink: INK, soft: SOFT },
  { name: "butter", bold: false, bg: "#fbf0c9", ink: INK, soft: SOFT },
  { name: "cobalt", bold: true, bg: "#2236a6", ink: "#ffffff", soft: "#eef0f8" },
  { name: "teal", bold: true, bg: "#0b4f4c", ink: "#ffffff", soft: "#eef0f8" },
  { name: "plum", bold: true, bg: "#4b2468", ink: "#ffffff", soft: "#eef0f8" },
];

/** Plates (cards, captions, the call to action): white, ink on it. */
export const PLATE = "#ffffff";
export const PLATE_INK = INK;
export const PLATE_SOFT = SOFT;
/** Text on a toy block's top face is always the dark ink. */
export const TOY_INK = INK;

/** Toy sets: three block colours (their top faces); sides are darker. */
export const TOYS: { name: string; c: [string, string, string] }[] = [
  { name: "primary", c: ["#ff9f80", "#ffd54f", "#7fb0ff"] },
  { name: "candy", c: ["#ffadc9", "#8fe0c8", "#c3a8ff"] },
  { name: "citrus", c: ["#ffb44c", "#7fd9cf", "#ff8f8f"] },
  { name: "garden", c: ["#9ed98a", "#ffd977", "#8ec5ff"] },
  { name: "sunset", c: ["#ff9e7a", "#ffc4e0", "#ffe08a"] },
];

/** The non-leading towers. */
export const NEUTRAL_TOY = "#cfd3de";

// ---------------------------------------------------------------------------
// Type pairings: a chunky display face and a rounded copy face.
// All passed the font proof (dev/entry-fontproof.tsx).
// ---------------------------------------------------------------------------
export interface IsoPairing {
  name: string;
  display: FaceKey;
  label: FaceKey;
  /** Display letter-spacing, em. */
  track: number;
  /** Display line-height. */
  lh: number;
  /** Copy line-height. */
  copyLh: number;
}

export const PAIRINGS: IsoPairing[] = [
  { name: "archivo", display: "ArchivoBlack-400", label: "Lexend-500", track: 0, lh: 1.08, copyLh: 1.26 },
  { name: "fredoka", display: "Fredoka-700", label: "Fredoka-500", track: 0.005, lh: 1.04, copyLh: 1.22 },
  { name: "rubik", display: "Rubik-800", label: "Rubik-500", track: -0.005, lh: 1.06, copyLh: 1.24 },
  { name: "lexend", display: "Lexend-800", label: "Lexend-400", track: -0.01, lh: 1.08, copyLh: 1.26 },
];

/** Which way extrusions and shadows fall: down-right or down-left. */
export type Side = 1 | -1;
/** The hook's base: a slab under the headline, a cube stack beside the
 * kicker, or bare. */
export type HookBase = "slab" | "stack" | "none";

export interface IsoLook {
  floor: Floor;
  toys: [string, string, string];
  pairing: IsoPairing;
  /** Extrusion depth of display type, px (8..14). */
  depth: number;
  /** Direction extrusions fall. */
  side: Side;
  hookBase: HookBase;
  /** Iso grid pitch, px (64..96). */
  grid: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Pans: 0 = always the same way, 1 = zig-zag, 2 = by scene. */
  pans: number;
}

export function deriveLook(seed: number): IsoLook {
  const rng = lookRng(seed, STREAM.isometric);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rFloor = rng();
  const rToys = rng();
  const rRot = rng();
  const rPair = rng();
  const rDepth = rng();
  const rSide = rng();
  const rBase = rng();
  const rGrid = rng();
  const rScale = rng();
  const rSalt = rng();
  const rPans = rng();
  const set = pickOf(TOYS, rToys).c;
  const rot = Math.floor(rRot * 3) % 3;
  return {
    floor: pickOf(FLOORS, rFloor),
    toys: [set[rot], set[(rot + 1) % 3], set[(rot + 2) % 3]],
    pairing: pickOf(PAIRINGS, rPair),
    depth: Math.round(8 + rDepth * 6),
    side: rSide < 0.5 ? 1 : -1,
    hookBase: pickOf<HookBase>(["slab", "stack", "none"], rBase),
    grid: Math.round(64 + rGrid * 32),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    pans: Math.floor(rPans * 3) % 3,
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

/** Shades of a block colour: top (as given), left and right faces. */
export const shadeOf = (c: string, face: "top" | "left" | "right") => (face === "top" ? c : mix(c, "#1b1d2a", face === "left" ? 0.16 : 0.32));

/** The iso grid's lines: a pastel floor nudged toward its ink, a bold floor
 * darkened (so light type on a line keeps its contrast). */
export const GRID_K = 0.07;
export const gridInk = (f: Floor) => mix(f.bg, f.bold ? "#000000" : f.ink, f.bold ? GRID_K * 2.4 : GRID_K);

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: IsoLook): ContrastPair[] => {
  const f = look.floor;
  const out: ContrastPair[] = [
    { fg: f.ink, bg: f.bg, min: 7, what: "ink on floor" },
    { fg: f.soft, bg: f.bg, min: 7, what: "soft copy on floor" },
    { fg: f.ink, bg: gridInk(f), min: 7, what: "ink on a grid line" },
    { fg: f.soft, bg: gridInk(f), min: 7, what: "soft copy on a grid line" },
    { fg: PLATE_INK, bg: PLATE, min: 7, what: "ink on a plate" },
    { fg: PLATE_SOFT, bg: PLATE, min: 7, what: "soft copy on a plate" },
  ];
  look.toys.forEach((t, i) => out.push({ fg: TOY_INK, bg: t, min: 7, what: `ink on toy block ${i + 1}` }));
  return out;
};

/** Contrast of a pair, exported for palette tuning. */
export const ratioOf = (pair: ContrastPair) => contrastRatio(pair.fg, pair.bg);
