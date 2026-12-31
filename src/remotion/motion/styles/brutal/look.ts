// ============================================================================
// styles/brutal/look.ts — seed -> look for the Brutal style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        neo-brutalist cards: bright flat fills, thick ink outlines
//                (6px), hard offset ink shadows (no blur), set on a flat
//                bright ground. Content is grouped in cards like a bento
//                grid; small labels are stickers slapped on at an angle.
//   Ground       one flat bright colour (cream, lilac or mint by seed).
//   Easing       slams: a card drops into place in 4 frames, accelerating
//                (it hits, it doesn't glide), and on impact presses into
//                its shadow, popping back up over 3 frames.
//   Base unit    6 frames. Stagger 2 frames.
//   Transitions  the next scene is a whole page (ground, ink edge, hard
//                shadow) sliding over the last one at a hard angle and
//                straightening as it lands.
//   Signature    press-down on beats (a card or button pushed into its
//                shadow), stickers, cards of different fills.
//   Captions     an outlined white card with a hard shadow; the spoken word
//                sits on a fill block.
//   Hold         once arrived, a scene rests.
//
// Distinct from Poster: type always sits in or beside cards with outlines
// and shadows; nothing is full-bleed type, and the ground never changes.
//
// Determinism: own RNG stream (STREAM.brutal). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data only.
// ============================================================================
import { mix } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

/** The ink: outlines, shadows and type. */
export const INK = "#111111";
/** The neutral card. */
export const WHITE = "#ffffff";

export interface Ground {
  name: string;
  bg: string;
}

export const GROUNDS: Ground[] = [
  { name: "cream", bg: "#fff3df" },
  { name: "lilac", bg: "#e7defe" },
  { name: "mint", bg: "#d3f5e3" },
];

/** Card fills: every one clears 7:1 under the ink. */
const C = {
  yellow: "#ffd23f",
  pink: "#ff9ecf",
  sky: "#8fd3ff",
  orange: "#ffb057",
  lime: "#c6f45c",
  violet: "#c3a6ff",
  coral: "#ff9a8b",
  aqua: "#7fe7d9",
  blue: "#8ab4ff",
  green: "#8be28b",
  peach: "#ffc7a6",
} as const;

export const CARD_SETS: { name: string; fills: string[] }[] = [
  { name: "candy", fills: [C.yellow, C.pink, C.sky, C.orange] },
  { name: "pop", fills: [C.lime, C.violet, C.coral, C.aqua] },
  { name: "sunny", fills: [C.yellow, C.blue, C.coral, C.green] },
  { name: "fresh", fills: [C.orange, C.aqua, C.violet, C.lime] },
  { name: "bubble", fills: [C.pink, C.yellow, C.aqua, C.blue] },
  { name: "peachy", fills: [C.peach, C.sky, C.lime, C.pink] },
];

// ---------------------------------------------------------------------------
// Type pairings: a heavy display face, Space Grotesk for copy, and its bold
// for stickers and chrome. All passed the font proof.
// ---------------------------------------------------------------------------
export interface BrutalPairing {
  name: string;
  display: FaceKey;
  copy: FaceKey;
  sticker: FaceKey;
  /** Display line-height. */
  lh: number;
  /** Display tracking, em. */
  track: number;
}

export const PAIRINGS: BrutalPairing[] = [
  { name: "archivo", display: "ArchivoBlack-400", copy: "SpaceGrotesk-500", sticker: "SpaceGrotesk-700", lh: 1.04, track: -0.01 },
  { name: "dela", display: "DelaGothicOne-400", copy: "SpaceGrotesk-500", sticker: "SpaceGrotesk-700", lh: 1.12, track: 0 },
  { name: "mono", display: "RubikMonoOne-400", copy: "SpaceGrotesk-500", sticker: "SpaceGrotesk-700", lh: 1.1, track: -0.02 },
];

/** How the hook is laid out: one card, or a bento of a headline card over
 * a row of a deck card and a colour block. */
export type HookMode = "card" | "bento";

export interface BrutalLook {
  ground: Ground;
  /** The video's card fills, rotated by seed; fills[0] is the accent. */
  fills: string[];
  pairing: BrutalPairing;
  /** Hard shadow offset, px (dx may point left or right; dy is down). */
  shadow: { dx: number; dy: number };
  /** Card corner radius, px. */
  radius: number;
  hook: HookMode;
  /** Sticker tilt, degrees (its sign alternates scene to scene). */
  tilt: number;
  /** Which way pages slide in from: 1 = from the right, -1 = from the left. */
  side: 1 | -1;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Progress chrome: squares or a count pill. */
  chrome: "squares" | "count";
}

export function deriveLook(seed: number): BrutalLook {
  const rng = lookRng(seed, STREAM.brutal);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rGround = rng();
  const rSet = rng();
  const rRot = rng();
  const rPair = rng();
  const rShadow = rng();
  const rDir = rng();
  const rRadius = rng();
  const rHook = rng();
  const rTilt = rng();
  const rSide = rng();
  const rScale = rng();
  const rSalt = rng();
  const rChrome = rng();
  const set = pickOf(CARD_SETS, rSet).fills;
  const rot = Math.floor(rRot * set.length) % set.length;
  const s = rShadow < 0.5 ? 10 : 14;
  return {
    ground: pickOf(GROUNDS, rGround),
    fills: [...set.slice(rot), ...set.slice(0, rot)],
    pairing: pickOf(PAIRINGS, rPair),
    shadow: { dx: rDir < 0.7 ? s : -s, dy: s },
    radius: pickOf([0, 12, 22], rRadius),
    hook: rHook < 0.5 ? "card" : "bento",
    tilt: Math.round((2.5 + rTilt * 3.5) * 10) / 10,
    side: rSide < 0.5 ? 1 : -1,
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

/** The paler half of a takeover's two-tone pattern (moves.tsx). */
export const tintOf = (look: BrutalLook, i: number) => mix(look.fills[i], WHITE, 0.45);

/** Text/background pairs this style paints: ink type on the ground, on the
 * white card and on every fill; white type on solid ink (ordinal tiles,
 * the VS sticker, an alert sticker). */
export const contrastPairs = (look: BrutalLook): ContrastPair[] => [
  { fg: INK, bg: look.ground.bg, min: 7, what: "ink on the ground" },
  { fg: INK, bg: WHITE, min: 7, what: "ink on a white card (and the caption card)" },
  ...look.fills.map((bg, i) => ({ fg: INK, bg, min: 7, what: `ink on fill ${i}` })),
  ...look.fills.map((_, i) => ({ fg: INK, bg: tintOf(look, i), min: 7, what: `ink on the pale half of pattern ${i}` })),
  { fg: WHITE, bg: INK, min: 7, what: "white on solid ink (ordinals, VS, alert)" },
  { fg: INK, bg: look.fills[0], min: 7, what: "the spoken word on its fill block" },
];
