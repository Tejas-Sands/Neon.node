// styles/glass/index.ts — the Glass style: soft colour fields drifting
// behind floating panes of glass. Calm, premium, clear.
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, contrastPairs, deriveLook, type GlassLook } from "./look";
import { moves } from "./moves";
import { SCENES, dialPace, gatesPace, logoName, stampLand, tickerSettle, versusSecond } from "./scenes";
import { Stage } from "./stage";

/** Scene 0 starts this many frames before the video: pane, headline, deck
 * and label have all landed and sharpened by frame 0 (the cover). */
const HOOK_ENTER = -30;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design, quiet on purpose: a low hit under the hook and a riser into
 * the first cut; after that a soft whoosh under every arrival and one cue on
 * the scene's own landing (the count settling, the second pane, the last
 * pill, the withheld name, the answer, the call to action, the name). */
const sfxFor = (beat: Beat): SfxCue[] => {
  if (beat.index === 0) {
    return [
      { file: "impact", at: 0, volume: 0.38 },
      { file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.26 },
    ];
  }
  const c = beat.content;
  const cues: SfxCue[] = [{ file: "whoosh", at: 0, volume: 0.17 }];
  const add = (file: SfxCue["file"], at: number, volume: number) => {
    const frame = Math.round(at);
    if (frame > 0 && frame < beat.dur - 4) cues.push({ file, at: frame, volume });
  };
  switch (beat.kind) {
    case "ticker":
      add("tick", tickerSettle(beat.dur, AT), 0.24);
      break;
    case "dial": {
      const n = Math.abs(Math.round(c.count?.to ?? 0) - Math.round(c.count?.from ?? 0)) + 1;
      const pace = dialPace(beat.dur, AT, n);
      if (pace.segmented && n > 2) add("tick", pace.t0 + pace.stepLen, 0.18);
      add("tick", pace.lastAt, 0.24);
      break;
    }
    case "versus":
      if ((c.left.label || c.left.body) && (c.right.label || c.right.body)) add("pop", versusSecond(beat.dur, AT) + 4, 0.2);
      break;
    case "gates": {
      const n = c.items.length;
      const { first, step } = gatesPace(beat.dur, AT, n, Boolean(c.kicker));
      add("pop", first + 8, 0.18);
      if (n > 1) add("pop", first + (n - 1) * step + 8, 0.22);
      break;
    }
    case "options":
      add("tick", AT + 6, 0.16);
      break;
    case "bars":
      if (beat.withholdUntil >= 0) add("pop", beat.withholdUntil, 0.3);
      else add("tick", AT + 9 + clamp(Math.round(beat.dur * 0.3), 14, 28), 0.16);
      break;
    case "icon":
      add("pop", AT + 8, 0.17);
      break;
    case "slam":
      add("impact", AT + 3, 0.26);
      break;
    case "stamp":
      if (c.badge) add("pop", stampLand(AT, Boolean(c.head || c.sub)) + 2, 0.26);
      break;
    case "reveal":
      add("impact", AT + 3, 0.28);
      add("pop", AT + 9, 0.22);
      break;
    case "payoff":
      add("impact", AT + 6, 0.24);
      break;
    case "logo":
      add("sting", logoName(AT), 0.4);
      break;
    default:
      break;
  }
  return cues;
};

export const glass: MotionStyle<GlassLook> = {
  id: "glass",
  deriveLook,
  accentOf: (look) => look.palette.accent,
  kindSalt: (look) => look.kindSalt,
  hookEnter: HOOK_ENTER,
  art,
  moves,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
