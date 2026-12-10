// Instrument fonts — loaded LAZILY (only the two families a video's look
// picks), so legacy renders, which import this module through Main.tsx,
// never fetch an extra font. Weights listed are the only real weights asked
// for; components read them from here (never hardcode 800/900 — Chrome
// synthesizes missing weights, see the faux-bold rule in AnimatedText.tsx).
import { loadFont as loadInterTight } from "@remotion/google-fonts/InterTight";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadArchivo } from "@remotion/google-fonts/Archivo";
import { loadFont as loadUnbounded } from "@remotion/google-fonts/Unbounded";
import { loadFont as loadBricolage } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadSpaceGrotesk } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as loadJetBrains } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadPlex } from "@remotion/google-fonts/IBMPlexMono";
import { loadFont as loadSpaceMono } from "@remotion/google-fonts/SpaceMono";
import { loadFont as loadDMMono } from "@remotion/google-fonts/DMMono";
import type { DisplayFontKey, MonoFontKey } from "./look";

export interface DisplayFont {
  family: string;
  weight: number;
  /** Average advance of an UPPERCASE glyph in em, tracking included. Slightly
   * pessimistic on purpose: the line fitter must never under-estimate. */
  charW: number;
  tracking: string;
  lineHeight: number;
}

export interface MonoFont {
  family: string;
  weight: number;
  strongWeight: number;
}

const DISPLAY: Record<DisplayFontKey, () => DisplayFont> = {
  "inter-tight": () => ({ family: loadInterTight("normal", { subsets: ["latin"], weights: ["800"] }).fontFamily, weight: 800, charW: 0.66, tracking: "-0.04em", lineHeight: 0.92 }),
  anton: () => ({ family: loadAnton("normal", { subsets: ["latin"], weights: ["400"] }).fontFamily, weight: 400, charW: 0.5, tracking: "0em", lineHeight: 0.98 }),
  archivo: () => ({ family: loadArchivo("normal", { subsets: ["latin"], weights: ["900"] }).fontFamily, weight: 900, charW: 0.7, tracking: "-0.035em", lineHeight: 0.92 }),
  unbounded: () => ({ family: loadUnbounded("normal", { subsets: ["latin"], weights: ["800"] }).fontFamily, weight: 800, charW: 0.9, tracking: "-0.03em", lineHeight: 1.0 }),
  bricolage: () => ({ family: loadBricolage("normal", { subsets: ["latin"], weights: ["800"] }).fontFamily, weight: 800, charW: 0.68, tracking: "-0.035em", lineHeight: 0.94 }),
  "space-grotesk": () => ({ family: loadSpaceGrotesk("normal", { subsets: ["latin"], weights: ["700"] }).fontFamily, weight: 700, charW: 0.7, tracking: "-0.035em", lineHeight: 0.94 }),
};

const MONO: Record<MonoFontKey, () => MonoFont> = {
  jetbrains: () => ({ family: loadJetBrains("normal", { subsets: ["latin"], weights: ["500", "700"] }).fontFamily, weight: 500, strongWeight: 700 }),
  plex: () => ({ family: loadPlex("normal", { subsets: ["latin"], weights: ["500", "700"] }).fontFamily, weight: 500, strongWeight: 700 }),
  "space-mono": () => ({ family: loadSpaceMono("normal", { subsets: ["latin"], weights: ["400", "700"] }).fontFamily, weight: 400, strongWeight: 700 }),
  "dm-mono": () => ({ family: loadDMMono("normal", { subsets: ["latin"], weights: ["400", "500"] }).fontFamily, weight: 400, strongWeight: 500 }),
};

const displayCache: Partial<Record<DisplayFontKey, DisplayFont>> = {};
const monoCache: Partial<Record<MonoFontKey, MonoFont>> = {};

export const getDisplayFont = (k: DisplayFontKey): DisplayFont => (displayCache[k] ??= DISPLAY[k]());
export const getMonoFont = (k: MonoFontKey): MonoFont => (monoCache[k] ??= MONO[k]());

/** Both faces a look picked (cached, so this is free per frame). */
export const fontsOf = (look: { display: DisplayFontKey; mono: MonoFontKey }) => ({
  display: getDisplayFont(look.display),
  mono: getMonoFont(look.mono),
});
