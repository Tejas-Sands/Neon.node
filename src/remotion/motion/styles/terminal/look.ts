// ============================================================================
// styles/terminal/look.ts — seed -> look for the Terminal style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World       a CRT console: phosphor ink on near-black glass inside a
//               dark-grey bezel. The machine prints everything.
//   Easing      NONE. Nothing slides, fades or scales. A thing is either not
//               printed yet or printed; values change in whole steps.
//   Base unit   6 frames (cursor blink = 2 units on / 2 off, scroll and sync
//               roll = 1 unit, afterglow = half a unit).
//   Typing      constant rate behind ONE cursor. The rate is set from the
//               text length so a scene is fully printed by ~40% of its
//               length and then holds. The cursor is solid while it types
//               and blinks where it rests.
//   Stagger     line by line, 2-3 frames per line (look.linePer).
//   Transitions clear (cut + phosphor afterglow), scroll (old output steps
//               up and away in whole rows), sync roll (the raster loses
//               vertical hold for one unit). All stepped, never at frame 0.
//   Signature   character-grid discipline: everything sits on a 52px row
//               grid; display type comes in quarter-row sizes; bars, frames,
//               cursors and checkbox states are grid cells, not glyph art.
//   Texture     static scanline tile, text-shadow glow, soft glass vignette,
//               bezel with rounded inner corners (never pure black).
//   Captions    a status line; the active word in inverse video.
//
// Determinism: own stream STREAM.terminal; a FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: no React, Remotion or font imports.
// ============================================================================
import { mix } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, hash, lookRng, pickOf } from "../../engine/rng";
import type { Beat, BeatKind, ContrastPair } from "../../engine/types";

export interface TermPalette {
  name: string;
  /** Bezel plastic: base, lit edge, shaded edge. Never pure black. */
  bezel: string;
  bezelHi: string;
  bezelLo: string;
  /** Screen glass and its lifted centre (the raster glow). */
  glass: string;
  glassHi: string;
  /** Body phosphor. */
  ink: string;
  /** Display phosphor (the saturated tube colour). */
  hot: string;
  /** Second-level text: script labels, details. */
  dim: string;
  /** Console chrome text: prompt line, header, footer. */
  chrome: string;
  /** Non-text furniture: empty cells, quiet rules. */
  faint: string;
  accent: string;
  alert: string;
  /** Colour of the bloom around lit phosphor. */
  glow: string;
}

type RawPalette = Omit<TermPalette, "glassHi" | "faint">;

const RAW: RawPalette[] = [
  { name: "cyber", bezel: "#1c1e24", bezelHi: "#30333c", bezelLo: "#121318", glass: "#04060f", ink: "#58f0ff", hot: "#3debff", dim: "#2dbbce", chrome: "#2291a2", accent: "#ff6bd6", alert: "#ffd23b", glow: "#00d9ff" },
  { name: "red", bezel: "#221c1c", bezelHi: "#372e2d", bezelLo: "#161111", glass: "#0c0302", ink: "#ffb4a8", hot: "#ff5240", dim: "#f58a7a", chrome: "#d25a48", accent: "#fff0e6", alert: "#ffd84a", glow: "#ff2a12" },
  { name: "ice", bezel: "#1c1f22", bezelHi: "#30353a", bezelLo: "#111416", glass: "#03080d", ink: "#d9f3ff", hot: "#e6f7ff", dim: "#86b9d6", chrome: "#5f8fab", accent: "#ffb357", alert: "#ff6b7f", glow: "#6fd0ff" },
  { name: "green", bezel: "#1d211e", bezelHi: "#2f3531", bezelLo: "#121512", glass: "#020a05", ink: "#5cff95", hot: "#4dff88", dim: "#30c768", chrome: "#1f9a50", accent: "#ffe27a", alert: "#ff6b5e", glow: "#19ff6a" },
  { name: "amber", bezel: "#211e1a", bezelHi: "#36312a", bezelLo: "#151310", glass: "#0a0602", ink: "#ffc247", hot: "#ffb52b", dim: "#dc9621", chrome: "#b3741a", accent: "#fff3d6", alert: "#ff6a4a", glow: "#ff9a00" },
  { name: "blue", bezel: "#1e1f25", bezelHi: "#32343d", bezelLo: "#131419", glass: "#0b1c86", ink: "#f4f7ff", hot: "#ffffff", dim: "#bccaff", chrome: "#97a9f5", accent: "#ffe45c", alert: "#ff9d92", glow: "#9db4ff" },
];

