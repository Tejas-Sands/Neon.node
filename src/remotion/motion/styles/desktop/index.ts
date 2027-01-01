// styles/desktop/index.ts — the Desktop style: an old computer nobody made.
import React from "react";
import { rgba } from "../../engine/color";
import { hash } from "../../engine/rng";
import type { MotionStyle } from "../../engine/types";
import { makeArt, makeCaptions, makeScenes, worldSfx } from "../../engine/world";
import { ALERT, CHROME_WORDS, contrastPairs, deriveLook, type DesktopLook } from "./look";
import { moves } from "./moves";
import { outline, PixelObject } from "./pixels";
import { Stage } from "./stage";
import { world } from "./world";

const art = makeArt<DesktopLook>({
  paint: ({ palette: p }, pick, risk) => {
    const fill = risk ? ALERT.bg : pick(0) < 0.6 ? p.accent : p.accent2;
    const on = risk ? ALERT.on : p.onAccent;
    return { fill, line: on, edge: p.onPanel, width: 7, badge: fill, badgeEdge: p.onPanel, onBadge: on, under: [{ dx: 13, dy: 13, color: rgba("#000000", 0.3), grow: 5 }], strokes: [{ color: p.onPanel, width: 27 }, { color: fill, width: 14 }] };
  },
  // An icon's tile with cut corners, a page with a folded corner, a folder.
  badges: ["M3 0H21V3H24V21H21V24H3V21H0V3H3Z", "M2 -1H17L23 5V25H2Z", "M0 2H10L13 5H24V23H0Z"],
  entrances: ["pop", "flicker", "stamp"],
  idles: ["bob", "none", "wiggle"],
  enterDur: 14,
  ground: (look) => look.palette.ground,
  ink: ({ palette: p }) => [{ color: p.onPanel, width: 21 }, { color: p.accent, width: 11 }],
  solid: ({ look, id, size, salt, risk }) => React.createElement(PixelObject, { look, id, size, color: risk ? ALERT.bg : hash(salt, 40) < 0.6 ? look.palette.accent : look.palette.accent2 }),
});

const Captions = makeCaptions<DesktopLook>({
  pad: 34,
  box: ({ palette: p }) => ({ background: p.panel, color: p.onPanel, boxShadow: `${outline(p.onPanel, 5)}, 15px 15px 0 ${rgba("#000000", 0.35)}` }),
  lit: ({ palette: p }, size) => ({ background: p.accent, color: p.onAccent, boxShadow: `0 0 0 ${Math.round(size * 0.12)}px ${p.accent}` }),
});

export const desktop: MotionStyle<DesktopLook> = {
  id: "desktop",
  deriveLook,
  accentOf: (look) => look.palette.accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: -46,
  art,
  moves,
  Stage,
  scenes: makeScenes(world, art),
  Captions,
  sfxFor: (beat) => worldSfx(world, beat, { file: "tick", at: 0, volume: 0.22 }),
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
