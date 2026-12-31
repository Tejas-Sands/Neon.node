// ============================================================================
// styles/glass/look.ts — seed -> look for the Glass style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        soft colour fields drifting slowly behind floating panes of
//                glass. Three depths: fields (far), one object per scene
//                (mid), panes and type (near).
//   Main easing  cubic-bezier(0.22, 1, 0.36, 1) for everything that arrives.
//                Scale may overshoot by under 2% and settle. The only second
//                curve is the engine's in-out, for things that leave or
//                travel (the light sweep, outgoing scenes, the fields).
//   Base unit    14 frames. Arrivals take 1 unit; a pane's scale settles over
//                1.5; gauges and bars draw over 2; nothing is slower than 3.
//   Stagger      3 frames between grouped elements.
//   Entrance     rise 24px, scale 0.96 -> 1, sharpen from a 12px blur.
//   Transitions  depth push or blur dissolve, never a hard cut: the outgoing
//                scene eases back and fades over an 11-frame tail while the
//                incoming one arrives. Nothing plays at frame 0.
//   Signature    floating panes, one light sweep across a pane as it lands,
//                soft depth (a slow camera drift shifts the layers).
//   Texture      none.
//   Hold         once landed, things rest. The only motion in a held scene
//                is the camera drift and the fields.
//
// Determinism: own RNG stream (STREAM.glass). A FIXED list of draws, all
// consumed unconditionally, append-only forever (a draw inserted before an
// existing one reshuffles every seed's look).
//
// This file is loaded by Node scripts: pure data and colour math only.
// ============================================================================
import { contrastRatio, luminance, mix, over, rgba } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

// ---------------------------------------------------------------------------
// Palettes: five dark (smoked glass over luminous fields), three light (white
// frost over pastel fields, dark type).
// ---------------------------------------------------------------------------
export interface GlassPalette {
  name: string;
  dark: boolean;
  /** Opaque ground the fields are painted over. */
  base: string;
  /** Three or four field colours. */
  fields: string[];
  /** Peak opacity of a field over the base. */
  fieldAlpha: number;
  ink: string;
  /** Secondary text. Still clears 7:1 on plain glass; tinted panes take ink only. */
  mute: string;
  /** Accent text and strokes. */
  accent: string;
  /** Gradient partner of the accent. */
  accent2: string;
  alert: string;
  /** Pane fill (translucent). */
  glass: string;
  /** Caption capsule fill (denser, it sits over anything). */
  capsule: string;
  /** Peak alpha of the white highlight at a pane's top edge. */
  hi: number;
  /** Hairline edge colour. */
  edge: string;
  /** Shadow colour (opaque; alpha applied where it is used). */
  shadow: string;
  /** Text on a solid accent fill. */
  onAccent: string;
  /** Tint strength of an accent or alert pane. */
  tint: number;
  /** Tint strength of a filled pill (gates, reveal). */
  fill: number;
}

