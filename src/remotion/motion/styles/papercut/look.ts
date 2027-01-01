// styles/papercut/look.ts — seed -> look for the Papercut style.
//
// MOTION LANGUAGE
//   World       a light box of cut paper: five sheets, each with a wavy hole,
//               stacked towards the viewer, each throwing a soft shadow on the
//               next. The words lie at the bottom of the box.
//   Ground      the deepest sheet; the sheets in front step away from it.
//   Easing      paper: folds open on a hinge, a little past flat, and rests.
//   Transitions the holes close, deepest first, then open on the next scene.
//   Signature   cards that fold down, pleated bars that stretch open, rosettes,
//               objects built of three stacked cut-outs.
//   Hold        words rest; the sheets breathe and drift.
// Distinct from Paper (newsprint clippings, tape) and Riso (flat ink): this is
// colour, depth and shadow, with no print on it. Abstract shapes only.
//
// Loaded by Node scripts: pure data only. Draws are append-only forever.
import { mix } from "../../engine/color";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";
import { spec, type WorldLook } from "../../engine/world/world";

interface Palette {
  name: string;
  ground: string;
  ink: string;
  /** The sheets, deepest first. */
  sheets: [string, string, string, string, string];
  panel: string;
  onPanel: string;
  accent: string;
  accent2: string;
  onAccent: string;
}
const PALETTES: Palette[] = [
  { name: "reef", ground: "#fff4e3", ink: "#3b1230", sheets: ["#ffdcb5", "#ffb685", "#ff8761", "#e04b5e", "#9c2a5b"], panel: "#ffffff", onPanel: "#3b1230", accent: "#ffb545", accent2: "#ff9a86", onAccent: "#3b1230" },
  { name: "midnight", ground: "#141a3c", ink: "#fdf6e8", sheets: ["#1f2a5c", "#303f86", "#5160b3", "#8d87d8", "#f2b8a0"], panel: "#fdf6e8", onPanel: "#141a3c", accent: "#ffc857", accent2: "#f59a9a", onAccent: "#141a3c" },
  { name: "fern", ground: "#f1f5df", ink: "#12302a", sheets: ["#d0e4b5", "#9ecb8b", "#5fa473", "#2f7a5f", "#15524a"], panel: "#ffffff", onPanel: "#12302a", accent: "#ff9a5c", accent2: "#ffd05c", onAccent: "#12302a" },
  { name: "canyon", ground: "#2b0f1e", ink: "#ffeeda", sheets: ["#4a1830", "#7a2440", "#b23a48", "#e0654f", "#f7a76c"], panel: "#ffeeda", onPanel: "#2b0f1e", accent: "#ffb84d", accent2: "#f59b8b", onAccent: "#2b0f1e" },
  { name: "lake", ground: "#eaf6f6", ink: "#0d2b45", sheets: ["#c0e4e7", "#88c7d6", "#4c9fbf", "#2a6f97", "#16426b"], panel: "#ffffff", onPanel: "#0d2b45", accent: "#ffbe2e", accent2: "#8fdcc4", onAccent: "#0d2b45" },
  { name: "berry", ground: "#fdeff4", ink: "#3a0d3a", sheets: ["#f8cbdd", "#ed98c1", "#ca62a7", "#8b3a8f", "#4e1f66"], panel: "#ffffff", onPanel: "#3a0d3a", accent: "#ffc145", accent2: "#ff9db8", onAccent: "#3a0d3a" },
];

const TYPES = [
  { display: spec("TitanOne-400", 1.06, -0.005), copy: spec("Gabarito-600", 1.24), label: spec("Gabarito-900", 1.2, 0.03, true), num: spec("TitanOne-400", 1.08) },
  { display: spec("LilitaOne-400", 1.04), copy: spec("Gabarito-600", 1.24), label: spec("Gabarito-900", 1.2, 0.03, true), num: spec("LilitaOne-400", 1.06) },
  { display: spec("Gabarito-900", 1.0, -0.02), copy: spec("Gabarito-600", 1.24), label: spec("Gabarito-900", 1.2, 0.03, true), num: spec("Gabarito-900", 1.04) },
];

export interface PapercutLook extends WorldLook {
  palette: Palette;
  /** Waves round each hole, and how deep they cut. */
  lobes: number;
  cut: number;
  /** Petals of a rosette. */
  petals: number;
  /** Tilt of the sheet behind a card, degrees. */
  tilt: number;
}

export function deriveLook(seed: number): PapercutLook {
  const rng = lookRng(seed, STREAM.papercut);
  const rPalette = rng(), rType = rng(), rLobes = rng(), rCut = rng(), rPetals = rng(), rTilt = rng(), rScale = rng(), rSalt = rng();
  return {
    palette: pickOf(PALETTES, rPalette),
    lobes: 5 + Math.floor(rLobes * 5),
    cut: Math.round((0.7 + rCut * 0.6) * 100) / 100,
    petals: 9 + Math.floor(rPetals * 7),
    tilt: Math.round((rTilt - 0.5) * 36) / 10,
    type: pickOf(TYPES, rType),
    typeScale: Math.round((0.95 + rScale * 0.1) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

export const contrastPairs = ({ palette: p }: PapercutLook): ContrastPair[] => [
  { fg: p.ink, bg: p.ground, min: 7, what: "type on the ground" },
  { fg: p.ink, bg: p.sheets[0], min: 7, what: "type over a rosette" },
  { fg: p.ink, bg: p.sheets[1], min: 4.5, what: "type over a rosette's second layer" },
  { fg: p.onPanel, bg: p.panel, min: 7, what: "type on a card" },
  { fg: p.onPanel, bg: mix(p.panel, p.accent, 0.28), min: 7, what: "type on every other row" },
  { fg: p.onAccent, bg: p.accent, min: 4.5, what: "type on the accent" },
  { fg: p.onAccent, bg: p.accent2, min: 4.5, what: "type on the second accent" },
];
