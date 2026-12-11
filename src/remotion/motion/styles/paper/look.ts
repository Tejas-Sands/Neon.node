// ============================================================================
// styles/paper/look.ts — seed -> look for the Paper style.
// ----------------------------------------------------------------------------
// An editorial page assembled by hand: light paper stock, print ink, cut and
// torn paper, a highlighter and a rubber stamp.
//
// MOTION LANGUAGE (every scene, the stage and the captions obey this)
//   Main easing   cubic-bezier(0.4, 0, 0.2, 1) — EASE.inOut — and every moving
//                 thing is held "on twos": its position only changes on every
//                 second frame (kit.tsx `two` / `ent`).
//   Base unit     15 frames for a move; a draw-on (marker, rule) is one unit;
//                 a stamp press is half a unit (four steps).
//   Stagger       4 frames between siblings (lines, rows, bars).
//   Handling      a moving element carries a small per-step rotation wobble
//                 that decays to nothing as it lands (kit.tsx `wob`). Nothing
//                 fades: things are put down, nudged straight and then HOLD.
//   Transitions   page slide, tear, fold — a new sheet over the old one, the
//                 old sheet ripped in two, the old sheet folded shut. Never on
//                 frame 0.
//   Signature     the highlighter swipe (numbers first), torn clippings with a
//                 soft shadow, the rubber stamp with uneven ink.
//   Texture       static paper grain and mottle tiles, a static halftone
//                 field. Nothing textured is recomputed per frame.
//   Captions      a strip of label tape; the marker highlights the word being
//                 spoken.
//
// Colour: a paper stock and two inks per video. The second ink (accent) is
// used for marks only — highlights, rules, ticks, rings, tape. Text is set in
// the first ink, or in accentInk (a text-safe shade of the second) for stamps
// and the pen note. contrastPairs() lists every text pair actually painted.
//
// Determinism: own stream STREAM.paper; a fixed list of draws, all consumed
// unconditionally, append-only forever.
//
// Loaded by Node scripts: imports only engine/rng, engine/color and types.
// ============================================================================
import { mix, parseColor, toHex } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, hash, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface PaperPalette {
  name: string;
  /** The page stock. */
  paper: string;
  /** Under the pages (seen only at a page's edge mid-transition). */
  desk: string;
  /** Clippings, index cards, the notepad, label tape. */
  card: string;
  /** First ink: all body and display text. */
  ink: string;
  /** First ink, thinned: secondary text. Still clears 7:1 on paper. */
  inkSoft: string;
  /** Second ink — marks only (rules, rings, ticks, tape), never text. */
  accent: string;
  /** Marks drawn on card stock (the second ink, or its stand-in). */
  markCard: string;
  /** Text-safe shade of the second ink: stamps, the pen note, letters. */
  accentInk: string;
  /** Highlighter over the page stock. */
  marker: string;
  /** Highlighter over card stock. */
  markerCard: string;
}

// Six paper + two-ink sets. Tuned with scripts/check-motion.ts (styles): ink
// and inkSoft >= 7:1 on paper and card, accentInk >= 4.5:1 on both, ink >= 7:1
// on every highlighter colour (flat and multiplied into the stock).
export const PALETTES: PaperPalette[] = [
  {
    name: "cream-black-vermilion",
    paper: "#f0e8d6", desk: "#b9ad94", card: "#fbf7ec",
    ink: "#16130f", inkSoft: "#423e37",
    accent: "#e2401c", markCard: "#e2401c", accentInk: "#b52d10",
    marker: "#ff9a7a", markerCard: "#ff9a7a",
  },
  {
    name: "newsprint-navy-mustard",
    paper: "#e4e0d4", desk: "#aaa698", card: "#f5f2ea",
    ink: "#14213d", inkSoft: "#354055",
    accent: "#e3a700", markCard: "#e3a700", accentInk: "#7a5200",
    marker: "#f7cb45", markerCard: "#f7cb45",
  },
  {
    name: "salmon-ink-teal",
    paper: "#f5cdb8", desk: "#c79a84", card: "#fdeee3",
    ink: "#1b1a1c", inkSoft: "#3a3332",
    accent: "#0f8f88", markCard: "#0f8f88", accentInk: "#0b5f5a",
    marker: "#8fe3d8", markerCard: "#8fe3d8",
  },
  {
    name: "kraft-black-white",
    paper: "#cdab7c", desk: "#8f744c", card: "#f8f3e8",
    ink: "#14110d", inkSoft: "#231d15",
    // White paint: it reads on the kraft stock but not on a white card, so on
    // card the marks switch to a dark kraft pencil and the highlighter to the
    // kraft tone itself.
    accent: "#fffaf0", markCard: "#a8783a", accentInk: "#14110d",
    marker: "#fffaf0", markerCard: "#dcbf92",
  },
  {
    name: "mint-forest-coral",
    paper: "#d7e9d9", desk: "#9bb5a0", card: "#f1f8f0",
    ink: "#0f3023", inkSoft: "#274639",
    accent: "#ff6f59", markCard: "#ff6f59", accentInk: "#ad3a24",
    marker: "#ffc0b0", markerCard: "#ffc0b0",
  },
  {
    name: "white-cobalt-red",
    paper: "#f3f1ea", desk: "#b4b2aa", card: "#ffffff",
    ink: "#12297f", inkSoft: "#2d418c",
    accent: "#e3262f", markCard: "#e3262f", accentInk: "#c01f27",
    marker: "#ffbdbd", markerCard: "#ffbdbd",
  },
];

