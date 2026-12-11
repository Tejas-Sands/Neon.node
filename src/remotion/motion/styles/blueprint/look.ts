// ============================================================================
// styles/blueprint/look.ts — seed -> look for the Blueprint style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World       ONE large drafting sheet. Each scene is a framed view at its
//               own region of the sheet; nothing ever leaves the sheet.
//   Easing      cubic-bezier(0.22, 1, 0.36, 1) for everything that draws or
//               sets. No overshoot, no bounce, no scale-pops. The single
//               second curve is the camera's ease-in-out (0.65, 0, 0.35, 1).
//   Base unit   12 frames. A stroke draws in 1 unit, a long outline in 2,
//               a line of text sets in 1.
//   Stagger     2 frames between siblings (lines of a block, parts of a
//               figure); list rows step in multiples of it.
//   Order       strokes draw on (pathLength / growing endpoints), rules
//               extend, leader lines grow, THEN text sets (a left-to-right
//               plot wipe for display type, typing for mono labels, a
//               written wipe for the hand note). Once set, things hold.
//   Transition  camera travel across the sheet: pan + a shallow pull-back in
//               16-20 frames, ease-in-out, the minor grid and the far
//               construction layer sliding at slightly different rates.
//               Never at frame 0.
//   Signature   everything draws itself; dimension lines measure things. A
//               dimension shows a number ONLY when the script supplied one
//               (content.num / content.count / content.data); everywhere
//               else the arrows and ticks are drawn unnumbered.
//   Line code   ink = object lines and display type; accent = dimensions,
//               leaders, callout bubbles, the hand note; dim = construction
//               and centre lines. Weights 6 / 4 / 3 / 2 px.
//   Texture     major/minor grid, registration and centring marks, a static
//               paper-grain tile. Ambient life is limited to slowly marching
//               centre-line dashes.
//
// Determinism: own stream STREAM.blueprint, a FIXED list of draws consumed
// unconditionally, append-only forever. Pure data out (face KEYS, numbers,
// strings) — this file is loaded by Node scripts: no React, no fonts.
// ============================================================================
import { mix, over, rgba } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface BlueprintPalette {
  name: string;
  /** Sheet ground. */
  bg: string;
  /** Opaque backing for captions, title block and filled callouts. */
  plate: string;
  /** Object lines and display type. */
  ink: string;
  /** Labels and secondary type (solid, readable). */
  dim: string;
  /** Construction and centre lines (never text). */
  line: string;
  /** Dimensions, leaders, bubbles, hand note. */
  accent: string;
  /** Risk / alert tone (red pencil). */
  alert: string;
  /** Grid lines. */
  gridMinor: string;
  gridMajor: string;
}

interface PaletteSeed {
  name: string;
  bg: string;
  ink: string;
  accent: string;
  alert: string;
  /** Grid strength multiplier (lighter grounds need a little more). */
  grid: number;
}

// Six grounds in one family: dark drafting stock, light linework, one bright
// measuring colour, one red-pencil alert.
const PALETTE_SEEDS: PaletteSeed[] = [
  { name: "cyan-on-navy", bg: "#0a1a31", ink: "#e6f4ff", accent: "#58e0ff", alert: "#ff8571", grid: 1 },
  { name: "white-on-blueprint", bg: "#0f3581", ink: "#f6f9ff", accent: "#ffd65a", alert: "#ffb4a6", grid: 1.35 },
  { name: "amber-on-graphite", bg: "#1a1b1e", ink: "#f2ede1", accent: "#ffb52e", alert: "#ff7a66", grid: 1 },
  { name: "mint-on-slate", bg: "#15232b", ink: "#e8f6f0", accent: "#6cf0c0", alert: "#ff8a7a", grid: 1 },
  { name: "lime-on-mat-green", bg: "#0d2a26", ink: "#eff4e3", accent: "#e2f25c", alert: "#ff9079", grid: 1.1 },
  { name: "coral-on-indigo", bg: "#191744", ink: "#f0eeff", accent: "#ff9a86", alert: "#ffd166", grid: 1.15 },
];

const buildPalette = (p: PaletteSeed): BlueprintPalette => ({
  name: p.name,
  bg: p.bg,
  plate: mix(p.bg, "#000000", 0.42),
  ink: p.ink,
  dim: mix(p.ink, p.bg, 0.2),
  line: mix(p.ink, p.bg, 0.5),
  accent: p.accent,
  alert: p.alert,
  gridMinor: rgba(p.ink, 0.055 * p.grid),
  gridMajor: rgba(p.ink, 0.13 * p.grid),
});

