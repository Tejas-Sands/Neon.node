// ============================================================================
// styles/instrument/look.ts — seed -> look for the Instrument style (the
// original "motion-explainer" film, internally still ExplainerLook).
// ----------------------------------------------------------------------------
// The pack renders a news script as pure motion graphics (no stock footage):
// a dark instrument-panel frame, slammed display type with an RGB-split
// glitch, scrambling number tickers, line icons that draw themselves, UI
// cards, checklists and a particle hero object. The STRUCTURE is a template;
// this module makes every video's art direction different.
//
// Determinism: own RNG stream `seed ^ 0x1b873593` (no collision with the
// streams listed in packs.ts, nor 0x27d4eb2f itself). polish.ts discipline:
// a FIXED number of draws, all consumed unconditionally, append-only forever
// (a draw inserted before an existing one reshuffles every seed's look).
// ============================================================================

import { STREAM, clamp, hash, makeRng } from "../../engine/rng";
import type { Beat, BeatKind, ContrastPair } from "../../engine/types";

export { CHANNEL_NAME } from "../../engine/safe";
export { clamp, hash };

export interface ExplainerPalette {
  name: string;
  bg: string;
  /** Slightly lifted surface for cards. */
  panel: string;
  ink: string;
  mute: string;
  accent: string;
  /** Threat / contrast color — used for "versus" losers, cracks, warnings. */
  alert: string;
  /** Quiet chrome color: HUD, grid lines, card borders. */
  hud: string;
}

// Hand-tuned so ink and accent both clear 4.5:1 on bg (checked by eye on
// stills; every bg is near-black, every ink near-white, every accent bright).
export const PALETTES: ExplainerPalette[] = [
  { name: "lime", bg: "#0b0e0c", panel: "#141a16", ink: "#f3f1ea", mute: "rgba(243,241,234,.62)", accent: "#d6f36b", alert: "#ff4d6a", hud: "#9dc5a4" },
  { name: "ion", bg: "#070b12", panel: "#101826", ink: "#eef4ff", mute: "rgba(238,244,255,.62)", accent: "#38e8ff", alert: "#ffb020", hud: "#7fa6c9" },
  { name: "ultraviolet", bg: "#0c0814", panel: "#171125", ink: "#f4efff", mute: "rgba(244,239,255,.62)", accent: "#b99bff", alert: "#ff7a45", hud: "#9d8fc4" },
  { name: "mint", bg: "#08100e", panel: "#101c18", ink: "#f0fbf6", mute: "rgba(240,251,246,.62)", accent: "#5cffc4", alert: "#ff5fa2", hud: "#8cc2ad" },
  { name: "volt", bg: "#0a0a10", panel: "#15151d", ink: "#f5f5f0", mute: "rgba(245,245,240,.62)", accent: "#ffe14d", alert: "#ff4d4d", hud: "#b9b48a" },
  { name: "ember", bg: "#110a08", panel: "#1d1310", ink: "#fff3ea", mute: "rgba(255,243,234,.62)", accent: "#ff8a3d", alert: "#ff3d6e", hud: "#c9a08a" },
  { name: "ice", bg: "#060a0d", panel: "#0f171d", ink: "#e9f6ff", mute: "rgba(233,246,255,.62)", accent: "#7cd4ff", alert: "#ff5c7a", hud: "#8fb3c4" },
  { name: "signal", bg: "#0b0b0b", panel: "#161616", ink: "#f2f2f2", mute: "rgba(242,242,242,.6)", accent: "#ff3b3b", alert: "#ffd23b", hud: "#9a9a9a" },
];

export type DisplayFontKey = "inter-tight" | "anton" | "archivo" | "unbounded" | "bricolage" | "space-grotesk";
export type MonoFontKey = "jetbrains" | "plex" | "space-mono" | "dm-mono";
export type GlitchStyle = "rgb" | "slice" | "soft";
export type BgStyle = "starfield" | "grid" | "dots" | "topo" | "star-grid";
export type HeroStyle = "torus" | "sphere" | "helix" | "rings" | "lattice";
export type HudStyle = "corners" | "ticks" | "rails";
export type EntranceStyle = "scale" | "drop" | "rise" | "stretch";
export type CutKind = "glitch" | "flash" | "punch" | "bars";
export type CaptionStyle = "plate" | "bare" | "underline";
export type LabelVocab = "words" | "files" | "channels";

export interface ExplainerLook {
  palette: ExplainerPalette;
  display: DisplayFontKey;
  mono: MonoFontKey;
  glitch: GlitchStyle;
  bg: BgStyle;
  hero: HeroStyle;
  hud: HudStyle;
  entrance: EntranceStyle;
  /** Pool the per-boundary cut kind is drawn from (2-3 kinds per video). */
  cutPool: CutKind[];
  caption: CaptionStyle;
  labels: LabelVocab;
  /** Mild per-video scale on display type (0.94..1.06). */
  typeScale: number;
  /** Rotation of rubber stamps, degrees (-10..-4 or 4..10). */
  stampTilt: number;
  /** Seed for scene-kind tie-breaks and per-scene salts. */
  kindSalt: number;
  /** Grain/scanline strength 0..1. */
  texture: number;
}