export const PALETTES: GlassPalette[] = [
  {
    name: "aurora", dark: true, base: "#070a1c",
    fields: ["#5b3df5", "#0a72b0", "#b02ad0", "#0c7f7c"], fieldAlpha: 0.86,
    ink: "#f6f7ff", mute: "#d3d8f0", accent: "#8fd8ff", accent2: "#c9b8ff", alert: "#ff9d8a",
    glass: "rgba(9,11,30,0.6)", capsule: "rgba(8,10,26,0.78)", hi: 0.1, edge: "#ffffff", shadow: "#02030c", onAccent: "#06122a", tint: 0.08, fill: 0.13,
  },
  {
    name: "ember", dark: true, base: "#150a0b",
    fields: ["#cf450f", "#be123c", "#7e22ce", "#ad5209"], fieldAlpha: 0.84,
    ink: "#fff7f0", mute: "#f2dccf", accent: "#ffc48a", accent2: "#ffa3b5", alert: "#ffd166",
    glass: "rgba(24,10,10,0.6)", capsule: "rgba(22,9,9,0.78)", hi: 0.1, edge: "#fff4ea", shadow: "#0a0303", onAccent: "#2a1004", tint: 0.08, fill: 0.13,
  },
  {
    name: "lagoon", dark: true, base: "#04121a",
    fields: ["#0e7490", "#047857", "#1d4ed8", "#0a786f"], fieldAlpha: 0.88,
    ink: "#f0fbff", mute: "#cfe8ee", accent: "#7ef0d4", accent2: "#8fd0ff", alert: "#ffb38a",
    glass: "rgba(4,18,26,0.6)", capsule: "rgba(3,14,20,0.78)", hi: 0.1, edge: "#f0ffff", shadow: "#01080c", onAccent: "#03231f", tint: 0.08, fill: 0.13,
  },
  {
    name: "orchid", dark: true, base: "#120a1f",
    fields: ["#a21caf", "#6d28d9", "#be185d", "#4338ca"], fieldAlpha: 0.86,
    ink: "#fbf5ff", mute: "#e4d6ee", accent: "#f5b4ff", accent2: "#b3c0ff", alert: "#ffc078",
    glass: "rgba(18,9,30,0.6)", capsule: "rgba(16,8,27,0.78)", hi: 0.1, edge: "#ffffff", shadow: "#07030e", onAccent: "#26082e", tint: 0.08, fill: 0.13,
  },
  {
    name: "midnight", dark: true, base: "#080b12",
    fields: ["#1e40af", "#3b4a72", "#0369a1", "#4c3f91"], fieldAlpha: 0.86,
    ink: "#f4f7fd", mute: "#d2d9e8", accent: "#a5c8ff", accent2: "#e6ecf8", alert: "#ffb199",
    glass: "rgba(9,12,20,0.6)", capsule: "rgba(8,11,18,0.78)", hi: 0.1, edge: "#ffffff", shadow: "#020409", onAccent: "#081530", tint: 0.08, fill: 0.13,
  },
  {
    name: "daylight", dark: false, base: "#eef1ff",
    fields: ["#a8b6ff", "#f8aed6", "#86d6fb", "#fde08a"], fieldAlpha: 0.92,
    ink: "#0e1235", mute: "#30355a", accent: "#3b30c4", accent2: "#a10e53", alert: "#b3261e",
    glass: "rgba(255,255,255,0.56)", capsule: "rgba(255,255,255,0.8)", hi: 0.5, edge: "#ffffff", shadow: "#2b2f78", onAccent: "#ffffff", tint: 0.12, fill: 0.2,
  },
  {
    name: "apricot", dark: false, base: "#fff3ea",
    fields: ["#ffbd7a", "#ffa5b4", "#ffd966", "#c9b6ff"], fieldAlpha: 0.9,
    ink: "#2a1220", mute: "#4c2e3d", accent: "#983004", accent2: "#a00e47", alert: "#a3141f",
    glass: "rgba(255,255,255,0.6)", capsule: "rgba(255,255,255,0.82)", hi: 0.5, edge: "#ffffff", shadow: "#7a2e1c", onAccent: "#ffffff", tint: 0.12, fill: 0.2,
  },
  {
    name: "mint", dark: false, base: "#eefaf5",
    fields: ["#7fe3bd", "#8ad4fa", "#b4f0cf", "#c3bcff"], fieldAlpha: 0.9,
    ink: "#062a26", mute: "#233f3c", accent: "#085a52", accent2: "#1a42bd", alert: "#a3221c",
    glass: "rgba(255,255,255,0.56)", capsule: "rgba(255,255,255,0.8)", hi: 0.5, edge: "#ffffff", shadow: "#0f4a44", onAccent: "#ffffff", tint: 0.12, fill: 0.2,
  },
];

// ---------------------------------------------------------------------------
// Type pairings: display + label of one family (Geist pairs with its mono).
// ---------------------------------------------------------------------------
export interface GlassPairing {
  name: string;
  display: FaceKey;
  label: FaceKey;
  /** Display letter-spacing, em. */
  track: number;
  /** Display line-height. */
  lh: number;
  /** Letter-spacing of uppercase labels, em. */
  caps: number;
  /** Body (label face, mixed case) letter-spacing, em. */
  body: number;
}