export const PALETTES: BlueprintPalette[] = PALETTE_SEEDS.map(buildPalette);

/** Display + label drawn as ONE pairing so combinations always match. */
export interface Pairing {
  name: string;
  display: FaceKey;
  label: FaceKey;
}

export const PAIRINGS: Pairing[] = [
  { name: "barlow-plex", display: "BarlowCondensed-700", label: "IBMPlexMono-500" },
  { name: "saira-redhat", display: "SairaCondensed-700", label: "RedHatMono-500" },
  { name: "shoulders-martian", display: "BigShoulders-800", label: "MartianMono-500" },
  { name: "oswald-sharetech", display: "Oswald-600", label: "ShareTechMono-400" },
  { name: "chakra-jetbrains", display: "ChakraPetch-700", label: "JetBrainsMono-500" },
  { name: "teko-plex", display: "Teko-600", label: "IBMPlexMono-500" },
];

export const NOTE_FACE: FaceKey = "ArchitectsDaughter-400";

export type SheetPath = "column" | "zigzag" | "spiral";
export type TitleBlockPos = "top-left" | "top-right" | "bottom";
export type DimEnd = "arrow" | "tick" | "dot";

export interface GridSpec {
  /** Minor step, px. */
  minor: number;
  /** Major step, px (5 minor). Divides the 900px column, so the column
   * edges always sit on major lines. */
  major: number;
}

const GRIDS: GridSpec[] = [
  { minor: 30, major: 150 },
  { minor: 36, major: 180 },
  { minor: 45, major: 225 },
];

export interface BlueprintLook {
  palette: BlueprintPalette;
  pairing: string;
  display: FaceKey;
  label: FaceKey;
  note: FaceKey;
  /** How the scene regions are laid out on the sheet (camera path). */
  path: SheetPath;
  grid: GridSpec;
  titleBlock: TitleBlockPos;
  /** true: content.sub is a hand-written margin note; false: label face. */
  handNote: boolean;
  /** Dimension-line terminators. */
  dimEnd: DimEnd;
  /** Mirror: which side dimension lines, spines and notes sit on. */
  flip: boolean;
  /** Camera travel length, frames (16-20). */
  travel: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt + per-scene tie-breaks. */
  kindSalt: number;
}

export function deriveLook(seed: number): BlueprintLook {
  const rng = lookRng(seed, STREAM.blueprint);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPal = rng();
  const rPair = rng();
  const rPath = rng();
  const rGrid = rng();
  const rTitle = rng();
  const rNote = rng();
  const rScale = rng();
  const rSalt = rng();
  const rDim = rng();
  const rFlip = rng();
  const rTravel = rng();
  const pairing = pickOf(PAIRINGS, rPair);
  return {
    palette: pickOf(PALETTES, rPal),
    pairing: pairing.name,
    display: pairing.display,
    label: pairing.label,
    note: NOTE_FACE,
    path: pickOf<SheetPath>(["column", "zigzag", "spiral"], rPath),
    grid: pickOf(GRIDS, rGrid),
    titleBlock: pickOf<TitleBlockPos>(["top-left", "top-right", "bottom"], rTitle),
    handNote: rNote < 0.6,
    dimEnd: pickOf<DimEnd>(["arrow", "arrow", "tick", "dot"], rDim),
    flip: rFlip < 0.5,
    travel: pickOf([16, 18, 20], rTravel),
    typeScale: 0.94 + rScale * 0.12,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
  };
}

// ---------------------------------------------------------------------------
// Sheet geometry (pure): where each scene's region sits and where the camera
// is at a frame. Region pitches are multiples of 2 x major, so the major grid
// lands identically in every region and the 0.9-rate minor grid re-registers
// with it whenever the camera is at rest.
// ---------------------------------------------------------------------------
export const FRAME_W = 1080;
export const FRAME_H = 1920;
/** Frames before a boundary at which the camera starts to leave. */
export const TRAVEL_LEAD = 5;

export interface Pt {
  x: number;
  y: number;
}

const pitch = (size: number, unit: number, gap: number) => Math.ceil((size + gap) / unit) * unit;

