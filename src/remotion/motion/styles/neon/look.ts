// ============================================================================
// styles/neon/look.ts — seed -> look for the Neon style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        neon signs mounted on a dark wall (brick, concrete or tile),
//                a wet floor below that reflects them. Physical signage, not
//                a HUD: no scanlines, no grids of data chrome.
//   Ignition     a tube lights with 2-3 flickers inside 6 frames, then holds
//                steady. Unlit tubes stay faintly visible as bare glass.
//   Main easing  cubic-bezier(0.16, 1, 0.3, 1) for anything that moves into
//                place (frames, plates, bars). Light itself never eases: it
//                ignites.
//   Base unit    9 frames. Stagger 3 frames per tube.
//   Transitions  power down (the outgoing signs flicker off over the scene's
//                last frames) and the next scene ignites; or a dive through
//                the counter of a headline letter (zoom-through). At most one
//                full-frame flash per cut, so never more than 3 a second.
//   Signature    tubes drawing on (frames, rules, icons), the glow and its
//                wash on the wall, the reflection on the wet floor; the
//                main sign hums with the narrator's voice.
//   Type         display lines are lit tubes (rounded monoline faces); small
//                copy is painted lettering on the wall (no glow), because
//                legibility comes first.
//   Hold         once lit, a sign rests; only the hum and the wash move.
//
// Determinism: own RNG stream (STREAM.neon). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data and colour math only.
// ============================================================================
import { contrastRatio, mix, over, rgba } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface NeonPalette {
  name: string;
  /** Wall base, near black. */
  wall: string;
  /** Second wall tone: brick faces / concrete blotches / tile faces. */
  wall2: string;
  /** Mortar, grout or seams. */
  seam: string;
  /** Floor below the horizon. */
  floor: string;
  /** Three tube colours: two saturated ones that take turns as a scene's
   * main sign, and a third (often pale) for accents. */
  tubes: [string, string, string];
  /** Painted lettering: small copy on the wall. */
  paint: string;
  /** Secondary painted lettering. */
  mute: string;
  /** Alert tube colour. */
  alert: string;
}

export const PALETTES: NeonPalette[] = [
  {
    name: "miami",
    wall: "#140d16",
    wall2: "#1a111c",
    seam: "#0c070d",
    floor: "#0b070c",
    tubes: ["#ff3d8b", "#3df2ff", "#ffd36b"],
    paint: "#f6ebf3",
    mute: "#dccdd8",
    alert: "#ff7a3d",
  },
  {
    name: "diner",
    wall: "#15100c",
    wall2: "#1c1510",
    seam: "#0d0906",
    floor: "#0b0806",
    tubes: ["#ff4636", "#3df0c9", "#ffe2a8"],
    paint: "#f8eee2",
    mute: "#e2d4c2",
    alert: "#ffb020",
  },
  {
    name: "arcade",
    wall: "#0c0d18",
    wall2: "#111220",
    seam: "#07080f",
    floor: "#06070d",
    tubes: ["#b45cff", "#8dff4a", "#3dd8ff"],
    paint: "#eeedff",
    mute: "#d3d2f0",
    alert: "#ff5470",
  },
  {
    name: "motel",
    wall: "#0f1113",
    wall2: "#15181a",
    seam: "#08090a",
    floor: "#080909",
    tubes: ["#ff8f2e", "#4d9bff", "#ff4fa3"],
    paint: "#f3f0ea",
    mute: "#d9d5cd",
    alert: "#ff4b4b",
  },
  {
    name: "noodle",
    wall: "#130c0d",
    wall2: "#1a1112",
    seam: "#0b0607",
    floor: "#0a0607",
    tubes: ["#ff3b4e", "#ffd33d", "#f7f1e6"],
    paint: "#f9f0e7",
    mute: "#e4d7ca",
    alert: "#ff7a1f",
  },
  {
    name: "ice",
    wall: "#0a0f15",
    wall2: "#0f151d",
    seam: "#05080c",
    floor: "#05080b",
    tubes: ["#6fd6ff", "#ff5ce1", "#e9f6ff"],
    paint: "#eef6fb",
    mute: "#d0dee7",
    alert: "#ff6b5b",
  },
  {
    name: "jungle",
    wall: "#0b120e",
    wall2: "#101913",
    seam: "#060a08",
    floor: "#050907",
    tubes: ["#3dff9a", "#ffcf3d", "#ff5c8a"],
    paint: "#eef8f1",
    mute: "#d0e0d4",
    alert: "#ff5c5c",
  },
];

