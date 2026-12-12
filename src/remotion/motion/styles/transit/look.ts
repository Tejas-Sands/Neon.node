// ============================================================================
// styles/transit/look.ts — seed -> look for the Transit style.
// ----------------------------------------------------------------------------
// MOTION LANGUAGE (every scene, the stage and the captions obey this):
//
//   World        a generic metro diagram: one route line in the left gutter
//                of every scene, stations on it, 45-degree dog-legs between
//                scenes, another line crossing at each interchange. Light
//                diagram paper or a night diagram by seed. No real network,
//                no real line names, no place names: only the script's words.
//   Easing       travel cubic-bezier(0.65, 0, 0.35, 1); arrivals
//                cubic-bezier(0.22, 1, 0.36, 1). Smooth (not on twos).
//   Base unit    12 frames. Stagger 3 frames.
//   Transitions  the camera travels the line to the next station behind a
//                train dot (straight down, or a 45-degree dog-leg left or
//                right). Scenes are stacked down the route in world space, so
//                the outgoing scene leaves as the incoming one arrives.
//   Signature    lists as stations, versus as a fork, numbers on line badges,
//                the strip map at the top (one stop per scene), wayfinding
//                arrows, sign panels.
//   Hold         once arrived, a scene rests; nothing moves but the voice.
//
// Determinism: own RNG stream (STREAM.transit). A FIXED list of draws, all
// consumed unconditionally, append-only forever.
//
// This file is loaded by Node scripts: pure data and colour math only.
// ============================================================================
import { contrastRatio } from "../../engine/color";
import type { FaceKey } from "../../engine/faces";
import { STREAM, lookRng, pickOf } from "../../engine/rng";
import type { ContrastPair } from "../../engine/types";

export interface Ground {
  name: string;
  dark: boolean;
  /** The diagram ground. */
  bg: string;
  ink: string;
  /** Secondary copy. */
  soft: string;
  /** Sign panels (cards, the call to action) and the text on them. */
  panel: string;
  panelInk: string;
  /** Unserved lines in the background network (never under text). */
  ghost: string;
}

export const GROUNDS: Ground[] = [
  { name: "paper", dark: false, bg: "#f6f4ee", ink: "#14171c", soft: "#3b424d", panel: "#1d232c", panelInk: "#ffffff", ghost: "#e2ded3" },
  { name: "white", dark: false, bg: "#ffffff", ink: "#14171c", soft: "#3b424d", panel: "#1d232c", panelInk: "#ffffff", ghost: "#e6e8eb" },
  { name: "cool", dark: false, bg: "#edf1f4", ink: "#14171c", soft: "#3b424d", panel: "#1d232c", panelInk: "#ffffff", ghost: "#d7dee4" },
  { name: "night", dark: true, bg: "#10151f", ink: "#f3f5f8", soft: "#c2c9d3", panel: "#eef1f4", panelInk: "#111418", ghost: "#222a37" },
  { name: "charcoal", dark: true, bg: "#1d1c1a", ink: "#f5f3ef", soft: "#cdc8bf", panel: "#f1eee8", panelInk: "#161513", ghost: "#2e2c29" },
  { name: "navy", dark: true, bg: "#0b2545", ink: "#f3f5f8", soft: "#c9d3e0", panel: "#eef1f4", panelInk: "#111418", ghost: "#18355b" },
];

/** A route colour and the text colour that sits on it (badges, captions). */
export interface Route {
  name: string;
  line: string;
  on: string;
}

/** Deep line colours for light diagrams: each reads as text on the ground. */
export const DAY_ROUTES: Route[] = [
  { name: "blue", line: "#0b4ea2", on: "#ffffff" },
  { name: "green", line: "#00653e", on: "#ffffff" },
  { name: "purple", line: "#5e2a8c", on: "#ffffff" },
  { name: "red", line: "#b0102b", on: "#ffffff" },
  { name: "brown", line: "#7a4512", on: "#ffffff" },
];

/** Bright line colours for night diagrams. */
export const NIGHT_ROUTES: Route[] = [
  { name: "yellow", line: "#ffcd00", on: "#111418" },
  { name: "orange", line: "#ff9a1f", on: "#111418" },
  { name: "lime", line: "#74c44c", on: "#111418" },
  { name: "cyan", line: "#45c3f0", on: "#111418" },
  { name: "pink", line: "#f38bbf", on: "#111418" },
];

export const routesFor = (g: Ground) => (g.dark ? NIGHT_ROUTES : DAY_ROUTES);