/** display + body (+ its italic) + typewriter label: always drawn together. */
export interface Pairing {
  name: string;
  display: FaceKey;
  body: FaceKey;
  /** Large italic (slam, deck): the body's italic, or the display's own. */
  italic: FaceKey;
  label: FaceKey;
  /** Display leading (line-height / font-size). */
  lh: number;
  /** Display tracking, em. */
  track: number;
  /** Optical size factor: light or narrow faces are set larger. */
  k: number;
  /** Label tracking when set in capitals, em. */
  labelTrack: number;
}

export const PAIRINGS: Pairing[] = [
  { name: "fraunces", display: "Fraunces-900", body: "Newsreader-500", italic: "Newsreader-500i", label: "SpecialElite-400", lh: 1.02, track: -0.012, k: 1, labelTrack: 0.06 },
  { name: "playfair", display: "PlayfairDisplay-800", body: "SourceSerif4-500", italic: "SourceSerif4-500i", label: "CourierPrime-700", lh: 1.06, track: -0.008, k: 1.04, labelTrack: 0.06 },
  { name: "dm-serif", display: "DMSerifDisplay-400", body: "IBMPlexSerif-500", italic: "IBMPlexSerif-500i", label: "IBMPlexMono-500", lh: 1.04, track: -0.004, k: 1.1, labelTrack: 0.08 },
  { name: "instrument", display: "InstrumentSerif-400", body: "Newsreader-500", italic: "InstrumentSerif-400i", label: "SpaceMono-400", lh: 0.98, track: -0.012, k: 1.26, labelTrack: 0.05 },
  { name: "bodoni", display: "BodoniModa-800", body: "LibreCaslonText-400", italic: "LibreCaslonText-400i", label: "CourierPrime-700", lh: 1.06, track: -0.01, k: 1, labelTrack: 0.06 },
  { name: "gloock", display: "Gloock-400", body: "SourceSerif4-500", italic: "SourceSerif4-500i", label: "SpecialElite-400", lh: 1.03, track: -0.006, k: 1.04, labelTrack: 0.06 },
  { name: "young", display: "YoungSerif-400", body: "Bitter-500", italic: "Bitter-500i", label: "IBMPlexMono-500", lh: 1.08, track: -0.008, k: 1, labelTrack: 0.08 },
];

export type CutKind = "slide" | "tear" | "fold";
export type HiShape = "block" | "low" | "slant";
export type HalftonePlace = "foot" | "corner" | "edge" | "head";
export type Masthead = "rules" | "flag" | "box";
export type RuleStyle = "double" | "thick-thin" | "bold";
export type Align = "left" | "center";

const CUT_POOLS: CutKind[][] = [
  ["slide", "tear"],
  ["slide", "fold"],
  ["tear", "fold"],
  ["slide", "tear", "fold"],
  ["tear", "slide", "slide"],
  ["fold", "slide", "tear"],
];

export interface PaperLook {
  palette: PaperPalette;
  type: Pairing;
  /** Transition subset this video cuts with. */
  cuts: CutKind[];
  /** Highlighter stroke: full band, low band, slanted band. */
  hiShape: HiShape;
  /** Scale on the per-step rotation wobble (0.6..1.4). */
  jitter: number;
  /** Where the page's halftone field sits. */
  halftone: HalftonePlace;
  /** Secondary line as a pen note in the margin (Caveat). */
  note: boolean;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Seed for the planner's filler choice and per-element salts. */
  kindSalt: number;
  align: Align;
  masthead: Masthead;
  rule: RuleStyle;
  /** Rubber-stamp tilt, degrees (-9..-4 or 4..9). */
  stampTilt: number;
  /** Side a sliding page comes in from. */
  slideFrom: "right" | "bottom";
}

