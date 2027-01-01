// ============================================================================
// styles/dither/look.ts — seed -> look for the Dither style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        two inks: a paper and one dark ink. Every tone between them
//                is an ordered (Bayer) dither of the two, drawn at a quarter
//                of the frame's resolution and scaled up with hard pixels.
//                Shaded primitives (sphere, cylinder, gradient) carry the
//                data and the decoration; type is crisp pixel type, and the
//                running copy is a monospace for reading.
//   Ground       the paper (cream, white, pink, yellow).
//   Easing       none: everything moves stepped on twos (a new position
//                every second frame, linear between keys).
//   Base unit    8 frames. Stagger 2 frames.
//   Arrival      an element dithers in: its pixels switch on in Bayer order
//                over one base unit.
//   Transitions  a dither threshold dissolve: the next scene's pixels switch
//                on in Bayer order while the last scene's switch off.
//   Signature    dithered spheres, cylinders and gradients; inverted blocks
//                (paper type on solid ink) for the key word and the labels.
//   Hold         once arrived, a scene rests.
//
// Determinism: own RNG stream (STREAM.dither). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data and colour math only.
// ============================================================================
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface Paper {
  name: string;
  bg: string;
}

export const PAPERS: Paper[] = [
  { name: "cream", bg: "#f3ead3" },
  { name: "white", bg: "#f7f6f2" },
  { name: "pink", bg: "#f7d9de" },
  { name: "yellow", bg: "#f6e27f" },
];

/** The dark ink: every one clears 8.8:1 on every paper. Never a terminal
 * green (Dither is not Terminal). */
export const INKS: { name: string; c: string }[] = [
  { name: "black", c: "#141414" },
  { name: "navy", c: "#1a2560" },
  { name: "oxblood", c: "#5c1420" },
  { name: "violet", c: "#33195a" },
  { name: "blue", c: "#0a2f8f" },
  { name: "brown", c: "#3a2414" },
];

const paperOf = (name: string) => PAPERS.find((p) => p.name === name)!;
const inkOf = (name: string) => INKS.find((i) => i.name === name)!.c;

/** Paper and ink are drawn together, from curated combos ordered so that
 * neighbouring entries never share a paper (nearby draws stay distinct). */
export const COMBOS: { paper: Paper; ink: string }[] = (
  [
    ["cream", "black"],
    ["white", "blue"],
    ["pink", "oxblood"],
    ["yellow", "navy"],
    ["cream", "brown"],
    ["white", "violet"],
    ["pink", "navy"],
    ["yellow", "brown"],
    ["cream", "blue"],
    ["white", "oxblood"],
    ["pink", "black"],
    ["yellow", "violet"],
  ] as const
).map(([p, i]) => ({ paper: paperOf(p), ink: inkOf(i) }));

// ---------------------------------------------------------------------------
// Type pairings: a pixel display face, a monospace copy face, and the face
// of the small capitals (kicker, chrome). All passed the font proof
// (dev/entry-fontproof.tsx).
// ---------------------------------------------------------------------------
export interface DitherPairing {
  name: string;
  display: FaceKey;
  label: FaceKey;
  kicker: FaceKey;
  /** Display line-height. */
  lh: number;
  /** Display sizes snap down to a multiple of this (crisp pixels). */
  snap: number;
  /** Times every base size, for a display face drawn small in its em. */
  grow?: number;
  /** Sets the numbers, and any headline or label with one in it. */
  num?: { face: FaceKey; grow: number; upper?: boolean };
}

export const PAIRINGS: DitherPairing[] = [
  // Silkscreen's bold fills in 4, %, # and @ ("40%" is solid blocks), so it sets words only.
  { name: "silk", display: "Silkscreen-700", label: "GeistMono-500", kicker: "Silkscreen-700", lh: 1.12, snap: 4, num: { face: "Jersey10-400", grow: 1.2, upper: true } },
  // Tiny5 draws % like a multiplication sign ("40%" read as 40 times): words only too.
  // Was Pixelify Sans, whose 2 reads as 8 and B as G (21 looked like 81).
  { name: "jersey", display: "Jersey10-400", label: "GeistMono-500", kicker: "PressStart2P-400", lh: 0.92, snap: 4, grow: 1.2 },
  { name: "tiny", display: "Tiny5-400", label: "GeistMono-400", kicker: "Tiny5-400", lh: 1.06, snap: 4, num: { face: "Jersey10-400", grow: 1.2 } },
];

export type Light = "left" | "right" | "top";
export type Prim = "sphere" | "cylinder" | "gradient";
/** How the hook sets its headline: on the paper, in an ink band, or beside
 * a shaded primitive. */
export type HookMode = "plain" | "band" | "prim";

export interface DitherLook {
  paper: Paper;
  ink: string;
  pairing: DitherPairing;
  /** Bayer matrix order. */
  bayer: 4 | 8;
  /** Where the light comes from on spheres and cylinders. */
  light: Light;
  /** The hook's and the logo's primitive. */
  prim: Prim;
  hook: HookMode;
  /** Plates: an ink outline with a dithered drop shadow, or an inverted
   * header bar on an outlined plate. */
  plate: "shadow" | "header";
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Progress chrome: pixel squares or a count. */
  chrome: "squares" | "count";
}

export function deriveLook(seed: number): DitherLook {
  const rng = lookRng(seed, STREAM.dither);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rCombo = rng();
  // Reserved: the ink's own draw before paper and ink became one combo.
  // Still consumed so every later draw keeps its place.
  const rReserved = rng();
  const rPair = rng();
  const rBayer = rng();
  const rLight = rng();
  const rPrim = rng();
  const rHook = rng();
  const rPlate = rng();
  const rScale = rng();
  const rSalt = rng();
  const rChrome = rng();
  void rReserved;
  const combo = pickOf(COMBOS, rCombo);
  return {
    paper: combo.paper,
    ink: combo.ink,
    pairing: pickOf(PAIRINGS, rPair),
    bayer: rBayer < 0.5 ? 4 : 8,
    light: pickOf<Light>(["left", "right", "top"], rLight),
    prim: pickOf<Prim>(["sphere", "cylinder", "gradient"], rPrim),
    hook: pickOf<HookMode>(["plain", "band", "prim"], rHook),
    plate: rPlate < 0.5 ? "shadow" : "header",
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    chrome: rChrome < 0.6 ? "squares" : "count",
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

/** Text/background pairs this style paints. Two inks: ink on paper, and
 * paper on solid ink (inverted blocks). Type never sits on a dither. */
export const contrastPairs = (look: DitherLook): ContrastPair[] => [
  { fg: look.ink, bg: look.paper.bg, min: 7, what: "ink on paper" },
  { fg: look.paper.bg, bg: look.ink, min: 7, what: "paper on solid ink (inverted blocks, buttons)" },
  { fg: look.paper.bg, bg: look.ink, min: 7, what: "caption type on the ink bar" },
  { fg: look.ink, bg: look.paper.bg, min: 7, what: "the spoken word, inverted on the caption bar" },
];