// ---------------------------------------------------------------------------
// Type pairings: a signage display face and a hyper-legible face for copy.
// All passed the font proof (dev/entry-fontproof.tsx).
// ---------------------------------------------------------------------------
export interface TransitPairing {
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

export const PAIRINGS: TransitPairing[] = [
  { name: "signage", display: "Overpass-800", label: "Overpass-600", track: -0.01, lh: 1.04, copyLh: 1.22 },
  { name: "civic", display: "PublicSans-800", label: "AtkinsonHyperlegible-400", track: -0.015, lh: 1.06, copyLh: 1.24 },
  { name: "modern", display: "RedHatDisplay-900", label: "RedHatDisplay-700", track: -0.01, lh: 1.04, copyLh: 1.22 },
  { name: "legible", display: "AtkinsonHyperlegible-700", label: "AtkinsonHyperlegible-400", track: 0, lh: 1.08, copyLh: 1.24 },
];

/** A station: a white ring (classic), a tick off the line, or a ringed dot. */
export type StationKind = "ring" | "tick" | "dot";
/** Line badges (numbers, the chrome's scene index). */
export type BadgeShape = "circle" | "square" | "pill";
/** The hook's treatment: a route bar under it, a sign panel, or plain. */
export type HookMark = "bar" | "panel" | "plain";
/** Top chrome: a strip map of every stop, or the current line badge. */
export type ChromeForm = "strip" | "badge";
/** The map under the scenes: clean (unserved lines only between scenes),
 * a ghost network running behind everything, or diagram grid paper. */
export type MapTexture = "clean" | "ghost" | "grid";

export interface TransitLook {
  ground: Ground;
  route: Route;
  /** The crossing line at interchanges, and the versus branch. */
  route2: Route;
  pairing: TransitPairing;
  station: StationKind;
  badge: BadgeShape;
  hookMark: HookMark;
  /** Dog-legs: 0 = always straight down, 1 = some, 2 = most. */
  bends: number;
  /** Route line width, px (18..26). */
  lineW: number;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Planner salt and per-scene tie-breaks. */
  kindSalt: number;
  chrome: ChromeForm;
  map: MapTexture;
}

export function deriveLook(seed: number): TransitLook {
  const rng = lookRng(seed, STREAM.transit);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rGround = rng();
  const rRoute = rng();
  const rRoute2 = rng();
  const rPair = rng();
  const rStation = rng();
  const rBadge = rng();
  const rMark = rng();
  const rBends = rng();
  const rLineW = rng();
  const rScale = rng();
  const rSalt = rng();
  const rChrome = rng();
  const rMap = rng();
  const ground = pickOf(GROUNDS, rGround);
  const routes = routesFor(ground);
  const route = pickOf(routes, rRoute);
  const others = routes.filter((r) => r.name !== route.name);
  return {
    ground,
    route,
    route2: pickOf(others, rRoute2),
    pairing: pickOf(PAIRINGS, rPair),
    station: pickOf<StationKind>(["ring", "tick", "dot"], rStation),
    badge: pickOf<BadgeShape>(["circle", "square", "pill"], rBadge),
    hookMark: pickOf<HookMark>(["bar", "panel", "plain"], rMark),
    bends: Math.floor(rBends * 3) % 3,
    lineW: Math.round(18 + rLineW * 8),
    typeScale: Math.round((0.94 + rScale * 0.12) * 100) / 100,
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    chrome: pickOf<ChromeForm>(["strip", "badge"], rChrome),
    map: pickOf<MapTexture>(["clean", "ghost", "grid"], rMap),
  };
}

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that are not from the
// script (plus the channel name, list ordinals, option letters and the scene
// index on the line badge).
// ---------------------------------------------------------------------------
export const CHROME_WORDS: readonly string[] = ["VIA", "VS"];

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: TransitLook): ContrastPair[] => {
  const g = look.ground;
  return [
    { fg: g.ink, bg: g.bg, min: 7, what: "ink on ground" },
    { fg: g.soft, bg: g.bg, min: 7, what: "soft copy on ground" },
    { fg: look.route.line, bg: g.bg, min: 4.5, what: "route colour as text on ground" },
    { fg: look.route.on, bg: look.route.line, min: 7, what: "text on a route badge / caption pill" },
    { fg: g.panelInk, bg: g.panel, min: 7, what: "text on a sign panel" },
    { fg: look.route2.on, bg: look.route2.line, min: 7, what: "text on the second line's badge" },
    // Ghost lines and grid rules can run behind copy.
    { fg: g.ink, bg: g.ghost, min: 7, what: "ink on a ghost line" },
    { fg: g.soft, bg: g.ghost, min: 7, what: "soft copy on a ghost line" },
    { fg: look.route.line, bg: g.ghost, min: 4.5, what: "route colour as text on a ghost line" },
  ];
};

/** Contrast of a pair, exported for palette tuning. */
export const ratioOf = (pair: ContrastPair) => contrastRatio(pair.fg, pair.bg);