// ---------------------------------------------------------------------------
// Type pairings: a rounded monoline display (the tubes) and a soft sans for
// the painted labels. All passed the font proof (dev/entry-fontproof.tsx).
// ---------------------------------------------------------------------------
export interface NeonPairing {
  name: string;
  display: FaceKey;
  label: FaceKey;
  /** Display letter-spacing, em (tubes need air between letters). */
  track: number;
  /** Display line-height. */
  lh: number;
  /** Letter-spacing of uppercase labels, em. */
  caps: number;
}

export const PAIRINGS: NeonPairing[] = [
  {
    name: "tilt",
    display: "TiltNeon-400",
    label: "Nunito-700",
    track: 0.01,
    lh: 1.08,
    caps: 0.16,
  },
  {
    name: "comfortaa",
    display: "Comfortaa-700",
    label: "Nunito-700",
    track: 0,
    lh: 1.12,
    caps: 0.16,
  },
  {
    name: "quicksand",
    display: "Quicksand-700",
    label: "Quicksand-600",
    track: 0.005,
    lh: 1.08,
    caps: 0.18,
  },
  {
    name: "nunito",
    display: "Nunito-800",
    label: "Nunito-700",
    track: -0.005,
    lh: 1.06,
    caps: 0.14,
  },
];

export type WallKind = "brick" | "concrete" | "tile";
export type Align = "left" | "center";
/** Decorative tube around the main sign: none, a rounded frame, or an underline. */
export type SignFrame = "none" | "frame" | "underline";
/** Display tubes: solid glowing letters, or hollow double-line tubes. */
export type TubeForm = "solid" | "outline";
export type CutKind = "power" | "zoom";
export type ChromeForm = "dots" | "count";

const CUT_POOLS: CutKind[][] = [["power"], ["power", "zoom"], ["power", "power", "zoom"]];

export interface NeonLook {
  palette: NeonPalette;
  pairing: NeonPairing;
  wall: WallKind;
  align: Align;
  frame: SignFrame;
  form: TubeForm;
  cutPool: CutKind[];
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Peak alpha of a sign's light wash on the wall (0.10..0.18). */
  wash: number;
  /** Reflection strength on the wet floor (0.32..0.56). */
  reflect: number;
  /** How much the main sign hums with the voice (0.5..1). */
  buzz: number;
  chrome: ChromeForm;
  /** Rotation of the tube colours: scene i's main tube is tubes[(rot + i) % 2]. */
  rot: number;
  /** Phase of the slow hum, 0..1. */
  phase: number;
}

