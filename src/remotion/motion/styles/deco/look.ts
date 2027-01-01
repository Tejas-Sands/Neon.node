// styles/deco/look.ts — seed -> look for the Deco style.
//
// MOTION LANGUAGE
//   World       a picture palace: dark enamel, gold line, a sunburst turning
//               behind the words and a field of fans along the floor.
//   Ground      one enamel for the whole video, rays a shade apart.
//   Easing      stately: everything opens from its middle and stops dead.
//   Transitions a pair of gilded lift doors meet, then part on the next scene.
//   Signature   stepped gold frames that draw themselves; bars are towers
//               whose windows light as they rise; the burst turns a notch at
//               every scene.
//   Hold        words rest; the rays turn and light runs over the fans.
// Distinct from Chrome (metal type) and Poster (flat Swiss blocks).
//
// Loaded by Node scripts: pure data only. Draws are append-only forever.
import { mix } from "../../engine/color";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";
import { spec, type WorldLook } from "../../engine/world/world";

interface Palette {
  name: string;
  ground: string;
  /** The sunburst's other tone. */
  ray: string;
  /** Enamel of the panels, and of the second one where two are compared. */
  panel: string;
  panel2: string;
  ink: string;
  gold: string;
  /** Gold in shade and in light: for line and metal, never for type. */
  goldLo: string;
  goldHi: string;
  onGold: string;
}
const GOLD = { ink: "#fff8e6", gold: "#f0c75e", goldLo: "#a8742a", goldHi: "#fff0b8" };
const ROSE = { ink: "#fff5ee", gold: "#f5bd9c", goldLo: "#a8614a", goldHi: "#ffe9da" };
const SILVER = { ink: "#f8fbff", gold: "#cfdcea", goldLo: "#6d8097", goldHi: "#ffffff" };
const PALETTES: Palette[] = [
  { name: "emerald", ground: "#05261f", ray: "#0a3a2e", panel: "#0d4a3a", panel2: "#6b1f2e", onGold: "#05261f", ...GOLD },
  { name: "midnight", ground: "#0a1230", ray: "#131f4a", panel: "#1b2b66", panel2: "#0f5157", onGold: "#0a1230", ...GOLD },
  { name: "burgundy", ground: "#2a0713", ray: "#420d20", panel: "#5c142d", panel2: "#1c3557", onGold: "#2a0713", ...GOLD },
  { name: "onyx", ground: "#0e0d0c", ray: "#211e1a", panel: "#2c2823", panel2: "#0f4b41", onGold: "#16130d", ...GOLD },
  { name: "plum", ground: "#1d0a2c", ray: "#301346", panel: "#43205f", panel2: "#6d2440", onGold: "#1d0a2c", ...ROSE },
  { name: "peacock", ground: "#03222e", ray: "#073747", panel: "#0b4c60", panel2: "#49235f", onGold: "#03222e", ...ROSE },
  { name: "steel", ground: "#101722", ray: "#1c2838", panel: "#28384e", panel2: "#5b2335", onGold: "#101722", ...SILVER },
];

const COPY = spec("JosefinSans-600", 1.24);
const LABEL = spec("JosefinSans-700", 1.2, 0.1, true);
const TYPES = [
  { display: spec("Limelight-400", 1.1), copy: COPY, label: LABEL, num: spec("Limelight-400", 1.1) },
  { display: spec("Righteous-400", 1.08, -0.005), copy: COPY, label: LABEL, num: spec("Righteous-400", 1.08) },
  { display: spec("JosefinSans-700", 1.04, 0.01, true), copy: COPY, label: LABEL, num: spec("Limelight-400", 1.1) },
];

export interface DecoLook extends WorldLook {
  palette: Palette;
  /** Rays round the burst, and which way it turns. */
  rays: number;
  spin: 1 | -1;
  /** Half the ribs of one fan, and its radius, px. */
  arcs: number;
  fan: number;
  /** What the lift doors carry. */
  door: "burst" | "chevron" | "arch";
}

export function deriveLook(seed: number): DecoLook {
  const rng = lookRng(seed, STREAM.deco);
  const rPalette = rng(), rType = rng(), rRays = rng(), rSpin = rng(), rArcs = rng(), rFan = rng(), rDoor = rng(), rScale = rng(), rSalt = rng();
  return {
    palette: pickOf(PALETTES, rPalette),
    rays: 14 + Math.floor(rRays * 8),
    spin: rSpin < 0.5 ? 1 : -1,
    arcs: 4 + Math.floor(rArcs * 3),
    fan: [108, 135, 180][Math.floor(rFan * 3)],
    door: pickOf(["burst", "chevron", "arch"] as const, rDoor),
    type: pickOf(TYPES, rType),
    typeScale: Math.round((0.93 + rScale * 0.1) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

export const contrastPairs = ({ palette: p }: DecoLook): ContrastPair[] => [
  { fg: p.ink, bg: p.ground, min: 7, what: "type on the ground" },
  { fg: p.ink, bg: p.ray, min: 7, what: "type over a ray" },
  { fg: p.gold, bg: p.ray, min: 4.5, what: "a label over a ray" },
  { fg: p.ink, bg: p.panel, min: 7, what: "type on a panel" },
  { fg: p.ink, bg: p.panel2, min: 7, what: "type on the second panel" },
  { fg: p.onGold, bg: p.gold, min: 7, what: "type on gold" },
  { fg: p.onGold, bg: mix(p.gold, p.goldHi, 0.5), min: 7, what: "type on lit gold" },
];
