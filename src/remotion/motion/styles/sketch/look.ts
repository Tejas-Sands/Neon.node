// ============================================================================
// styles/sketch/look.ts — seed -> look for the Sketch style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        marker on a notebook page or a whiteboard: ruled, grid,
//                dotted, plain sketchbook or whiteboard stock by seed. Hand-
//                drawn, not print: no clippings, tape, stamps or newsprint
//                (that is Paper).
//   Easing       drawn strokes and every move on cubic-bezier(0.4, 0, 0.6, 1);
//                ALL motion is on twos: a value only changes on even frames.
//   Base unit    12 frames. Stagger 4 frames.
//   Writing      text is written on, left to right, a line at a time; marks
//                (underlines, rings, boxes, arrows, ticks) are drawn on along
//                their length.
//   Line boil    every drawn mark re-jitters every 2 frames by a pixel or
//                two (re-seeded per step, never random). Type never boils:
//                legibility comes first.
//   Transitions  the camera slides to the next area of the same page (the
//                ruling moves with it); or an eraser wipes the page clean
//                and the next scene is written on the clean page.
//   Signature    the boil, rings round numbers, arrows, underlines, the
//                highlighter swipe behind key words, sticky notes.
//   Hold         once written, a scene rests; only the boil moves.
//
// Determinism: own RNG stream (STREAM.sketch). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data and colour math only.
// ============================================================================
import { contrastRatio, mix, parseColor, toHex } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export type RuleKind = "ruled" | "grid" | "dots" | "plain" | "board";

export interface Ground {
  name: string;
  kind: RuleKind;
  /** The stock. */
  paper: string;
  /** Ruling / grid / dots / tooth / board smudges. */
  rule: string;
  /** Margin line (ruled stock only; "" otherwise). */
  margin: string;
}

export const GROUNDS: Ground[] = [
  { name: "notebook", kind: "ruled", paper: "#fbf8ef", rule: "#c9d7ea", margin: "#eaa3a3" },
  { name: "legal", kind: "ruled", paper: "#fdf7cf", rule: "#bfd2e5", margin: "#e59a9a" },
  { name: "graph", kind: "grid", paper: "#fbfcf8", rule: "#d3e1d7", margin: "" },
  { name: "engineer", kind: "grid", paper: "#f3f7ec", rule: "#c8dbc1", margin: "" },
  { name: "dotted", kind: "dots", paper: "#fcfbf7", rule: "#d0d0d0", margin: "" },
  { name: "sketchbook", kind: "plain", paper: "#f8f4ea", rule: "#e4dccb", margin: "" },
  { name: "board", kind: "board", paper: "#f6f7f7", rule: "#dfe3e6", margin: "" },
];

/** The writing ink and a softer shade of it for secondary copy. */
export interface Ink {
  name: string;
  ink: string;
  soft: string;
}

export const INKS: Ink[] = [
  { name: "black", ink: "#1c1d21", soft: "#3d4047" },
  { name: "navy", ink: "#16255a", soft: "#333e6b" },
  { name: "sepia", ink: "#2a2019", soft: "#4a3d30" },
];

/** Second marker: marks first (rings, arrows, underlines, ticks), and the
 * key word of a line. Every one reads as text on every stock (4.5:1). */
export const ACCENTS: string[] = ["#b3212f", "#1b54ac", "#0f6438", "#6d33ad", "#9e3509"];

/** Highlighter inks, laid down with multiply. */
export const HIGHLIGHTERS: string[] = ["#fff04a", "#ff9ccf", "#a8f07a", "#ffc061", "#8fdcff"];

/** Sticky-note stocks (cards). */
export const NOTES: string[] = ["#fff1a1", "#ffd6e7", "#d6f5c8", "#d3eaff", "#ffe2bd"];

