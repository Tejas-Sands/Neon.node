// styles/papercut/index.ts — the Papercut style: a light box of cut paper.
import { rgba } from "../../engine/color";
import { hash } from "../../engine/rng";
import type { MotionStyle } from "../../engine/types";
import { makeArt, makeCaptions, makeScenes, worldSfx } from "../../engine/world";
import { CHROME_WORDS, contrastPairs, deriveLook, type PapercutLook } from "./look";
import { moves } from "./moves";
import { rosette } from "./sheets";
import { Stage } from "./stage";
import { Stacked } from "./stacked";
import { world } from "./world";

/** A rosette drawn in the badge's 24-unit box, a little over its edge. */
const scallop = (petals: number) => rosette(petals).replace(/-?\d+(\.\d+)?/g, (n) => ((Number(n) / 100) * 27 - 1.5).toFixed(2));

const art = makeArt<PapercutLook>({
  paint: ({ palette: p }, pick, risk) => {
    const fill = risk ? p.sheets[3] : pick(0) < 0.6 ? p.accent : p.accent2;
    return { fill, line: p.onAccent, edge: p.panel, width: 8, badge: pick(1) < 0.5 ? p.accent : p.accent2, badgeEdge: p.panel, onBadge: p.onAccent, under: [{ dx: 0, dy: 15, color: "rgba(0,0,0,0.1)", grow: 5 }, { dx: 0, dy: 8, color: "rgba(0,0,0,0.14)" }], strokes: [{ color: "rgba(0,0,0,0.13)", width: 34 }, { color: p.panel, width: 27 }, { color: fill, width: 15 }, { color: p.onAccent, width: 5 }] };
  },
  badges: [scallop(9), scallop(12), scallop(16)],
  entrances: ["flip", "pop", "drop"],
  idles: ["sway", "bob", "none"],
  enterDur: 18,
  ground: (look) => look.palette.ground,
  hand: 0.3,
  ink: ({ palette: p }) => [{ color: rgba("#000000", 0.14), width: 24 }, { color: p.panel, width: 18 }, { color: p.accent, width: 10 }],
  solid: ({ look, id, size, salt, risk }) => Stacked({ look, id, size, turn: hash(salt, 41), risk }),
});

const Captions = makeCaptions<PapercutLook>({
  pad: 36,
  box: ({ palette: p }) => ({ background: p.panel, color: p.onPanel, borderRadius: 14, boxShadow: "0 5px 6px rgba(0,0,0,0.16), 0 16px 24px rgba(0,0,0,0.26)" }),
  lit: ({ palette: p }, size) => ({ background: p.accent, color: p.onAccent, borderRadius: 6, boxShadow: `0 0 0 ${Math.round(size * 0.13)}px ${p.accent}` }),
});

export const papercut: MotionStyle<PapercutLook> = {
  id: "papercut",
  deriveLook,
  accentOf: (look) => look.palette.accent,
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
