// styles/liquid/index.ts — the Liquid style: a lava lamp under jelly panels.
import React from "react";
import { mix, rgba } from "../../engine/color";
import { hash } from "../../engine/rng";
import type { MotionStyle } from "../../engine/types";
import { makeArt, makeCaptions, makeScenes, worldSfx } from "../../engine/world";
import { Gloss } from "./gloss";
import { CHROME_WORDS, contrastPairs, deriveLook, type LiquidLook } from "./look";
import { moves } from "./moves";
import { Stage } from "./stage";
import { world } from "./world";

const castIn = ({ palette: p }: LiquidLook, pick: number, risk: boolean) => (risk ? p.accent2 : [p.accent, p.accent2][pick < 0.6 ? 0 : 1]);

const art = makeArt<LiquidLook>({
  paint: (look, pick, risk) => {
    const fill = castIn(look, pick(0), risk);
    const { palette: p } = look;
    return { fill, line: p.onAccent, edge: fill, width: 0, badge: fill, badgeEdge: mix(fill, "#ffffff", 0.55), onBadge: p.onAccent, under: [{ dx: 0, dy: 12, color: "rgba(0,0,0,0.22)" }], strokes: [{ color: p.onAccent, width: 27 }, { color: fill, width: 17 }, { color: rgba("#ffffff", 0.6), width: 4 }] };
  },
  badges: ["M12 -1C20 -1 25 5 25 12S20 25 12 25 -1 20 -1 12 4 -1 12 -1Z", "M11 0C19 -2 26 4 24 12S19 25 11 24 -1 19 0 11 4 1 11 0Z", "M13 -1C22 0 25 7 24 13S17 25 10 24 -2 17 0 10 6 -2 13 -1Z"],
  entrances: ["pop", "drop", "rise"],
  idles: ["bob", "pulse", "drift"],
  enterDur: 18,
  ground: (look) => look.palette.ground,
  hand: 0.4,
  ink: ({ palette: p }) => [{ color: p.onAccent, width: 21 }, { color: p.accent, width: 13 }, { color: rgba("#ffffff", 0.6), width: 3 }],
  solid: ({ look, id, size, f, salt, risk }) => React.createElement(Gloss, { id, size, f, color: castIn(look, hash(salt, 40), risk) }),
});

const Captions = makeCaptions<LiquidLook>({
  pad: 38,
  box: ({ palette: p }, size) => ({ background: p.panel, color: p.onPanel, borderRadius: size, boxShadow: `0 10px 0 ${rgba("#000000", 0.25)}, inset 0 ${Math.round(size * 0.1)}px 0 ${rgba("#ffffff", 0.35)}` }),
  lit: ({ palette: p }, size) => ({ background: p.accent, color: p.onAccent, borderRadius: size * 0.5, boxShadow: `0 0 0 ${Math.round(size * 0.13)}px ${p.accent}` }),
});

export const liquid: MotionStyle<LiquidLook> = {
  id: "liquid",
  deriveLook,
  accentOf: (look) => look.palette.accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: -46,
  art,
  moves,
  Stage,
  scenes: makeScenes(world, art),
  Captions,
  sfxFor: (beat) => worldSfx(world, beat, { file: "whoosh", at: 0, volume: 0.18 }),
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
