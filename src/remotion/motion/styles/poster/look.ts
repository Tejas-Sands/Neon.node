// ============================================================================
// styles/poster/look.ts — seed -> look for the Poster style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene is held to this)
//
//   World        flat colour fields. Two or three colours per video, no glow,
//                no gradients, no shadows, no blur, no texture.
//   Main easing  cubic-bezier(0.16, 1, 0.3, 1), hard: most of a move happens
//                in its first three frames, then it creeps into place.
//                No overshoot, no bounce, no fades.
//   Base unit    8 frames. Type and small blocks move in one unit; anything
//                that crosses the frame (cut wipes, inversions, bars) takes
//                two units (16f); a flap of a split-flap digit is a quarter
//                unit (2f).
//   Stagger      2 frames between grouped elements, top to bottom.
//   Entrances    text comes out from behind a block edge: an overflow-hidden
//                line box with the line translating in. Blocks grow from an
//                edge. Nothing fades, nothing scales up from nothing.
//   Transitions  one family: a full-frame colour-block wipe. Each scene uses
//                the next permutation of the palette (ground / ink / accent),
//                so every cut is a colour change. The new field is led across
//                the frame by a bar of the third colour.
//   Hold         snap, then dead still. The only things that move while a
//                scene is being read are the caption's active word, the
//                progress rule in the masthead and (stamp only) the seal's
//                slow turn.
//   Signature    type as the image: stacked headline blocks, every line
//                fitted to the column so the block is justified on both
//                edges; one line knocked out of an accent block; one
//                oversized, cropped numeral or icon behind the text.
//   Captions     a solid block, the active word inverted.
//
// Determinism: own RNG stream STREAM.poster, a FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: it imports only engine/rng,
// engine/color and types. No React, no Remotion, no fonts.
// ============================================================================
import { contrastRatio, mix } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { Beat, ContrastPair } from "../../engine/types";

// --- Timing -----------------------------------------------------------------
/** Base timing unit, frames. */
export const U = 8;
/** Stagger between grouped elements, frames. */
export const STAG = 2;
/** Full-frame moves (cut wipes, inversions) take two units. */
export const WIPE = 2 * U;
/** Scene 0 starts this many frames before the video: the hook's headline,
 * tag and accent block have landed and are still on frame 0 (the cover). */
export const HOOK_ENTER = -24;
/** Reveal / payoff: the frame inverts this many frames into the scene. Far
 * enough from the cut that the two full-frame changes are half a second
 * apart (flash limit: under three per second). */
export const INVERT_AT = 18;
/** Smallest gap between two full-frame colour changes, frames. */
export const FLASH_GAP = 15;
/** Versus: the lower half's block starts rising this many frames in. */
export const VERSUS_HALF_AT = 12;

// --- Colour -----------------------------------------------------------------
/** One permutation of the palette: what a scene paints with. */
export interface Scheme {
  /** The field. */
  ground: string;
  /** Text and rules on the ground (>= 7:1). Also the colour of solid blocks,
   * which carry `ground`-coloured text. */
  ink: string;
  /** Third colour, for blocks. Equal to `ink` in a two-colour palette. */
  accent: string;
  /** Text on an accent block. */
  onAccent: string;
  /** True when onAccent/accent clears 7:1, so labels and body may sit on an
   * accent block; otherwise accent blocks carry display type >= 80px only. */
  accentBody: boolean;
  /** Accent-coloured text on the ground when that clears 4.5:1, else ink. */
  accentInk: string;
  /** Colour of the oversized element behind text: ink stays >= 7:1 on it.
   * "" when no colour is both visible and safe (then nothing is drawn). */
  ghost: string;
  /** Colour of solid hero shapes (icon silhouette, seal): the accent when it
   * reads against the ground, else ink. */
  shape: string;
  /** Text on a `shape`-coloured block. */
  onShape: string;
}

const BODY = 7;
const ACCENT_TEXT = 4.5;
const DISPLAY = 3;
/** A ghost must differ from the ground at least this much to be worth drawing. */
const GHOST_VISIBLE = 1.14;
/** Head-room kept above the body floor for text over a ghost. */
const GHOST_BODY = 7.25;

function ghostOf(ground: string, ink: string, accent: string): string {
  // The accent itself, when ink still reads on it as body text.
  if (accent !== ink && contrastRatio(ink, accent) >= GHOST_BODY && contrastRatio(accent, ground) >= GHOST_VISIBLE) return accent;
  // Otherwise the strongest screen tint of the ink that keeps body contrast.
  for (let t = 0.16; t >= 0.03; t -= 0.01) {
    const tint = mix(ground, ink, t);
    if (contrastRatio(ink, tint) >= GHOST_BODY) return contrastRatio(tint, ground) >= GHOST_VISIBLE ? tint : "";
  }
  return "";
}

