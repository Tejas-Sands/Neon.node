// styles/liquid/look.ts — seed -> look for the Liquid style.
//
// MOTION LANGUAGE
//   World       heavy glossy liquid: shaded blobs drift, touch and merge
//               behind the words, like a lava lamp lit from the top left.
//   Ground      one deep or one milky colour for the whole video.
//   Easing      jelly: things splash in wide, then tall, then settle.
//   Transitions a wave of the video's liquid climbs the frame; the next scene
//               is under it.
//   Signature   panels with a live, wobbling edge; bars are glass tubes that
//               fill, with a moving surface and bubbles.
//   Hold        words rest; the liquid never does.
// Distinct from Glass (frosted flat panes) and Studio (hard 3D toys).
//
// Loaded by Node scripts: pure data only. Draws are append-only forever.
import { mix } from "../../engine/color";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";
import { spec, type WorldLook } from "../../engine/world/world";

interface Palette {
  name: string;
  ground: string;
  /** Three liquids behind the words; `ink` reads on each at 4.5:1, lit or in
   * shade. */
  liquids: [string, string, string];
  ink: string;
  /** Panels, and the type on them. */
  panel: string;
  onPanel: string;
  /** The bright liquid of waves, bars and lit words; takes `onAccent`. */
  accent: string;
  accent2: string;
  onAccent: string;
}
const PALETTES: Palette[] = [
  { name: "plum", ground: "#1c0533", liquids: ["#7a1fa2", "#b0125b", "#4527a0"], ink: "#fff6fb", panel: "#fff3f9", onPanel: "#2b0645", accent: "#ff8ac4", accent2: "#ffc64b", onAccent: "#2b0645" },
  { name: "lagoon", ground: "#032230", liquids: ["#04617a", "#0b4f9c", "#0a6b58"], ink: "#f2fdff", panel: "#effcff", onPanel: "#052b3d", accent: "#5fe3d0", accent2: "#ffd166", onAccent: "#052b3d" },
  { name: "ember", ground: "#2a0708", liquids: ["#a3210f", "#8a1038", "#7a3a05"], ink: "#fff6ee", panel: "#fff4e6", onPanel: "#3a0a0c", accent: "#ffa63d", accent2: "#ff8f8f", onAccent: "#3a0a0c" },
  { name: "moss", ground: "#0a2016", liquids: ["#1c6a3c", "#0c5f63", "#4a6410"], ink: "#f6fff2", panel: "#f5ffe9", onPanel: "#0d2a1b", accent: "#b9f05a", accent2: "#7fe3ff", onAccent: "#0d2a1b" },
  { name: "milk", ground: "#fff1e4", liquids: ["#ffc2a8", "#ffd58a", "#ffb3c7"], ink: "#3a1020", panel: "#5c1233", onPanel: "#fff1e4", accent: "#d81e5b", accent2: "#8a1c5a", onAccent: "#ffffff" },
  { name: "mist", ground: "#eaf3ff", liquids: ["#a9d2ff", "#c3c0ff", "#a8ecdf"], ink: "#101c45", panel: "#1a2a6c", onPanel: "#eef4ff", accent: "#2f55e0", accent2: "#7a2fc9", onAccent: "#ffffff" },
];

const TYPES = [
  { display: spec("BagelFatOne-400", 1.02, -0.005), copy: spec("Fredoka-500", 1.24), label: spec("Fredoka-700", 1.2, 0.02), num: spec("BagelFatOne-400", 1.05) },
  { display: spec("DynaPuff-700", 1.1, -0.02), copy: spec("Fredoka-500", 1.24), label: spec("Fredoka-700", 1.2, 0.02), num: spec("DynaPuff-700", 1.12) },
  { display: spec("Fredoka-700", 1.04, -0.015), copy: spec("Fredoka-500", 1.24), label: spec("Fredoka-700", 1.2, 0.02), num: spec("Fredoka-700", 1.06) },
];

export interface LiquidLook extends WorldLook {
  palette: Palette;
  /** Blobs in the lamp, and how big they are. */
  blobs: number;
  size: number;
  /** Phase of every blob's path. */
  phase: number;
  /** Which way the wave leans as it climbs. */
  lean: 1 | -1;
}

export function deriveLook(seed: number): LiquidLook {
  const rng = lookRng(seed, STREAM.liquid);
  const rPalette = rng(), rType = rng(), rBlobs = rng(), rSize = rng(), rPhase = rng(), rLean = rng(), rScale = rng(), rSalt = rng();
  return {
    palette: pickOf(PALETTES, rPalette),
    blobs: 13 + Math.floor(rBlobs * 5),
    size: Math.round((0.9 + rSize * 0.3) * 100) / 100,
    phase: Math.round(rPhase * 1000) / 100,
    lean: rLean < 0.5 ? 1 : -1,
    type: pickOf(TYPES, rType),
    typeScale: Math.round((0.95 + rScale * 0.1) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

/** How far the lamp's light lifts a liquid towards white, and its shade
 * drops it towards the ground, where words may lie over it (lamp.tsx). */
export const LIT = 0.1;
export const SHADE = 0.5;

export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

export const contrastPairs = ({ palette: p }: LiquidLook): ContrastPair[] => [
  { fg: p.ink, bg: p.ground, min: 7, what: "type on the ground" },
  ...p.liquids.flatMap((c, i) => [
    { fg: p.ink, bg: mix(c, "#ffffff", LIT), min: 4.5, what: `type over lit liquid ${i}` },
    { fg: p.ink, bg: mix(c, p.ground, SHADE), min: 4.5, what: `type over shaded liquid ${i}` },
  ]),
  { fg: p.onPanel, bg: p.panel, min: 7, what: "type on a panel" },
  { fg: p.onAccent, bg: p.accent, min: 4.5, what: "type on the accent" },
  { fg: p.onAccent, bg: p.accent2, min: 4.5, what: "type on the second accent" },
];
