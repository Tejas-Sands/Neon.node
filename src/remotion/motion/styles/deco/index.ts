// styles/deco/index.ts — the Deco style: gold line on dark enamel.
import React from "react";
import { rgba } from "../../engine/color";
import type { MotionStyle } from "../../engine/types";
import { makeArt, makeCaptions, makeScenes, worldSfx } from "../../engine/world";
import { Cast } from "./cast";
import { metal } from "./gilt";
import { CHROME_WORDS, contrastPairs, deriveLook, type DecoLook } from "./look";
import { moves } from "./moves";
import { Stage } from "./stage";
import { world } from "./world";

const art = makeArt<DecoLook>({
  paint: ({ palette: p }, _pick, risk) => ({ fill: p.gold, line: p.onGold, edge: p.ground, width: 6, badge: risk ? p.panel2 : p.panel, badgeEdge: p.gold, onBadge: p.goldHi, under: [], strokes: [{ color: p.ground, width: 27 }, { color: p.gold, width: 16 }, { color: p.onGold, width: 4 }] }),
  // An octagon, a stepped square, a plate on its point.
  badges: ["M7 0H17L24 7V17L17 24H7L0 17V7Z", "M5 -1H19V2H22V5H25V19H22V22H19V25H5V22H2V19H-1V5H2V2H5Z", "M12 -4L28 12L12 28L-4 12Z"],
  entrances: ["wipe", "spin", "draw"],
  idles: ["pulse", "none", "sway"],
  enterDur: 18,
  ground: (look) => look.palette.ground,
  ink: ({ palette: p }) => [{ color: p.ground, width: 15 }, { color: p.gold, width: 8 }],
  solid: ({ look, id, size, f }) => React.createElement(Cast, { look, id, size, f }),
});

const Captions = makeCaptions<DecoLook>({
  pad: 40,
  box: ({ palette: p }) => ({ background: p.ground, color: p.ink, boxShadow: `0 0 0 4px ${p.gold}, 0 0 0 10px ${p.ground}, 0 0 0 12px ${p.gold}, 0 14px 30px ${rgba("#000000", 0.5)}` }),
  lit: (look, size) => ({ background: metal(look, 0.5), color: look.palette.onGold, boxShadow: `0 0 0 ${Math.round(size * 0.12)}px ${look.palette.gold}` }),
});

export const deco: MotionStyle<DecoLook> = {
  id: "deco",
  deriveLook,
  accentOf: (look) => look.palette.gold,
  kindSalt: (look) => look.kindSalt,
  hookEnter: -46,
  art,
  moves,
  Stage,
  scenes: makeScenes(world, art),
  Captions,
  sfxFor: (beat) => worldSfx(world, beat, { file: "whoosh", at: 0, volume: 0.14 }),
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