/** Build a scheme from a ground, an ink and (three-colour palettes) the
 * remaining colour. Pure. */
export function makeScheme(ground: string, ink: string, third?: string): Scheme {
  const accent = third ?? ink;
  const onAccent = third ? (contrastRatio(ink, accent) >= contrastRatio(ground, accent) ? ink : ground) : ground;
  const shape = third && contrastRatio(accent, ground) >= 2.5 ? accent : ink;
  return {
    ground,
    ink,
    accent,
    onAccent,
    accentBody: contrastRatio(onAccent, accent) >= BODY,
    accentInk: contrastRatio(accent, ground) >= ACCENT_TEXT ? accent : ink,
    ghost: ghostOf(ground, ink, accent),
    shape,
    onShape: shape === accent ? onAccent : ground,
  };
}

/** The same colours with ground and ink swapped: the in-scene inversion. */
export const invert = (s: Scheme): Scheme => makeScheme(s.ink, s.ground, s.accent === s.ink ? undefined : s.accent);

interface PaletteDef {
  name: string;
  /** dark, light, and optionally a bright third. */
  colors: string[];
  /** [ground, ink] index pairs in rotation order; neighbours (and the wrap)
   * never share a ground, so every cut changes the field. */
  order: [number, number][];
}

// Two- and three-colour sets. Every [ground, ink] pair listed clears 7:1
// (checked on 400 seeds by scripts/check-motion.ts through contrastPairs).
// Darks stay at or above #0a...: frame corners are never pure black.
const PALETTES: PaletteDef[] = [
  // black / paper / signal red: red is too mid-toned to carry body text, so
  // it only ever appears as a block.
  { name: "signal", colors: ["#101010", "#f3ede0", "#ff4b1f"], order: [[0, 1], [1, 0]] },
  // black / taxi yellow / white
  { name: "taxi", colors: ["#111111", "#ffffff", "#ffd000"], order: [[2, 0], [0, 1], [1, 0], [0, 2]] },
  // ultramarine / cream / yellow
  { name: "cobalt", colors: ["#1420a6", "#f4efe2", "#ffd23c"], order: [[0, 1], [1, 0], [0, 2], [2, 0]] },
  // black / acid lime (two colours)
  { name: "acid", colors: ["#0e0e0e", "#c8f52e"], order: [[1, 0], [0, 1]] },
  // navy / paper / riso pink
  { name: "riso", colors: ["#12123f", "#f6f1e6", "#ff94bd"], order: [[2, 0], [0, 1], [1, 0], [0, 2]] },
  // forest / cream / tangerine
  { name: "forest", colors: ["#0a2e23", "#efe9d6", "#ffa347"], order: [[0, 1], [1, 0], [0, 2], [2, 0]] },
  // violet / yellow (two colours)
  { name: "grape", colors: ["#330c8c", "#ffd60a"], order: [[0, 1], [1, 0]] },
  // deep teal / white / aqua
  { name: "pool", colors: ["#062a3a", "#ffffff", "#74e4e0"], order: [[2, 0], [0, 1], [1, 0], [0, 2]] },
];

const schemesOf = (p: PaletteDef): Scheme[] =>
  p.order.map(([g, k]) => makeScheme(p.colors[g], p.colors[k], p.colors.length > 2 ? p.colors[3 - g - k] : undefined));

// --- Type -------------------------------------------------------------------
export type FaceWidth = "condensed" | "regular" | "wide";

export interface Pairing {
  display: FaceKey;
  label: FaceKey;
  /** Condensed faces go tall, wide faces eat the measure: layouts ask. */
  width: FaceWidth;
}

// display + label, as the spec pairs them.
const PAIRINGS: Pairing[] = [
  { display: "ArchivoBlack-400", label: "Archivo-600", width: "regular" },
  { display: "Anton-400", label: "InterTight-600", width: "condensed" },
  { display: "BebasNeue-400", label: "SpaceGrotesk-600", width: "condensed" },
  { display: "BigShoulders-900", label: "InterTight-600", width: "condensed" },
  { display: "LeagueGothic-400", label: "HankenGrotesk-600", width: "condensed" },
  { display: "Syne-800", label: "Syne-600", width: "wide" },
  { display: "Unbounded-900", label: "SpaceGrotesk-600", width: "wide" },
  { display: "DelaGothicOne-400", label: "Epilogue-600", width: "wide" },
];