export const PALETTES: TermPalette[] = RAW.map((p) => ({
  ...p,
  glassHi: mix(p.glass, p.ink, 0.035),
  faint: mix(p.glass, p.ink, 0.2),
}));

/** Display + body, always drawn as a pair. */
export interface Pairing {
  name: string;
  display: FaceKey;
  body: FaceKey;
}

// Two of the pixel faces offered to this style were tried and withdrawn,
// both for numerals a news reel cannot afford to misprint:
//   PixelifySans-700 — C/O and 2/8 differ by a one-pixel notch at this
//     weight ("FIRMWARE 2.4" read as 8.4);
//   Silkscreen-700   — the bold fills the counters of 4 and % ("40%" is two
//     solid blocks).
// Doto-900 stays, with its full stop drawn by kit.tsx (see `ink`).
// VT323 and Jersey 10 carry two slots each: they are the faces that read
// best at every size.
export const PAIRINGS: Pairing[] = [
  { name: "jetbrains", display: "JetBrainsMono-800", body: "JetBrainsMono-500" },
  { name: "plex", display: "IBMPlexMono-700", body: "IBMPlexMono-500" },
  { name: "jersey", display: "Jersey10-400", body: "FiraCode-500" },
  { name: "doto", display: "Doto-900", body: "DMMono-500" },
  { name: "vt323", display: "VT323-400", body: "VT323-400" },
  { name: "jersey-plex", display: "Jersey10-400", body: "IBMPlexMono-500" },
  { name: "vt323", display: "VT323-400", body: "VT323-400" },
];

export type CursorShape = "block" | "under" | "bar";
export type CutKind = "clear" | "scroll" | "roll";
export type HeaderStyle = "tabs" | "rule" | "bracket";
export type FrameStyle = "single" | "double" | "corner";
export type CellStyle = "gap" | "solid" | "slim";

export interface TermLook {
  palette: TermPalette;
  pairing: string;
  display: FaceKey;
  body: FaceKey;
  /** Nominal typing rate, characters per frame (long text types faster). */
  cpf: number;
  /** Frames per printed line. */
  linePer: number;
  cursor: CursorShape;
  /** Prompt glyph that opens every scene's prompt line. */
  prompt: string;
  /** Pool the per-boundary transition is drawn from. */
  cuts: CutKind[];
  /** Scanline darkness, 0.12..0.26. */
  scan: number;
  /** Scale on the largest display sizes, 0.9..1.1. */
  typeScale: number;
  kindSalt: number;
  header: HeaderStyle;
  frame: FrameStyle;
  cell: CellStyle;
}

const PROMPTS = [">>", "#", "::", ">", "->"] as const;

const CUT_POOLS: CutKind[][] = [
  ["clear", "scroll"],
  ["scroll", "roll"],
  ["clear", "scroll", "roll"],
  ["clear", "roll"],
  ["scroll", "clear"],
  ["clear"],
];

const RATES: { cpf: number; linePer: number }[] = [
  { cpf: 1.5, linePer: 3 },
  { cpf: 2, linePer: 3 },
  { cpf: 2, linePer: 2 },
  { cpf: 3, linePer: 2 },
];

