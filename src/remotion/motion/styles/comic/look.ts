// ============================================================================
// styles/comic/look.ts — seed -> look for the Comic style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        a comic page: every scene is a page of panels (thick ink
//                borders, pale flat tints, Ben-Day dots) separated by white
//                gutters; the key number gets focus lines; labels and the
//                narration sit in rectangular narration boxes. Never speech
//                balloons and never sound words: nobody is given words.
//   Ground       the white page (white, newsprint or cool white by seed).
//   Easing       cubic-bezier(0.2, 1.4, 0.4, 1): a fast arrival with a small
//                overshoot, and a 2-frame impact hold on first contact (the
//                move freezes on the frame it hits, then settles).
//   Base unit    8 frames. Stagger 3 frames.
//   Transitions  the next page slams in over the last one (scaled up and
//                turned a little, it lands with the overshoot); out of a
//                hook or a slam, the camera may first dive through a counter
//                of the headline (engine/fx ZoomThroughWrap).
//   Signature    focus lines on the key number, narration boxes, Ben-Day
//                dots, lettering with an ink outline and a hard ink drop.
//   Captions     a yellow narration box; the spoken word in the deep accent.
//   Hold         once arrived, a page rests.
//
// Distinct from every live style: nothing else tiles the content area into
// bordered panels with gutters, and nothing else uses dots or focus lines.
// Distinct from Brutal: panels fill the page edge to edge in tiers (no
// floating cards, no offset card shadows, no coloured ground).
//
// Determinism: own RNG stream (STREAM.comic). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data only.
// ============================================================================
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

/** The ink: borders, focus lines, lettering outlines and type. */
export const INK = "#161616";
export const WHITE = "#ffffff";

export interface Page {
  name: string;
  bg: string;
}

export const PAGES: Page[] = [
  { name: "white", bg: "#ffffff" },
  { name: "newsprint", bg: "#fbf6ea" },
  { name: "cool", bg: "#f5f8fc" },
];

/** A panel colour: the pale flat tint, and the stronger colour its Ben-Day
 * dots are printed in. Both clear 7:1 under the ink (text may sit on dots). */
interface Tint {
  tint: string;
  dot: string;
}

const T: Record<string, Tint> = {
  yellow: { tint: "#fff1a6", dot: "#ffd447" },
  cyan: { tint: "#cfeefc", dot: "#62c6f0" },
  pink: { tint: "#ffd5e5", dot: "#ff8dbd" },
  green: { tint: "#d6f5cc", dot: "#8edc78" },
  orange: { tint: "#ffdfbd", dot: "#ffad63" },
  violet: { tint: "#e4dbff", dot: "#b6a0ff" },
};

/** The strong accent (lettering fill, outlined in ink) and its deep shade
 * (the spoken word on the yellow narration box). */
const A = {
  red: { accent: "#e8262d", deep: "#b0101f" },
  blue: { accent: "#1d5fd6", deep: "#1a49b8" },
  magenta: { accent: "#d81b7c", deep: "#a8125f" },
};

export interface ComicSet {
  name: string;
  tints: Tint[];
  accent: string;
  deep: string;
}

export const SETS: ComicSet[] = [
  { name: "process", tints: [T.yellow, T.cyan, T.pink, T.green], ...A.red },
  { name: "pop", tints: [T.cyan, T.yellow, T.pink, T.violet], ...A.magenta },
  { name: "sunday", tints: [T.yellow, T.orange, T.cyan, T.green], ...A.blue },
  { name: "golden", tints: [T.orange, T.yellow, T.violet, T.cyan], ...A.red },
  { name: "cool", tints: [T.cyan, T.violet, T.green, T.yellow], ...A.magenta },
  { name: "bright", tints: [T.pink, T.yellow, T.cyan, T.green], ...A.blue },
];

/** Narration-box yellows. */
export const BOXES = ["#ffe24a", "#ffd43b"];

// ---------------------------------------------------------------------------
// Type pairings: a lettering face for display and numbers, Comic Neue for
// the narration and copy. All passed the font proof.
// ---------------------------------------------------------------------------
export interface ComicPairing {
  name: string;
  display: FaceKey;
  num: FaceKey;
  copy: FaceKey;
  /** Display line-height. */
  lh: number;
  /** Display tracking, em. */
  track: number;
}

