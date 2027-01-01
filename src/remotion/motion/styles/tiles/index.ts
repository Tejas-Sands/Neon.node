// styles/tiles/index.ts — the Tiles style: a Bauhaus wall of turning shapes.
import type { MotionStyle } from "../../engine/types";
import { makeArt, makeCaptions, makeScenes, worldSfx } from "../../engine/world";
import { mix } from "../../engine/color";
import { CHROME_WORDS, contrastPairs, deriveLook, onOf, type TilesLook } from "./look";
import { moves } from "./moves";
import { Stage } from "./stage";
import { world } from "./world";

const art = makeArt<TilesLook>({
  // Objects stand on the hook's ground, blocks and the Field alike: a paper
  // disc or tile always carries them.
  paint: (look, pick, risk) => {
    const { ink, paper, hues } = look.palette;
    const fill = risk ? ink : hues[Math.floor(pick(0) * 3)];
    return { fill, line: onOf(look, fill), edge: paper, width: 9, under: [{ dx: 0, dy: 0, color: ink, grow: 7 }], badge: fill, badgeEdge: paper, onBadge: onOf(look, fill), strokes: [{ color: ink, width: 30 }, { color: paper, width: 19 }, { color: mix(fill, ink, 0.15), width: 9 }] };
  },
  badges: ["M12 0A12 12 0 1 0 12 24A12 12 0 1 0 12 0Z", "M0 0H12A12 12 0 0 1 24 12V24H12A12 12 0 0 1 0 12Z", "M0 0H24V12A12 12 0 0 1 0 12Z", "M0 0H12A12 12 0 0 1 12 24H0Z"],
  entrances: ["spin", "pop", "flip"],
  idles: ["none", "sway", "pulse"],
  enterDur: 16,
  ground: (look) => look.palette.paper,
  ink: (look) => [{ color: look.palette.ink, width: 20 }, { color: look.palette.hues.find((h) => onOf(look, h) === look.palette.ink) ?? look.palette.paper, width: 10 }],
});

const Captions = makeCaptions<TilesLook>({
  pad: 34,
  box: (look, size) => ({ background: look.palette.ink, color: look.palette.paper, boxShadow: `0 0 0 8px ${look.palette.paper}`, borderRadius: `0 ${Math.round(size * 0.8)}px ${Math.round(size * 0.8)}px 0` }),
  lit: (look, size) => {
    const c = look.palette.hues.find((h) => onOf(look, h) === look.palette.ink) ?? look.palette.paper;
    return { background: c, color: look.palette.ink, boxShadow: `0 0 0 ${Math.round(size * 0.13)}px ${c}` };
  },
});

export const tiles: MotionStyle<TilesLook> = {
  id: "tiles",
  deriveLook,
  accentOf: (look) => look.palette.hues[2],
  kindSalt: (look) => look.kindSalt,
  hookEnter: -40,
  art,
  moves,
  Stage,
  scenes: makeScenes(world, art),
  Captions,
  sfxFor: (beat) => worldSfx(world, beat, { file: "whoosh", at: 0, volume: 0.16 }),
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