export function deriveLook(seed: number): TermLook {
  const rng = lookRng(seed, STREAM.terminal);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rRate = rng();
  const rCuts = rng();
  const rScan = rng();
  const rPair = rng();
  const rPal = rng();
  const rPrompt = rng();
  const rCursor = rng();
  const rScale = rng();
  const rSalt = rng();
  const rHeader = rng();
  const rFrame = rng();
  const rCell = rng();

  const pairing = pickOf(PAIRINGS, rPair);
  const rate = pickOf(RATES, rRate);
  return {
    palette: pickOf(PALETTES, rPal),
    pairing: pairing.name,
    display: pairing.display,
    body: pairing.body,
    cpf: rate.cpf,
    linePer: rate.linePer,
    cursor: pickOf<CursorShape>(["block", "under", "block", "bar"], rCursor),
    prompt: pickOf(PROMPTS, rPrompt),
    cuts: pickOf(CUT_POOLS, rCuts),
    scan: Math.round((0.12 + rScan * 0.14) * 1000) / 1000,
    typeScale: Math.round((0.9 + rScale * 0.2) * 1000) / 1000,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    header: pickOf<HeaderStyle>(["bracket", "rule", "tabs"], rHeader),
    frame: pickOf<FrameStyle>(["corner", "double", "single"], rFrame),
    cell: pickOf<CellStyle>(["gap", "gap", "solid", "slim"], rCell),
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that do not come from
// the script (plus the channel name, scene numbers, elapsed time, option
// letters and the engine's alert label).
// ---------------------------------------------------------------------------
const PROMPT_WORD: Record<BeatKind, string> = {
  hook: "HEADLINE",
  ticker: "COUNT",
  dial: "TIMER",
  versus: "COMPARE",
  gates: "CHECKLIST",
  options: "OPTIONS",
  bars: "CHART",
  icon: "BRIEF",
  card: "NOTE",
  excerpt: "SOURCE",
  slam: "ECHO",
  stamp: "NOTICE",
  reveal: "RESULT",
  payoff: "SUMMARY",
  logo: "END",
};

export const CHROME_WORDS: readonly string[] = [...Object.values(PROMPT_WORD), "VIA", "VS", "A>", "B>", ...PROMPTS];

export const pad2 = (n: number) => String(n).padStart(2, "0");

/** The chrome-only prompt line that opens a scene: glyph, word, scene number. */
export const promptLine = (beat: Beat, look: TermLook): string => `${look.prompt} ${PROMPT_WORD[beat.kind]} ${pad2(beat.index + 1)}`;

// ---------------------------------------------------------------------------
// Timing shared by the stage, the scenes and the sound cues.
// ---------------------------------------------------------------------------
/** Base unit, frames. */
export const UNIT = 6;
/** Cursor blink half-period, frames. */
export const BLINK = 12;
/** Frames an outgoing scene stays mounted (scroll / afterglow). */
export const TAIL = UNIT;
/** The hook's printing started this many frames before the video did. */
export const HOOK_ENTER = -48;

/** Transition INTO scene `index` (index >= 1). */
export const cutOf = (look: TermLook, index: number): CutKind => pickOf(look.cuts, hash(look.kindSalt + 101, index));

/** Frames a scene waits before it prints, so the transition into it has
 * cleared the glass first. Scene 0 never waits. */
export const introOf = (look: TermLook, index: number): number => {
  if (index <= 0) return 0;
  const cut = cutOf(look, index);
  return cut === "scroll" ? 5 : 3;
};

/** Frame by which a scene of `dur` frames is fully printed. */
export const deadlineOf = (dur: number): number => Math.max(24, Math.min(60, Math.round(dur * 0.4)));

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: TermLook): ContrastPair[] => {
  const p = look.palette;
  return [
    { fg: p.ink, bg: p.glass, min: 7, what: "ink on glass" },
    { fg: p.ink, bg: p.glassHi, min: 7, what: "ink on lit glass" },
    { fg: p.dim, bg: p.glassHi, min: 7, what: "dim on lit glass" },
    { fg: p.chrome, bg: p.glassHi, min: 4.5, what: "chrome on lit glass" },
    { fg: p.hot, bg: p.glassHi, min: 4.5, what: "display phosphor on lit glass" },
    { fg: p.accent, bg: p.glassHi, min: 4.5, what: "accent on lit glass" },
    { fg: p.alert, bg: p.glassHi, min: 4.5, what: "alert on lit glass" },
    // Inverse video: glass-coloured text on a lit block.
    { fg: p.glass, bg: p.ink, min: 7, what: "inverse on ink" },
    { fg: p.glass, bg: p.hot, min: 4.5, what: "inverse on display phosphor" },
    { fg: p.glass, bg: p.dim, min: 7, what: "inverse on dim" },
    { fg: p.glass, bg: p.chrome, min: 4.5, what: "inverse on chrome" },
    { fg: p.glass, bg: p.accent, min: 4.5, what: "inverse on accent" },
    { fg: p.glass, bg: p.alert, min: 4.5, what: "inverse on alert" },
  ];
};