export const PAIRINGS: ComicPairing[] = [
  { name: "bangers", display: "Bangers-400", num: "Bangers-400", copy: "ComicNeue-700", lh: 0.98, track: 0.02 },
  { name: "luckiest", display: "LuckiestGuy-400", num: "LuckiestGuy-400", copy: "ComicNeue-700", lh: 1.06, track: 0.01 },
  { name: "mixed", display: "Bangers-400", num: "LuckiestGuy-400", copy: "ComicNeue-700", lh: 0.98, track: 0.02 },
];

/** The hook: one splash panel, or the headline's panel over the deck's. */
export type HookMode = "splash" | "tiers";

export interface ComicLook {
  page: Page;
  /** The video's panel colours, rotated by seed; tints[0] is the hook's. */
  tints: Tint[];
  accent: string;
  deep: string;
  /** The narration box's yellow. */
  box: string;
  pairing: ComicPairing;
  /** White gutter between panels, px. */
  gutter: number;
  /** Panel border, px. */
  line: number;
  /** Ben-Day dot pitch and radius, px. */
  dot: { pitch: number; r: number };
  /** Focus lines per panel. */
  rays: number;
  hook: HookMode;
  /** Which way an incoming page is turned as it slams in. */
  side: 1 | -1;
  /** How far the versus seam slants across the page, px. */
  slant: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Whether cuts out of a hook or a slam dive through a counter first. */
  zoom: boolean;
}

export function deriveLook(seed: number): ComicLook {
  const rng = lookRng(seed, STREAM.comic);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPage = rng();
  const rSet = rng();
  const rRot = rng();
  const rBox = rng();
  const rPair = rng();
  const rGutter = rng();
  const rLine = rng();
  const rPitch = rng();
  const rDotR = rng();
  const rRays = rng();
  const rHook = rng();
  const rSide = rng();
  const rSlant = rng();
  const rScale = rng();
  const rSalt = rng();
  const rZoom = rng();
  const set = pickOf(SETS, rSet);
  const rot = Math.floor(rRot * set.tints.length) % set.tints.length;
  const pitch = 14 + Math.floor(rPitch * 4) * 2;
  return {
    page: pickOf(PAGES, rPage),
    tints: [...set.tints.slice(rot), ...set.tints.slice(0, rot)],
    accent: set.accent,
    deep: set.deep,
    box: pickOf(BOXES, rBox),
    pairing: pickOf(PAIRINGS, rPair),
    gutter: pickOf([16, 22, 28], rGutter),
    line: rLine < 0.5 ? 6 : 8,
    dot: { pitch, r: Math.round(pitch * (0.26 + rDotR * 0.08) * 10) / 10 },
    rays: 44 + Math.floor(rRays * 4) * 8,
    hook: rHook < 0.55 ? "splash" : "tiers",
    side: rSide < 0.5 ? 1 : -1,
    slant: 50 + Math.round(rSlant * 60),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    zoom: rZoom < 0.65,
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

/** Text/background pairs this style paints. */
export const contrastPairs = (look: ComicLook): ContrastPair[] => [
  { fg: INK, bg: look.page.bg, min: 7, what: "ink on the page (gutters, chrome)" },
  { fg: INK, bg: look.box, min: 7, what: "ink on a narration box (and the captions)" },
  { fg: look.deep, bg: look.box, min: 4.5, what: "the spoken word on the caption box" },
  ...look.tints.map((t, i) => ({ fg: INK, bg: t.tint, min: 7, what: `ink on panel tint ${i}` })),
  ...look.tints.map((t, i) => ({ fg: INK, bg: t.dot, min: 7, what: `ink over the dots of tint ${i}` })),
  ...look.tints.map((t, i) => ({ fg: look.accent, bg: t.tint, min: 3, what: `ink-outlined accent lettering on tint ${i}` })),
  { fg: WHITE, bg: look.accent, min: 3, what: "a giant number on a solid accent shape (moves)" },
  { fg: WHITE, bg: INK, min: 7, what: "white on solid ink (ordinals, VS)" },
  { fg: INK, bg: WHITE, min: 7, what: "ink on a white box (option letters, quote box)" },
];