const pick = <T,>(arr: readonly T[], r: number): T => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];

const CUT_POOLS: CutKind[][] = [
  ["glitch", "flash"],
  ["glitch", "punch"],
  ["punch", "bars"],
  ["glitch", "bars", "flash"],
  ["flash", "punch"],
  ["glitch", "punch", "bars"],
];

export function deriveExplainerLook(seed: number): ExplainerLook {
  const rng = makeRng(((seed ^ STREAM.instrument) >>> 0) || 1);
  // Fixed draws — consumed unconditionally, append-only forever.
  const rPal = rng();
  const rDisp = rng();
  const rMono = rng();
  const rGlitch = rng();
  const rBg = rng();
  const rHero = rng();
  const rHud = rng();
  const rEnt = rng();
  const rCut = rng();
  const rCap = rng();
  const rLab = rng();
  const rScale = rng();
  const rTilt = rng();
  const rSalt = rng();
  const rTex = rng();
  const display = pick<DisplayFontKey>(["inter-tight", "anton", "archivo", "unbounded", "bricolage", "space-grotesk"], rDisp);
  return {
    palette: pick(PALETTES, rPal),
    display,
    mono: pick<MonoFontKey>(["jetbrains", "plex", "space-mono", "dm-mono"], rMono),
    glitch: pick<GlitchStyle>(["rgb", "rgb", "slice", "soft"], rGlitch),
    bg: pick<BgStyle>(["starfield", "grid", "dots", "topo", "star-grid"], rBg),
    hero: pick<HeroStyle>(["torus", "sphere", "helix", "rings", "lattice"], rHero),
    hud: pick<HudStyle>(["corners", "ticks", "rails"], rHud),
    // Anton is a condensed face: a horizontal stretch entrance fights it.
    entrance: display === "anton" && rEnt > 0.75 ? "drop" : pick<EntranceStyle>(["scale", "drop", "rise", "stretch"], rEnt),
    cutPool: pick(CUT_POOLS, rCut),
    caption: pick<CaptionStyle>(["plate", "bare", "underline"], rCap),
    labels: pick<LabelVocab>(["words", "files", "channels"], rLab),
    typeScale: 0.94 + rScale * 0.12,
    stampTilt: (rTilt < 0.5 ? -1 : 1) * (4 + (rTilt < 0.5 ? rTilt * 2 : rTilt - 0.5) * 12),
    kindSalt: Math.floor(rSalt * 0x7fffffff),
    texture: 0.6 + rTex * 0.4,
  };
}

export const deriveLook = deriveExplainerLook;

// ---------------------------------------------------------------------------
// Chrome vocabulary: the only words this style prints that do not come from
// the script (plus the channel name, scene numbers and the timecode).
// ---------------------------------------------------------------------------
const WORD_LABELS: Record<BeatKind, string> = {
  hook: "SIGNAL",
  ticker: "DATA",
  dial: "COUNTDOWN",
  versus: "VERSUS",
  gates: "BREAKDOWN",
  options: "OPTIONS",
  bars: "RANKING",
  icon: "BRIEF",
  card: "FILE",
  excerpt: "SOURCE",
  slam: "CONTEXT",
  stamp: "VERDICT",
  reveal: "ANSWER",
  payoff: "PAYOFF",
  logo: "END",
};

export const CHROME_WORDS: readonly string[] = [...Object.values(WORD_LABELS), "FILE", "CH.", "VIA", "VS", "OF", "T+", "//"];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Section label for a beat in this video's label vocabulary. */
export const labelFor = (beat: Beat, look: ExplainerLook): string =>
  look.labels === "files"
    ? `FILE ${pad2(beat.index + 1)}`
    : look.labels === "channels"
      ? `CH.${pad2(beat.index + 1)} ${WORD_LABELS[beat.kind]}`
      : WORD_LABELS[beat.kind];

/** Text/background pairs this style paints, with the floor each must clear. */
export const contrastPairs = (look: ExplainerLook): ContrastPair[] => {
  const p = look.palette;
  return [
    { fg: p.ink, bg: p.bg, min: 7, what: "ink on bg" },
    { fg: p.ink, bg: p.panel, min: 7, what: "ink on panel" },
    { fg: p.accent, bg: p.bg, min: 4.5, what: "accent on bg" },
    { fg: p.mute, bg: p.bg, min: 4.5, what: "mute on bg" },
    { fg: p.hud, bg: p.bg, min: 4.5, what: "hud on bg" },
    { fg: p.alert, bg: p.bg, min: 3, what: "alert on bg" },
  ];
};