export function regionPositions(n: number, look: BlueprintLook): Pt[] {
  const unit = look.grid.major * 2;
  const px = pitch(FRAME_W, unit, 60);
  const py = pitch(FRAME_H, unit, 60);
  const out: Pt[] = [];
  if (look.path === "column") {
    for (let i = 0; i < n; i++) out.push({ x: 0, y: i * py });
  } else if (look.path === "zigzag") {
    // Across, down, back across, down: a boustrophedon two regions wide.
    const cells = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (let i = 0; i < n; i++) {
      const c = cells[i % 4];
      out.push({ x: c[0] * px, y: (c[1] + Math.floor(i / 4) * 2) * py });
    }
  } else {
    // Square spiral out from the first region.
    let x = 0;
    let y = 0;
    let dx = 1;
    let dy = 0;
    let run = 1;
    let left = 1;
    let turns = 0;
    for (let i = 0; i < n; i++) {
      out.push({ x: x * px, y: y * py });
      x += dx;
      y += dy;
      left--;
      if (left === 0) {
        [dx, dy] = [-dy, dx];
        turns++;
        if (turns % 2 === 0) run++;
        left = run;
      }
    }
  }
  return out;
}

/** Sheet border (inner heavy line) and the title block's rectangle, in
 * region coordinates. Shared by the stage (which draws them) and the logo
 * beat (which grows the title block into the channel name). */
export const BORDER = { l: 36, t: 36, r: FRAME_W - 36, b: FRAME_H - 36 } as const;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function titleBlockRect(look: BlueprintLook): Box {
  const bottom = look.titleBlock === "bottom";
  const w = bottom ? BORDER.r - BORDER.l : 404;
  const h = bottom ? 80 : 122;
  return { x: look.titleBlock === "top-right" ? BORDER.r - w : BORDER.l, y: bottom ? BORDER.b - h : BORDER.t, w, h };
}

/** Symmetric ease-in-out for the camera (cubic). */
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export interface Camera {
  x: number;
  y: number;
  /** Zoom: 1 at rest, slightly under 1 mid-travel. */
  z: number;
  /** 0 at rest, 1 at the middle of a travel. */
  moving: number;
}

/** Camera at global frame f. At rest it sits exactly on a region (integer
 * px, zoom 1), so text is crisp. Frame 0 is always at rest. */
export function cameraAt(f: number, starts: number[], pos: Pt[], travel: number): Camera {
  const n = pos.length;
  for (let k = 1; k < n; k++) {
    const a = starts[k] - TRAVEL_LEAD;
    if (f <= a) return { x: pos[k - 1].x, y: pos[k - 1].y, z: 1, moving: 0 };
    if (f < a + travel) {
      const e = inOut((f - a) / travel);
      const bump = Math.sin(Math.PI * e);
      return {
        x: pos[k - 1].x + (pos[k].x - pos[k - 1].x) * e,
        y: pos[k - 1].y + (pos[k].y - pos[k - 1].y) * e,
        z: 1 - 0.1 * bump,
        moving: bump,
      };
    }
  }
  const last = pos[Math.max(0, n - 1)] ?? { x: 0, y: 0 };
  return { x: last.x, y: last.y, z: 1, moving: 0 };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that do not come from
// the script (plus the channel name, scene numbers, option letters and list
// ordinals). Short structural drafting labels, nothing else.
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["SHEET", "OF", "VIA", "VS", "DETAIL", "FIG."];

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: BlueprintLook): ContrastPair[] => {
  const p = look.palette;
  // Hatched fills sit under some labels: the worst case is the hatch ink
  // averaged into the ground.
  const hatched = over(rgba(p.ink, 0.12), p.bg);
  return [
    { fg: p.ink, bg: p.bg, min: 7, what: "ink on sheet" },
    { fg: p.ink, bg: p.plate, min: 7, what: "ink on plate" },
    { fg: p.ink, bg: hatched, min: 7, what: "ink on hatch" },
    { fg: p.dim, bg: p.bg, min: 7, what: "label on sheet" },
    { fg: p.dim, bg: p.plate, min: 7, what: "label on plate" },
    { fg: p.accent, bg: p.bg, min: 7, what: "accent note on sheet" },
    { fg: p.accent, bg: p.plate, min: 7, what: "accent on plate" },
    { fg: p.alert, bg: p.bg, min: 4.5, what: "alert on sheet" },
    { fg: p.bg, bg: p.accent, min: 7, what: "sheet colour on accent fill" },
  ];
};