export function deriveLook(seed: number): PaperLook {
  const rng = lookRng(seed, STREAM.paper);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPal = rng();
  const rType = rng();
  const rCut = rng();
  const rHi = rng();
  const rJit = rng();
  const rHalf = rng();
  const rNote = rng();
  const rScale = rng();
  const rSalt = rng();
  const rAlign = rng();
  const rMast = rng();
  const rRule = rng();
  const rTilt = rng();
  const rSlide = rng();
  return {
    palette: pickOf(PALETTES, rPal),
    type: pickOf(PAIRINGS, rType),
    cuts: pickOf(CUT_POOLS, rCut),
    hiShape: pickOf<HiShape>(["block", "block", "low", "slant"], rHi),
    jitter: 0.6 + rJit * 0.8,
    halftone: pickOf<HalftonePlace>(["foot", "corner", "edge", "head"], rHalf),
    note: rNote < 0.45,
    typeScale: 0.94 + rScale * 0.12,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    align: pickOf<Align>(["left", "left", "center"], rAlign),
    masthead: pickOf<Masthead>(["rules", "flag", "box"], rMast),
    rule: pickOf<RuleStyle>(["double", "thick-thin", "bold"], rRule),
    stampTilt: (rTilt < 0.5 ? -1 : 1) * (4 + (rTilt < 0.5 ? rTilt * 2 : (rTilt - 0.5) * 2) * 5),
    slideFrom: pickOf<"right" | "bottom">(["right", "right", "bottom"], rSlide),
  };
}

/** Transition into scene `i` (i >= 1): drawn from the video's subset, never
 * the same kind twice running when the subset allows it. */
export function cutInto(look: PaperLook, i: number): CutKind {
  const pool = look.cuts;
  const at = (k: number) => pool[Math.min(pool.length - 1, Math.floor(hash(look.kindSalt + 101, k) * pool.length))];
  let prev: CutKind | null = null;
  let cur: CutKind = pool[0];
  for (let k = 1; k <= i; k++) {
    cur = at(k);
    if (cur === prev) cur = pool[(pool.indexOf(cur) + 1) % pool.length];
    prev = cur;
  }
  return cur;
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that do not come from
// the script (besides the channel name, the alert label, the scene index and
// total, and option letters).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

const multiply = (a: string, b: string): string => {
  const x = parseColor(a);
  const y = parseColor(b);
  return toHex([(x[0] * y[0]) / 255, (x[1] * y[1]) / 255, (x[2] * y[2]) / 255, 1]);
};

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: PaperLook): ContrastPair[] => {
  const p = look.palette;
  return [
    { fg: p.ink, bg: p.paper, min: 7, what: "ink on paper" },
    { fg: p.ink, bg: p.card, min: 7, what: "ink on card" },
    { fg: p.inkSoft, bg: p.paper, min: 7, what: "soft ink on paper" },
    { fg: p.inkSoft, bg: p.card, min: 7, what: "soft ink on card" },
    // Inverse label strips, the alert index card, the boxed nameplate.
    { fg: p.paper, bg: p.ink, min: 7, what: "paper on ink" },
    { fg: p.card, bg: p.ink, min: 7, what: "card on ink" },
    // Highlighted words stay in the first ink. The bar is painted flat when
    // its line is an isolated layer and multiplied into the stock otherwise.
    { fg: p.ink, bg: p.marker, min: 7, what: "ink on highlighter (paper)" },
    { fg: p.ink, bg: multiply(p.marker, p.paper), min: 7, what: "ink on highlighter multiplied into paper" },
    { fg: p.ink, bg: p.markerCard, min: 7, what: "ink on highlighter (card)" },
    { fg: p.ink, bg: multiply(p.markerCard, p.card), min: 7, what: "ink on highlighter multiplied into card" },
    // Stamps, the pen note, option letters.
    { fg: p.accentInk, bg: p.paper, min: 4.5, what: "accent ink on paper" },
    { fg: p.accentInk, bg: p.card, min: 4.5, what: "accent ink on card" },
    // The halftone field sits under page text at low strength.
    { fg: p.ink, bg: mix(p.paper, p.ink, 0.1), min: 7, what: "ink on paper under the halftone field" },
  ];
};