export const PAIRINGS: GlassPairing[] = [
  { name: "jakarta", display: "PlusJakartaSans-800", label: "PlusJakartaSans-500", track: -0.035, lh: 1.06, caps: 0.16, body: -0.005 },
  { name: "manrope", display: "Manrope-800", label: "Manrope-500", track: -0.03, lh: 1.08, caps: 0.16, body: -0.005 },
  { name: "outfit", display: "Outfit-700", label: "Outfit-400", track: -0.02, lh: 1.05, caps: 0.18, body: 0 },
  { name: "sora", display: "Sora-700", label: "Sora-400", track: -0.04, lh: 1.1, caps: 0.14, body: -0.01 },
  { name: "figtree", display: "Figtree-800", label: "Figtree-500", track: -0.025, lh: 1.05, caps: 0.16, body: 0 },
  { name: "urbanist", display: "Urbanist-800", label: "Urbanist-500", track: -0.015, lh: 1.04, caps: 0.18, body: 0.005 },
  { name: "onest", display: "Onest-700", label: "Onest-500", track: -0.03, lh: 1.07, caps: 0.14, body: -0.005 },
  { name: "geist", display: "Geist-700", label: "GeistMono-500", track: -0.035, lh: 1.06, caps: 0.1, body: -0.02 },
];

export type FieldLayout = "crown" | "diagonal" | "horizon" | "corners" | "column";
export type CutKind = "push" | "dissolve" | "lift";
export type Align = "left" | "center";
export type GaugeForm = "full" | "arc";
export type ChromeForm = "dots" | "rail" | "count";

const CUT_POOLS: CutKind[][] = [
  ["push"],
  ["dissolve"],
  ["push", "dissolve"],
  ["push", "lift"],
  ["dissolve", "lift"],
  ["push", "dissolve", "lift"],
];

export interface GlassLook {
  palette: GlassPalette;
  pairing: GlassPairing;
  fieldLayout: FieldLayout;
  /** Corner radius of a pane, px. */
  radius: number;
  /** Depth amount: scales the camera drift and the parallax (0.6..1.4). */
  depth: number;
  /** Pool the per-boundary cut is drawn from. */
  cutPool: CutKind[];
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  /** Text alignment inside panes and of free type. */
  align: Align;
  /** Ring gauges: closed ring, or a 270-degree arc open at the bottom. */
  gauge: GaugeForm;
  /** Progress indicator in the top chrome. */
  chrome: ChromeForm;
  /** Light sweep direction: 1 = left to right, -1 = right to left. */
  sweepDir: 1 | -1;
  /** Phase of the field drift, 0..1. */
  fieldPhase: number;
}