// --- Structure --------------------------------------------------------------
/** Cut-wipe direction family. side: left/right alternate; drop: down/up
 * alternate; turn: left, down, right, up; band: opens from the centre line. */
export type WipeFamily = "side" | "drop" | "turn" | "band";
export type Align = "left" | "centre";
/** What the oversized background element is in scenes that have no number of
 * their own: the scene index, the scene's icon, or nothing. */
export type GiantKind = "numeral" | "icon" | "none";
/** Kicker label: knocked out of a solid block, or bare under a heavy rule. */
export type KickerStyle = "tag" | "rule";
/** Where a line of type comes out from: under its own line box, or its side. */
export type EnterFrom = "below" | "side";

export interface PosterLook {
  palette: string;
  /** The two or three colours of this video. */
  colors: string[];
  /** Every scheme a scene can use, in rotation order. */
  schemes: Scheme[];
  /** Rotation start: scene i uses schemes[(offset + i) % schemes.length]. */
  offset: number;
  display: FaceKey;
  label: FaceKey;
  width: FaceWidth;
  wipe: WipeFamily;
  align: Align;
  giant: GiantKind;
  kicker: KickerStyle;
  enter: EnterFrom;
  /** Tilt of labels and seals, degrees (signed, 2.5..5). */
  tilt: number;
  /** Mild per-video scale on capped display sizes and labels (0.94..1.04). */
  typeScale: number;
  /** Seed for the planner's filler choice and per-scene salts. */
  kindSalt: number;
}

