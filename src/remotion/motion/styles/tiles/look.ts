// styles/tiles/look.ts — seed -> look for the Tiles style.
//
// MOTION LANGUAGE
//   World       a wall of 120 px tiles, each one geometric shape (quarter
//               circle, half, disc, leaf, stripes), frieze-wide above and
//               below the words. A wave of quarter turns never stops crossing
//               it. The words stand on one flat colour, still.
//   Ground      a new flat colour every scene.
//   Transitions the wall floods the frame tile by tile on a diagonal, then
//               clears to the next colour.
//   Signature   colour blocks with one huge rounded corner, wiped in by a
//               second colour; bars built of stacked shapes.
//   Hold        words rest; only the wall turns.
// Distinct from Poster (full-bleed type) and Brutal (outlines, shadows): no
// line, no shadow, no texture, only shapes and flat colour.
//
// Loaded by Node scripts: pure data only. Draws are append-only forever.
import { contrastRatio, mix } from "../../engine/color";
import { STREAM, hash, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";
import { spec, type WorldLook } from "../../engine/world/world";

interface Palette {
  name: string;
  paper: string;
  ink: string;
  /** Three saturated colours; each carries paper or ink type at 4.5:1. */
  hues: [string, string, string];
}
const PALETTES: Palette[] = [
  { name: "weimar", paper: "#f4ead8", ink: "#17140f", hues: ["#c02a17", "#1b4a9c", "#f2b51c"] },
  { name: "lounge", paper: "#fbf1e1", ink: "#1b2a33", hues: ["#0f6363", "#f58a3c", "#eab42f"] },
  { name: "sorbet", paper: "#fff3ef", ink: "#2a1238", hues: ["#b8175a", "#5b2fc4", "#74dfb8"] },
  { name: "grove", paper: "#f2efe2", ink: "#10241c", hues: ["#1b6b45", "#ff8a6b", "#8cc8f0"] },
  { name: "arcade", paper: "#f3f0ff", ink: "#14122b", hues: ["#3730a3", "#ff9cc0", "#c8f04a"] },
  { name: "harbour", paper: "#eef4f4", ink: "#0e2233", hues: ["#0b5c8a", "#ffb34d", "#f58576"] },
];

const TYPES = [
  { display: spec("LeagueSpartan-800", 0.98, -0.02), copy: spec("Jost-500", 1.26), label: spec("Jost-700", 1.2, 0.06, true), num: spec("LeagueSpartan-800", 0.98) },
  { display: spec("Unbounded-900", 1.1, -0.03), copy: spec("Jost-500", 1.26), label: spec("Jost-700", 1.2, 0.06, true), num: spec("Unbounded-900", 1.1) },
  { display: spec("Jost-700", 1.04, -0.02), copy: spec("Jost-500", 1.26), label: spec("Jost-700", 1.2, 0.08, true), num: spec("Jost-700", 1.04) },
];

export interface TilesLook extends WorldLook {
  palette: Palette;
  /** Ground colours, in scene order, cycled. */
  grounds: string[];
  /** Which corner of a block is the round one: 0..3 clockwise from top left. */
  corner: number;
  /** Direction the wave of turns travels. */
  wave: 1 | -1;
  /** Frames between two turns of a tile. */
  period: number;
}

export function deriveLook(seed: number): TilesLook {
  const rng = lookRng(seed, STREAM.tiles);
  const rPalette = rng(), rType = rng(), rFirst = rng(), rOrder = rng(), rCorner = rng(), rWave = rng(), rPeriod = rng(), rScale = rng(), rSalt = rng();
  const palette = pickOf(PALETTES, rPalette);
  const [a, b, c] = palette.hues;
  const order = pickOf([[a, b, c], [b, c, a], [c, a, b], [a, c, b], [b, a, c], [c, b, a]], rFirst);
  return {
    palette,
    // Paper between colours, so no two loud grounds meet.
    grounds: rOrder < 0.7 ? [order[0], palette.paper, order[1], palette.paper, order[2], palette.paper] : [palette.paper, order[0], palette.paper, order[1], palette.ink, order[2]],
    corner: Math.floor(rCorner * 4) % 4,
    wave: rWave < 0.5 ? 1 : -1,
    period: 54 + Math.round(rPeriod * 20),
    type: pickOf(TYPES, rType),
    typeScale: Math.round((0.95 + rScale * 0.1) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

/** Paper or ink, whichever reads on `bg`. */
export const onOf = (look: TilesLook, bg: string) => (contrastRatio(look.palette.paper, bg) >= contrastRatio(look.palette.ink, bg) ? look.palette.paper : look.palette.ink);
export const groundOf = (look: TilesLook, i: number) => look.grounds[i % look.grounds.length];
export const inkOf = (look: TilesLook, i: number) => onOf(look, groundOf(look, i));
/** Flat colours that stand apart from scene i's ground. */
export const fillsOf = (look: TilesLook, i: number): string[] => {
  const ground = groundOf(look, i);
  const all = [...look.palette.hues, look.palette.ink, look.palette.paper].filter((c) => c !== ground && contrastRatio(c, ground) >= 1.5);
  const turn = Math.floor(hash(look.kindSalt, 500 + i) * all.length);
  return [...all.slice(turn), ...all.slice(0, turn)];
};
/** The ground's own quiet second tone, for shapes that lie behind words. */
export const shadeOf = (look: TilesLook, i: number) => mix(groundOf(look, i), inkOf(look, i), 0.06);

export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

export const contrastPairs = (look: TilesLook): ContrastPair[] => [
  ...look.grounds.flatMap((bg, i) => [
    { fg: inkOf(look, i), bg, min: 4.5, what: `type on ground ${i}` },
    { fg: inkOf(look, i), bg: shadeOf(look, i), min: 4.5, what: `type over the quiet shape on ground ${i}` },
  ]),
  ...[...look.palette.hues, look.palette.ink, look.palette.paper].map((bg, k) => ({ fg: onOf(look, bg), bg, min: 4.5, what: `type on block ${k}` })),
  { fg: look.palette.paper, bg: look.palette.ink, min: 7, what: "captions" },
];