export function deriveLook(seed: number): NeonLook {
  const rng = lookRng(seed, STREAM.neon);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPal = rng();
  const rPair = rng();
  const rWall = rng();
  const rAlign = rng();
  const rFrame = rng();
  const rForm = rng();
  const rCut = rng();
  const rScale = rng();
  const rSalt = rng();
  const rWash = rng();
  const rReflect = rng();
  const rBuzz = rng();
  const rChrome = rng();
  const rRot = rng();
  const rPhase = rng();
  return {
    palette: pickOf(PALETTES, rPal),
    pairing: pickOf(PAIRINGS, rPair),
    wall: pickOf<WallKind>(["brick", "concrete", "tile"], rWall),
    align: pickOf<Align>(["left", "center"], rAlign),
    frame: pickOf<SignFrame>(["none", "frame", "underline"], rFrame),
    form: rForm < 0.7 ? "solid" : "outline",
    cutPool: pickOf(CUT_POOLS, rCut),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    wash: Math.round((0.1 + rWash * 0.08) * 1000) / 1000,
    reflect: Math.round((0.32 + rReflect * 0.24) * 100) / 100,
    buzz: Math.round((0.5 + rBuzz * 0.5) * 100) / 100,
    chrome: pickOf<ChromeForm>(["dots", "count"], rChrome),
    rot: Math.floor(rRot * 3) % 3,
    phase: Math.round(rPhase * 1000) / 1000,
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
/** The white-hot core of a lit tube: the colour its letters are filled with. */
export const coreOf = (tube: string) => mix(tube, "#ffffff", 0.62);

/** Scene i's three tubes: the main sign's, the second, and the accent. */
export const tubesOf = (look: NeonLook, i: number): [string, string, string] => {
  const t = look.palette.tubes;
  return [t[(look.rot + i) % 2], t[(look.rot + i + 1) % 2], t[2]];
};

/** Scene i's main tube colour (alert scenes use the alert tube). */
export const tubeOf = (look: NeonLook, i: number, alert = false) => (alert ? look.palette.alert : tubesOf(look, i)[0]);

/** The wall with a sign's light washed over it at full strength. */
export const washOn = (p: NeonPalette, base: string, tube: string, wash: number) => over(rgba(tube, wash), base);

/** Caption plate and lightbox panels: dark acrylic, dense enough to sit over
 * a reflection. */
export const PLATE_ALPHA = 0.9;
export const plateOf = (p: NeonPalette) => mix(p.wall, "#000000", 0.45);
/** The brightest point of the giant number's sign, lit by `tube`. */
export const signOf = (p: NeonPalette, tube: string) => mix(plateOf(p), tube, 0.14);
/** A broken-off pane of the scene. */
export const paneOf = (p: NeonPalette, tube: string) => mix(p.wall2, tube, 0.05);
/** Strongest a reflected core can be under the plate (reflection x core). */
export const REFLECT_PEAK = 0.56;

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: NeonLook): ContrastPair[] => {
  const p = look.palette;
  const out: ContrastPair[] = [];
  const grounds: [string, string][] = [
    ["wall", p.wall],
    ["wall face", p.wall2],
    ["seam", p.seam],
  ];
  const tubes = [...p.tubes, p.alert];
  for (const [where, g] of grounds) {
    for (const t of tubes) {
      const lit = washOn(p, g, t, look.wash);
      out.push({
        fg: p.paint,
        bg: lit,
        min: 7,
        what: `paint on ${where} in ${t} light`,
      });
      out.push({
        fg: p.mute,
        bg: lit,
        min: 7,
        what: `mute on ${where} in ${t} light`,
      });
      // Small tube text (kickers, ordinals, values) is set in the core.
      out.push({
        fg: coreOf(t),
        bg: lit,
        min: 7,
        what: `${t} core text on ${where} in its light`,
      });
      for (const t2 of tubes)
        out.push({
          fg: coreOf(t2),
          bg: lit,
          min: 4.5,
          what: `${t2} core on ${where} in ${t} light`,
        });
    }
  }
  // The big moves (moves.tsx): the giant number on its sign, and copy on a
  // broken-off pane.
  for (const t of p.tubes) {
    for (const t2 of p.tubes) out.push({ fg: coreOf(t), bg: signOf(p, t2), min: 4.5, what: `${t} core on the giant sign lit ${t2}` });
    out.push({ fg: p.paint, bg: paneOf(p, t), min: 7, what: `paint on a pane tinted ${t}` });
    out.push({ fg: plateOf(p), bg: coreOf(t), min: 4.5, what: `dark type on a solid ${t} shape` });
  }
  // Caption plate and lightbox panels over the brightest thing beneath them:
  // a reflected core on the floor, or a washed wall.
  const brightest = [over(rgba(coreOf(p.tubes[0]), REFLECT_PEAK), p.floor), over(rgba(coreOf(p.tubes[2]), REFLECT_PEAK), p.floor), washOn(p, p.wall2, p.tubes[2], look.wash)];
  for (const b of brightest) {
    const plate = over(rgba(plateOf(p), PLATE_ALPHA), b);
    out.push({
      fg: p.paint,
      bg: plate,
      min: 7,
      what: `paint on plate over ${b}`,
    });
    out.push({
      fg: p.mute,
      bg: plate,
      min: 7,
      what: `mute on plate over ${b}`,
    });
    for (const t of tubes)
      out.push({
        fg: coreOf(t),
        bg: plate,
        min: 4.5,
        what: `${t} core on plate over ${b}`,
      });
  }
  return out;
};

/** Contrast of a pair, exported for palette tuning. */
export const ratioOf = (pair: ContrastPair) => contrastRatio(pair.fg, pair.bg);
