// ============================================================================
// styles/riso/look.ts — seed -> look for the Riso style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        a risograph print: two fluorescent inks and a near-black key
//                ink on paper stock. Every ink is its own plate, printed with
//                multiply, so where the two bright inks overlap they make a
//                third colour. Flat geometric shapes (bands, discs, half
//                discs), heavy poster type, and grain everywhere.
//   Ground       the paper stock (cream, white, blush, grey or buff by seed),
//                with a static grain tile; the ink speckles where it dropped
//                out.
//   Easing       cubic-bezier(0.4, 0, 0.2, 1), always on twos (a pose holds
//                for two frames).
//   Base unit    12 frames. Stagger 4 frames.
//   Transitions  the next sheet feeds up over the last; on it the inks print
//                one after another, each revealed in the paper's feed
//                direction (top to bottom), the second after the first; out
//                of the hook the headline's letters may become windows onto
//                the next sheet (engine/fx WindowRevealWrap).
//   Signature    misregistration: the bright plates print off register and
//                drift a pixel either way; headlines carry a ghost copy in
//                the second ink; multiply overprint; grain; rolling numbers
//                (engine/fx Odometer).
//   Captions     an ink strip: key ink with the paper knocked out of it; the
//                spoken word prints in the second ink.
//   Hold         once printed, a sheet rests (only the off-register plates
//                drift by a pixel).
//
// Distinct from Paper: no clippings, tape, stamps or newspaper serif.
// Distinct from Dither: no ordered dots, no pixel type; inks overprint.
// Distinct from Comic and Brutal: no outlines, panels, cards or shadows.
//
// LEGIBILITY: type is always the key ink. Copy, labels and values sit on the
// paper or on a light screen of ink A (7:1); display type, numbers and
// ordinals may sit on ONE bright ink (4.5:1); no type ever sits where the
// two bright inks overprint.
//
// Determinism: own RNG stream (STREAM.riso). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data only.
// ============================================================================
import { mix } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface Stock {
  name: string;
  bg: string;
}

export const STOCKS: Stock[] = [
  { name: "cream", bg: "#f3eee2" },
  { name: "white", bg: "#f9f7f2" },
  { name: "blush", bg: "#f6e9e4" },
  { name: "grey", bg: "#ecebe5" },
  { name: "buff", bg: "#f0e6d3" },
];

export interface Ink {
  name: string;
  hex: string;
}

/** Key inks: every word is printed in one of these. */
export const KEYS: Ink[] = [
  { name: "navy", hex: "#1a2048" },
  { name: "plum", hex: "#3a1030" },
  { name: "black", hex: "#1c1c22" },
  { name: "pine", hex: "#08302f" },
  { name: "violet", hex: "#2a1a5e" },
];

/** The fluorescent and bright inks (risograph colour names). */
const BRIGHT: Record<string, Ink> = {
  pink: { name: "fluorescent pink", hex: "#ff48b0" },
  yellow: { name: "yellow", hex: "#ffe800" },
  aqua: { name: "aqua", hex: "#5ec8e5" },
  mint: { name: "mint", hex: "#82d8d5" },
  sunflower: { name: "sunflower", hex: "#ffb511" },
};

/** Two-ink sets whose overprint is a colour of its own. */
export const SETS: [Ink, Ink][] = [
  [BRIGHT.pink, BRIGHT.yellow],
  [BRIGHT.pink, BRIGHT.aqua],
  [BRIGHT.aqua, BRIGHT.yellow],
  [BRIGHT.pink, BRIGHT.mint],
  [BRIGHT.sunflower, BRIGHT.aqua],
  [BRIGHT.mint, BRIGHT.yellow],
  [BRIGHT.sunflower, BRIGHT.pink],
];

// ---------------------------------------------------------------------------
// Type pairings: a heavy poster face for display and numbers over Space
// Grotesk copy. All passed the font proof (Anybody failed and was dropped).
// ---------------------------------------------------------------------------
export interface RisoPairing {
  name: string;
  display: FaceKey;
  num: FaceKey;
  copy: FaceKey;
  /** Labels, strips and captions. */
  strong: FaceKey;
  /** Display line-height. */
  lh: number;
  /** Display tracking, em. */
  track: number;
}

export const PAIRINGS: RisoPairing[] = [
  { name: "bowlby", display: "BowlbyOne-400", num: "BowlbyOne-400", copy: "SpaceGrotesk-500", strong: "SpaceGrotesk-700", lh: 1.02, track: 0 },
  { name: "rubik", display: "RubikMonoOne-400", num: "RubikMonoOne-400", copy: "SpaceGrotesk-500", strong: "SpaceGrotesk-700", lh: 1.1, track: -0.01 },
  { name: "mixed", display: "BowlbyOne-400", num: "RubikMonoOne-400", copy: "SpaceGrotesk-500", strong: "SpaceGrotesk-700", lh: 1.02, track: 0 },
];

export interface RisoLook {
  stock: Stock;
  key: Ink;
  /** The first bright ink: the big shapes behind the type. */
  a: Ink;
  /** The second bright ink: ghosts, accents, the spoken word. */
  b: Ink;
  /** A light screen of ink A (a field copy may sit on). */
  screen: string;
  pairing: RisoPairing;
  /** Resting misregistration of the bright plates, px. */
  reg: number;
  /** Grain strength, 0.6..1. */
  grain: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene composition choices. */
  kindSalt: number;
  /** Whether the cut out of the hook is the window reveal. */
  window: boolean;
}

export function deriveLook(seed: number): RisoLook {
  const rng = lookRng(seed, STREAM.riso);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rStock = rng();
  const rKey = rng();
  const rSet = rng();
  const rSwap = rng();
  const rPair = rng();
  const rReg = rng();
  const rGrain = rng();
  const rScale = rng();
  const rSalt = rng();
  const rWindow = rng();
  const stock = pickOf(STOCKS, rStock);
  const set = pickOf(SETS, rSet);
  const [a, b] = rSwap < 0.5 ? set : [set[1], set[0]];
  return {
    stock,
    key: pickOf(KEYS, rKey),
    a,
    b,
    screen: mix(a.hex, stock.bg, 0.74),
    pairing: pickOf(PAIRINGS, rPair),
    reg: 2 + Math.floor(rReg * 5),
    grain: Math.round((0.6 + rGrain * 0.4) * 100) / 100,
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    window: rWindow < 0.65,
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

/** Text/background pairs this style paints. */
export const contrastPairs = (look: RisoLook): ContrastPair[] => [
  { fg: look.key.hex, bg: look.stock.bg, min: 7, what: "key ink on the paper (copy, labels, values, chrome)" },
  { fg: look.stock.bg, bg: look.key.hex, min: 7, what: "paper knocked out of a key strip (labels, captions, count, letters)" },
  { fg: look.key.hex, bg: look.screen, min: 7, what: "key ink on a light screen of ink A (copy fields)" },
  { fg: look.key.hex, bg: look.a.hex, min: 4.5, what: "key ink over ink A (display type, numbers, ordinals)" },
  { fg: look.key.hex, bg: look.b.hex, min: 4.5, what: "key ink over ink B (display type)" },
  { fg: look.b.hex, bg: look.key.hex, min: 4.5, what: "the spoken word in ink B on the caption strip" },
];