export function deriveLook(seed: number): GlassLook {
  const rng = lookRng(seed, STREAM.glass);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPair = rng();
  const rPal = rng();
  const rField = rng();
  const rRadius = rng();
  const rDepth = rng();
  const rCut = rng();
  const rScale = rng();
  const rSalt = rng();
  const rAlign = rng();
  const rGauge = rng();
  const rChrome = rng();
  const rSweep = rng();
  const rPhase = rng();
  return {
    palette: pickOf(PALETTES, rPal),
    pairing: pickOf(PAIRINGS, rPair),
    fieldLayout: pickOf<FieldLayout>(["crown", "diagonal", "horizon", "corners", "column"], rField),
    radius: pickOf([32, 44, 56, 68], rRadius),
    depth: Math.round((0.6 + rDepth * 0.8) * 100) / 100,
    cutPool: pickOf(CUT_POOLS, rCut),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    align: pickOf<Align>(["left", "center"], rAlign),
    gauge: pickOf<GaugeForm>(["full", "arc"], rGauge),
    chrome: pickOf<ChromeForm>(["dots", "rail", "count"], rChrome),
    sweepDir: rSweep < 0.5 ? 1 : -1,
    fieldPhase: Math.round(rPhase * 1000) / 1000,
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// count). Printed in any case.
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

// ---------------------------------------------------------------------------
// Surfaces: the opaque colours text actually sits on. A pane is translucent,
// so its colour depends on what drifts behind it; the extremes are the
// lightest and darkest things the ground can be.
// ---------------------------------------------------------------------------
/** A field colour at its peak over the base. */
export const fieldPeak = (p: GlassPalette, c: string) => over(rgba(c, p.fieldAlpha), p.base);

/** Lightest and darkest colour the ground can show. */
export function groundRange(p: GlassPalette): { lightest: string; darkest: string } {
  const all = [p.base, ...p.fields.map((c) => fieldPeak(p, c))].sort((a, b) => luminance(a) - luminance(b));
  return { darkest: all[0], lightest: all[all.length - 1] };
}

/** A pane over a ground colour, with the share of the top highlight that can
 * reach the text. */
export const paneOn = (p: GlassPalette, ground: string, fill = p.glass) => {
  const flat = over(fill, ground);
  return p.dark ? over(rgba("#ffffff", p.hi * 0.6), flat) : flat;
};

/** A tinted pane (accent or alert tone, or a filled pill) over a ground colour. */
export const tintOn = (p: GlassPalette, ground: string, tint: string, k: number) => over(rgba(tint, k), paneOn(p, ground));

/** A bloom (reveal, payoff, logo) opens bright and settles to a soft light
 * of this colour at this alpha; text that sits over one is checked against
 * the settled level. */
export const bloomColour = (p: GlassPalette) => (p.dark ? mix(p.accent, "#ffffff", 0.3) : "#ffffff");
export const bloomAlpha = (p: GlassPalette) => (p.dark ? 0.12 : 0.6);
export const bloomOn = (p: GlassPalette, ground: string) => over(rgba(bloomColour(p), bloomAlpha(p)), ground);

/** The light an orb or a card's tone throws through glass. On a light
 * palette the colour is thinned toward white: the accents there are dark
 * inks, and a glow of one would read as a stain. */
export const glowColour = (p: GlassPalette, c: string) => (p.dark ? c : mix(c, "#ffffff", 0.45));
export const glowAlpha = (p: GlassPalette) => (p.dark ? 0.34 : 0.42);
/** Strength (of glowAlpha) of the tone light behind an accent or alert card;
 * a neutral card's is weaker still. */
export const TONE_GLOW = 0.8;
export const glowOn = (p: GlassPalette, ground: string, c: string, strength = 1) =>
  over(rgba(glowColour(p, c), Math.min(1, glowAlpha(p) * strength)), ground);
/** Most of an orb's own halo that reaches text on the glass beside it (the
 * icon's kicker, 34px from the orb's edge), and of the hook's bead beside
 * the deck. */
export const HALO = 0.12;
export const BEAD_HALO = 0.04;

/** White a big move's lenses, panes and flutes add at most (moves.tsx):
 * barely any where the type is light. */
export const lensOf = (p: GlassPalette) => (p.dark ? 0.02 : 0.1);
/** One solid pane of the scene, broken off or hung as a card (moves.tsx). */
export const slabOf = (p: GlassPalette) => (p.dark ? mix(p.base, p.fields[0], 0.22) : mix(p.base, "#ffffff", 0.5));

/** Stops of the accent gradient, light to dark irrelevant: [from, to]. */
export const accentStops = (p: GlassPalette): [string, string] => [p.accent, p.accent2];

/** Mid-point of the accent gradient, for single-colour uses. */
export const accentMid = (p: GlassPalette) => mix(p.accent, p.accent2, 0.5);

/** Text/background pairs this style paints, with the floor each must clear.
 * Every pane pair is listed against both ground extremes. */
export const contrastPairs = (look: GlassLook): ContrastPair[] => {
  const p = look.palette;
  const g = groundRange(p);
  const out: ContrastPair[] = [];
  for (const [where, ground] of [["lightest field", g.lightest], ["darkest field", g.darkest]] as const) {
    const pane = paneOn(p, ground);
    const cap = paneOn(p, ground, p.capsule);
    out.push({ fg: p.ink, bg: pane, min: 7, what: `ink on glass over ${where}` });
    out.push({ fg: p.mute, bg: pane, min: 7, what: `mute on glass over ${where}` });
    out.push({ fg: p.accent, bg: pane, min: 4.5, what: `accent on glass over ${where}` });
    out.push({ fg: p.accent2, bg: pane, min: 4.5, what: `accent2 on glass over ${where}` });
    out.push({ fg: p.alert, bg: pane, min: 4.5, what: `alert on glass over ${where}` });
    out.push({ fg: p.ink, bg: tintOn(p, ground, p.accent, p.tint), min: 7, what: `ink on accent pane over ${where}` });
    out.push({ fg: p.ink, bg: tintOn(p, ground, p.alert, p.tint), min: 7, what: `ink on alert pane over ${where}` });
    out.push({ fg: p.accent, bg: tintOn(p, ground, p.accent, p.tint), min: 4.5, what: `accent on accent pane over ${where}` });
    out.push({ fg: p.ink, bg: tintOn(p, ground, accentMid(p), p.fill), min: 7, what: `ink on filled pill over ${where}` });
    out.push({ fg: p.ink, bg: cap, min: 7, what: `ink on caption capsule over ${where}` });
    out.push({ fg: p.mute, bg: cap, min: 7, what: `mute on caption capsule over ${where}` });
    out.push({ fg: p.accent, bg: cap, min: 4.5, what: `accent on caption capsule over ${where}` });
    // Panes that sit over a settled bloom (the reveal).
    const lit = bloomOn(p, ground);
    out.push({ fg: p.ink, bg: tintOn(p, lit, accentMid(p), p.fill), min: 7, what: `ink on filled pill over bloom over ${where}` });
    out.push({ fg: p.ink, bg: paneOn(p, lit), min: 7, what: `ink on glass over bloom over ${where}` });
    out.push({ fg: p.ink, bg: lit, min: 3, what: `display ink on bloom over ${where}` });
    // Glass with an orb's light behind it (hook, card) or on it (icon, hook
    // bead). Only ink and the alert label are ever set there; the tinted
    // cards take ink only.
    const glowing = glowOn(p, ground, p.accent);
    out.push({ fg: p.ink, bg: paneOn(p, glowing), min: 7, what: `ink on glass over orb glow over ${where}` });
    out.push({ fg: p.alert, bg: paneOn(p, glowing), min: 4.5, what: `alert on glass over orb glow over ${where}` });
    out.push({ fg: p.ink, bg: tintOn(p, glowOn(p, ground, p.accent, TONE_GLOW), p.accent, p.tint), min: 7, what: `ink on accent pane over tone glow over ${where}` });
    out.push({ fg: p.ink, bg: tintOn(p, glowOn(p, ground, p.alert, TONE_GLOW), p.alert, p.tint), min: 7, what: `ink on alert pane over tone glow over ${where}` });
    out.push({ fg: p.ink, bg: over(rgba(p.accent, HALO), pane), min: 7, what: `ink on glass under orb halo over ${where}` });
    out.push({ fg: p.ink, bg: over(rgba(p.alert, HALO), pane), min: 7, what: `ink on glass under alert orb halo over ${where}` });
    out.push({ fg: p.mute, bg: over(rgba(p.accent2, BEAD_HALO), pane), min: 7, what: `mute on glass beside the bead over ${where}` });
    // Free display type (80px and up) straight on the ground.
    out.push({ fg: p.ink, bg: ground, min: 3, what: `display ink on ${where}` });
    out.push({ fg: p.accent, bg: ground, min: 3, what: `gradient stop 1 on ${where}` });
    out.push({ fg: p.accent2, bg: ground, min: 3, what: `gradient stop 2 on ${where}` });
  }
  // The big moves: giant type through a lens, and copy on a broken-off pane.
  const lens = over(rgba("#ffffff", lensOf(p)), g.lightest);
  for (const [fg, what] of [[p.ink, "ink"], [p.accent, "accent"], [p.accent2, "accent2"]] as const) out.push({ fg, bg: lens, min: 3, what: `giant ${what} type through a lens` });
  out.push({ fg: p.ink, bg: paneOn(p, slabOf(p)), min: 7, what: "ink on glass over a broken-off pane" });
  out.push({ fg: p.mute, bg: paneOn(p, slabOf(p)), min: 7, what: "mute on glass over a broken-off pane" });
  // Labels on the solid accent gradient (the call-to-action pill, ordinals).
  out.push({ fg: p.onAccent, bg: p.accent, min: 7, what: "label on accent" });
  out.push({ fg: p.onAccent, bg: p.accent2, min: 7, what: "label on accent2" });
  return out;
};

/** Contrast of a pair, exported for the palette tuning script. */
export const ratioOf = (pair: ContrastPair) => contrastRatio(pair.fg, pair.bg);