// ---------------------------------------------------------------------------
// Type pairings: a marker/hand display face and a legible hand for copy.
// All passed the font proof (dev/entry-fontproof.tsx).
// ---------------------------------------------------------------------------
export interface SketchPairing {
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

export const PAIRINGS: SketchPairing[] = [
  { name: "marker", display: "PermanentMarker-400", label: "PatrickHand-400", track: 0.01, lh: 1.12, copyLh: 1.2 },
  { name: "kalam", display: "Kalam-700", label: "Kalam-400", track: 0, lh: 1.08, copyLh: 1.22 },
  { name: "brush", display: "CaveatBrush-400", label: "PatrickHand-400", track: 0.01, lh: 1.04, copyLh: 1.2 },
  { name: "gochi", display: "GochiHand-400", label: "Kalam-400", track: 0.01, lh: 1.06, copyLh: 1.22 },
];

export type Align = "left" | "center";
/** The mark a hook's headline gets: a drawn box, a wavy underline, or the
 * highlighter swiped behind its key word. */
export type HookMark = "box" | "underline" | "highlight";
export type CutKind = "slide" | "erase";
export type ChromeForm = "boxes" | "count";

const CUT_POOLS: CutKind[][] = [["slide"], ["slide", "erase"], ["slide", "slide", "erase"]];

export interface SketchLook {
  ground: Ground;
  ink: Ink;
  accent: string;
  hi: string;
  pairing: SketchPairing;
  align: Align;
  hookMark: HookMark;
  cutPool: CutKind[];
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Line boil amplitude, px (1.1..2.3). */
  boil: number;
  /** Marker stroke width, px (6..9). */
  stroke: number;
  chrome: ChromeForm;
  /** Sticky-note stock for cards. */
  note: string;
  /** Tilt of a sticky note, degrees (sign by scene). */
  tilt: number;
  /** Pans: 0 = always down the page, 1 = down or across, 2 = also diagonal. */
  pans: number;
}

export function deriveLook(seed: number): SketchLook {
  const rng = lookRng(seed, STREAM.sketch);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rGround = rng();
  const rInk = rng();
  const rAccent = rng();
  const rHi = rng();
  const rPair = rng();
  const rAlign = rng();
  const rMark = rng();
  const rCut = rng();
  const rScale = rng();
  const rSalt = rng();
  const rBoil = rng();
  const rStroke = rng();
  const rChrome = rng();
  const rNote = rng();
  const rTilt = rng();
  const rPans = rng();
  return {
    ground: pickOf(GROUNDS, rGround),
    ink: pickOf(INKS, rInk),
    accent: pickOf(ACCENTS, rAccent),
    hi: pickOf(HIGHLIGHTERS, rHi),
    pairing: pickOf(PAIRINGS, rPair),
    align: pickOf<Align>(["left", "center"], rAlign),
    hookMark: pickOf<HookMark>(["box", "underline", "highlight"], rMark),
    cutPool: pickOf(CUT_POOLS, rCut),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    boil: Math.round((1.1 + rBoil * 1.2) * 100) / 100,
    stroke: Math.round((6 + rStroke * 3) * 10) / 10,
    chrome: pickOf<ChromeForm>(["boxes", "count"], rChrome),
    note: pickOf(NOTES, rNote),
    tilt: Math.round((1.2 + rTilt * 1.8) * 10) / 10,
    pans: Math.floor(rPans * 3) % 3,
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

// ---------------------------------------------------------------------------
// Colour math shared by the kit and the contrast check.
// ---------------------------------------------------------------------------
/** Alpha of a highlighter stroke. */
export const HI_ALPHA = 0.85;

/** A highlighter laid over a stock with multiply, at HI_ALPHA. */
export function highlightOn(paper: string, hi: string): string {
  const p = parseColor(paper);
  const h = parseColor(hi);
  const mul = toHex([(p[0] * h[0]) / 255, (p[1] * h[1]) / 255, (p[2] * h[2]) / 255, 1]);
  return mix(paper, mul, HI_ALPHA);
}

/** Strength the stage paints the ruling at (mix of stock to rule colour). */
export const RULE_K = 0.8;
/** The ruling as painted: copy may cross it, so it is checked like a ground. */
export const ruleInk = (g: Ground) => mix(g.paper, g.rule, RULE_K);

/** Caption backing: the stock, nearly opaque, over the ruling. */
export const BACKING_ALPHA = 0.9;

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: SketchLook): ContrastPair[] => {
  const { paper } = look.ground;
  const { ink, soft } = look.ink;
  // Copy can sit on a ruling line: check against the line as well as the stock.
  const grounds: [string, string][] = [
    ["stock", paper],
    ["ruling", ruleInk(look.ground)],
  ];
  const out: ContrastPair[] = [];
  for (const [where, g] of grounds) {
    out.push({ fg: ink, bg: g, min: 7, what: `ink on ${where}` });
    out.push({ fg: soft, bg: g, min: 7, what: `soft ink on ${where}` });
    out.push({ fg: look.accent, bg: g, min: 4.5, what: `accent text on ${where}` });
  }
  const hl = highlightOn(paper, look.hi);
  out.push({ fg: ink, bg: hl, min: 7, what: "ink on highlighter" });
  out.push({ fg: ink, bg: look.note, min: 7, what: "ink on sticky note" });
  out.push({ fg: look.accent, bg: look.note, min: 4.5, what: "accent on sticky note" });
  return out;
};

/** Contrast of a pair, exported for palette tuning. */
export const ratioOf = (pair: ContrastPair) => contrastRatio(pair.fg, pair.bg);
