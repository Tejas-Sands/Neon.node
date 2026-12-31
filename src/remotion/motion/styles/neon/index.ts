// styles/neon/index.ts — the Neon style: signs on a dark wall over a wet
// floor. Tubes ignite with a flicker, glow, and hum with the narrator.
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { CHROME_WORDS, contrastPairs, deriveLook, tubeOf, type NeonLook } from "./look";
import { moves } from "./moves";
import { SCENES, dialPace, gatesPace, logoName, revealLand, stampLand, tickerSettle, versusSecond } from "./scenes";
import { Stage } from "./stage";

/** Scene 0 starts this many frames before the video: every tube of the
 * hook has ignited and steadied, and the wash is up, by frame 0 (the cover). */
const HOOK_ENTER = -26;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design: a low hit under the hook and a riser into the first cut;
 * after that a soft whoosh under each power-up and one cue on the scene's
 * own landing (the count settling, the second sign, the last row, the
 * withheld name, the answer letter, the call to action, the name). */
const sfxFor = (beat: Beat): SfxCue[] => {
  if (beat.index === 0) {
    return [
      { file: "impact", at: 0, volume: 0.36 },
      { file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.24 },
    ];
  }
  const c = beat.content;
  const cues: SfxCue[] = [{ file: "whoosh", at: 0, volume: 0.15 }];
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
      if ((c.left.label || c.left.body) && (c.right.label || c.right.body)) add("pop", versusSecond(beat.dur, AT) + 2, 0.2);
      break;
    case "gates": {
      const n = c.items.length;
      const { first, step } = gatesPace(beat.dur, AT, n, Boolean(c.kicker));
      add("pop", first + 2, 0.18);
      if (n > 1) add("pop", first + (n - 1) * step + 2, 0.22);
      break;
    }
    case "options":
      add("tick", AT + 6, 0.16);
      break;
    case "bars":
      if (beat.withholdUntil >= 0) add("pop", beat.withholdUntil, 0.3);
      else add("tick", AT + 9 + clamp(Math.round(beat.dur * 0.3), 18, 27), 0.16);
      break;
    case "icon":
      add("pop", AT + 13, 0.17);
      break;
    case "slam":
      add("impact", AT + 3, 0.26);
      break;
    case "stamp":
      if (c.badge) add("pop", stampLand(AT, Boolean(c.head || c.sub)), 0.26);
      break;
    case "reveal":
      add("impact", revealLand(AT, Boolean(beat.answerLetter)), 0.28);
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

export const neon: MotionStyle<NeonLook> = {
  id: "neon",
  deriveLook,
  accentOf: (look) => tubeOf(look, 0),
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
  usesVoice: true,
};