export function deriveLook(seed: number): PosterLook {
  const rng = lookRng(seed, STREAM.poster);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPal = rng();
  const rOff = rng();
  const rPair = rng();
  const rWipe = rng();
  const rAlign = rng();
  const rGiant = rng();
  const rKicker = rng();
  const rEnter = rng();
  const rTilt = rng();
  const rScale = rng();
  const rSalt = rng();

  const pal = pickOf(PALETTES, rPal);
  const schemes = schemesOf(pal);
  const pair = pickOf(PAIRINGS, rPair);
  return {
    palette: pal.name,
    colors: pal.colors.slice(),
    schemes,
    offset: Math.min(schemes.length - 1, Math.floor(rOff * schemes.length)),
    display: pair.display,
    label: pair.label,
    width: pair.width,
    wipe: pickOf<WipeFamily>(["side", "side", "drop", "drop", "turn", "turn", "band"], rWipe),
    align: pickOf<Align>(["left", "left", "left", "centre", "centre"], rAlign),
    giant: pickOf<GiantKind>(["numeral", "numeral", "numeral", "icon", "icon", "icon", "none"], rGiant),
    kicker: pickOf<KickerStyle>(["tag", "tag", "tag", "rule", "rule"], rKicker),
    enter: pickOf<EnterFrom>(["below", "below", "below", "side"], rEnter),
    tilt: (rTilt < 0.5 ? -1 : 1) * (2.5 + (rTilt < 0.5 ? rTilt * 2 : (rTilt - 0.5) * 2) * 2.5),
    typeScale: 0.94 + rScale * 0.1,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

/** The scheme scene `index` is planned on. Neighbouring scenes never share a
 * ground. */
export const schemeFor = (look: PosterLook, index: number): Scheme => {
  const n = look.schemes.length;
  return look.schemes[(((look.offset + index) % n) + n) % n];
};

/** The colours of the big moves' own backdrop (moves.tsx): never the hook's
 * ground, never changing within a video, and the palette's bold pair (a third
 * colour for the pattern, not a tint) when it has one. */
export function takeover(look: PosterLook): Scheme {
  const others = look.schemes.map((_, i) => schemeFor(look, i)).filter((s) => s.ground !== schemeFor(look, 0).ground);
  return others.find((s) => s.ghost !== "" && s.ghost === s.accent) ?? others[0];
}
/** The second colour of that backdrop's pattern: ink reads on it. */
export const tileOf = (s: Scheme) => s.ghost || mix(s.ground, s.ink, 0.05);

// --- Scene state shared by the scenes, the stage and the captions -----------
/** Frames at which a dial shows each of its values, and whether the field is
 * inverted while it does. Inversions are full-frame colour changes, so they
 * are thinned until they are at least FLASH_GAP frames apart, and the last
 * value always sits on the scene's own scheme (so the next cut still changes
 * the field). */
export interface DialStep {
  value: number;
  at: number;
  inverted: boolean;
}

export function dialSteps(beat: Beat): DialStep[] {
  const c = beat.content.count;
  if (!c) return [];
  const from = Math.round(c.from);
  const to = Math.round(c.to);
  const n = Math.abs(to - from) + 1;
  const dir = to >= from ? 1 : -1;
  const step = beat.dur / n;
  const out: DialStep[] = [];
  for (let k = 0; k < n; k++) out.push({ value: from + dir * k, at: Math.round(k * step), inverted: false });
  // Walk back from the end. The field flips when step k starts only if that
  // is FLASH_GAP clear of the flip after it (or the next cut) and of this
  // scene's own cut; the last value is never inverted.
  let nextChange = beat.dur;
  let flips = 0;
  for (let k = n - 1; k >= 1; k--) {
    out[k].inverted = flips % 2 === 1;
    if (nextChange - out[k].at >= FLASH_GAP && out[k].at >= FLASH_GAP) {
      flips++;
      nextChange = out[k].at;
    }
  }
  out[0].inverted = flips % 2 === 1;
  return out;
}

/** Index of the dial step on screen at scene-local frame f. */
export const dialIndexAt = (steps: DialStep[], f: number): number => {
  let i = 0;
  for (let k = 0; k < steps.length; k++) if (f >= steps[k].at) i = k;
  return i;
};

/** Does this beat invert the frame at INVERT_AT? Only when there is a kicker
 * to hold the field before the inversion. */
export const invertsAt = (beat: Beat): number =>
  (beat.kind === "reveal" || beat.kind === "payoff") && beat.content.kicker && beat.dur >= INVERT_AT + 3 * U + 10 ? INVERT_AT : -1;

/** The scheme the field is on at scene-local frame f (what the masthead and
 * the caption block must read against). */
export function liveScheme(look: PosterLook, beat: Beat, f: number): Scheme {
  const base = schemeFor(look, beat.index);
  const inv = invertsAt(beat);
  if (inv >= 0) return f < inv + 2 ? invert(base) : base;
  if (beat.kind === "dial") {
    const steps = dialSteps(beat);
    if (steps.length && steps[dialIndexAt(steps, f)].inverted) return invert(base);
  }
  return base;
}

/** The scheme the caption block is drawn in at scene-local frame f: the live
 * scheme, flipped where the caption band lies on an ink field (the lower
 * half of a versus). The block is always `ink` with `ground` text. */
export function captionScheme(look: PosterLook, beat: Beat, f: number): Scheme {
  const live = liveScheme(look, beat, f);
  return beat.kind === "versus" && f >= VERSUS_HALF_AT + 4 ? invert(live) : live;
}

// --- Chrome vocabulary ------------------------------------------------------
// The only words this style prints that do not come from the script (plus
// the channel name, the scene index and total, option letters and ordinals).
export const CHROME_WORDS: readonly string[] = ["VS", "VIA", "/"];

// --- Contrast ---------------------------------------------------------------
/** Every text/background pair a scene of this look can paint: each scheme in
 * the rotation and its in-scene inversion. */
export const contrastPairs = (look: PosterLook): ContrastPair[] => {
  const out: ContrastPair[] = [];
  const all = look.schemes.flatMap((s) => [s, invert(s)]);
  for (const s of all) {
    out.push({ fg: s.ink, bg: s.ground, min: BODY, what: "ink on ground (labels, body, display)" });
    out.push({ fg: s.ground, bg: s.ink, min: BODY, what: "knockout on an ink block (tags, rows, captions)" });
    out.push({ fg: s.onAccent, bg: s.accent, min: s.accentBody ? BODY : DISPLAY, what: s.accentBody ? "text on an accent block (any size)" : "display type (80px+) on an accent block" });
    out.push({ fg: s.accentInk, bg: s.ground, min: ACCENT_TEXT, what: "accent-coloured text on ground" });
    out.push({ fg: s.onShape, bg: s.shape, min: DISPLAY, what: "display type (80px+) on a seal" });
    if (s.ghost) out.push({ fg: s.ink, bg: s.ghost, min: BODY, what: "ink over the oversized background element" });
    out.push({ fg: s.ink, bg: tileOf(s), min: ACCENT_TEXT, what: "giant type on the takeover's pattern" });
    out.push({ fg: s.accentInk, bg: tileOf(s), min: DISPLAY, what: "second-voice type on the takeover's pattern" });
    // The caption block is ink with ground text; its active word is a ground
    // block with ink text. Both are the first two pairs.
  }
  return out;
};
