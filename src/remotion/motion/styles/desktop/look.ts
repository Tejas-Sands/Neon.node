// styles/desktop/look.ts — seed -> look for the Desktop style.
//
// MOTION LANGUAGE
//   World       an old computer nobody made: bright title bars, chunky
//               pixels, toy programs running along the bottom.
//   Ground      one wallpaper of small pixel marks for the whole video.
//   Easing      none to speak of: things snap open in steps, like a slow
//               machine redrawing.
//   Transitions a window gets stuck and drags copies of itself down the
//               frame; they close from the top and the next scene is there.
//   Signature   a cursor that clicks each thing open; outlines zooming into
//               windows; progress bars in blocks; objects as real pixel art.
//   Hold        words rest; the toys run and the wallpaper crawls.
// Distinct from Terminal (a text console) and Instrument (gauges). Nobody's
// operating system: no logos, no clocks, no invented words.
//
// Loaded by Node scripts: pure data only. Draws are append-only forever.
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";
import { spec, type WorldLook } from "../../engine/world/world";

interface Palette {
  name: string;
  ground: string;
  /** The wallpaper's marks. */
  dot: string;
  ink: string;
  /** Window body and the type on it; the frame round it. */
  panel: string;
  onPanel: string;
  frame: string;
  accent: string;
  accent2: string;
  onAccent: string;
}
const DARK = { ink: "#ffffff", panel: "#fffdf4", onPanel: "#14141a", frame: "#d5cfc0", onAccent: "#14141a" };
const PALETTES: Palette[] = [
  { name: "teal", ground: "#0b4f55", dot: "#0f5d63", accent: "#ffd23f", accent2: "#ff9a78", ...DARK },
  { name: "grape", ground: "#35246b", dot: "#402d7c", accent: "#7dffb2", accent2: "#ff9bd2", ...DARK },
  { name: "cobalt", ground: "#173a7a", dot: "#1d4489", accent: "#ffb938", accent2: "#7fe0ff", ...DARK },
  { name: "brick", ground: "#6a1f2b", dot: "#782632", accent: "#8ff0d0", accent2: "#ffc545", ...DARK },
  { name: "olive", ground: "#3a4316", dot: "#454f1c", accent: "#ffe14a", accent2: "#ffa27a", ...DARK },
  { name: "putty", ground: "#d8d3c4", dot: "#cbc5b3", ink: "#14141a", panel: "#fffdf4", onPanel: "#14141a", frame: "#bdb6a4", accent: "#3a2fb8", accent2: "#a82a14", onAccent: "#ffffff" },
];

const COPY = spec("IBMPlexSans-500", 1.26);
// Faces whose 2 and 8, B and 8, C and O cannot be mistaken: Pixelify Sans
// looks the part but turns 21 into 81.
const PIXEL = spec("Jersey10-400", 0.9);
const LABEL = spec("Jersey10-400", 1.05, 0.02);
const TYPES = [
  { display: PIXEL, copy: COPY, label: LABEL, num: spec("Jersey10-400", 0.95) },
  { display: spec("Tektur-800", 1.08, -0.01), copy: COPY, label: LABEL, num: spec("Tektur-800", 1.1) },
];

export const TOYS = ["levels", "snake", "bounce", "blocks", "tunnel"] as const;
export type Toy = (typeof TOYS)[number];

export interface DesktopLook extends WorldLook {
  palette: Palette;
  /** The wallpaper's mark: eight rows of eight bits. */
  mark: readonly number[];
  /** The programs along the bottom, and whether the big one is on the left. */
  toys: [Toy, Toy];
  flip: boolean;
}

const MARKS: readonly (readonly number[])[] = [
  [0x00, 0x18, 0x18, 0x7e, 0x7e, 0x18, 0x18, 0x00],
  [0x80, 0x40, 0x20, 0x10, 0x08, 0x04, 0x02, 0x01],
  [0x00, 0x3c, 0x24, 0x24, 0x24, 0x24, 0x3c, 0x00],
  [0xc0, 0xc0, 0x00, 0x00, 0x0c, 0x0c, 0x00, 0x00],
  [0x18, 0x24, 0x42, 0x81, 0x00, 0x00, 0x00, 0x00],
  [0x00, 0x00, 0x18, 0x3c, 0x3c, 0x18, 0x00, 0x00],
];

export function deriveLook(seed: number): DesktopLook {
  const rng = lookRng(seed, STREAM.desktop);
  const rPalette = rng(), rType = rng(), rMark = rng(), rToy = rng(), rToy2 = rng(), rFlip = rng(), rScale = rng(), rSalt = rng();
  const a = Math.floor(rToy * TOYS.length);
  const b = (a + 1 + Math.floor(rToy2 * (TOYS.length - 1))) % TOYS.length;
  return {
    palette: pickOf(PALETTES, rPalette),
    mark: pickOf(MARKS, rMark),
    toys: [TOYS[a], TOYS[b]],
    flip: rFlip < 0.5,
    type: pickOf(TYPES, rType),
    typeScale: Math.round((0.95 + rScale * 0.1) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

/** A warning window's bar, and the type on it. */
export const ALERT = { bg: "#ff5a52", on: "#14141a" };

export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

export const contrastPairs = ({ palette: p }: DesktopLook): ContrastPair[] => [
  { fg: p.ink, bg: p.ground, min: 7, what: "type on the wallpaper" },
  { fg: p.ink, bg: p.dot, min: 7, what: "type over the wallpaper's marks" },
  { fg: p.onPanel, bg: p.panel, min: 7, what: "type in a window" },
  { fg: p.onPanel, bg: p.frame, min: 7, what: "type on a frame" },
  { fg: p.onAccent, bg: p.accent, min: 4.5, what: "type on a title bar" },
  { fg: p.onAccent, bg: p.accent2, min: 4.5, what: "type on the second title bar" },
  { fg: ALERT.on, bg: ALERT.bg, min: 4.5, what: "type on a warning's bar" },
];
