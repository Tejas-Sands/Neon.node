// styles/studio/index.ts — the Studio style: solid 3D on a studio floor
// (three.js through @remotion/three): extruded numerals, coins, plinths,
// buttons and toy primitives in matte clay tumble into place on a light
// cyclorama, crisp HTML type beside them; each cut is a camera move. Needs
// WebGL: renders with --gl=swangle (main.py WEBGL_MOTION_STYLES).
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { STAG, TUMBLE, U, arrived } from "./kit";
import { CHROME_WORDS, contrastPairs, deriveLook, type StudioLook } from "./look";
import { SCENES, dialPace, gatesPace, logoName, revealLand, stampLand, tickerLock, versusSecond } from "./scenes";
import { Stage } from "./stage";

/** Scene 0 starts this many frames before the video: the hook's words and
 * toys have landed by frame 0 (the cover). */
const HOOK_ENTER = -40;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design: a low hit under the hook and a riser into the first cut;
 * after that a whoosh under each camera move and one cue on the scene's own
 * landing (the numerals, the second side, the last row, the withheld name,
 * the coin, the letter, the button, the name). */
const sfxFor = (beat: Beat, _look: StudioLook): SfxCue[] => {
  if (beat.index === 0) {
    const cues: SfxCue[] = [{ file: "impact", at: 0, volume: 0.28 }];
    if (beat.total > 1) cues.push({ file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.2 });
    return cues;
  }
  const c = beat.content;
  const cues: SfxCue[] = [{ file: "whoosh", at: 0, volume: 0.16 }];
  const add = (file: SfxCue["file"], at: number, volume: number) => {
    const frame = Math.round(at);
    if (frame > 0 && frame < beat.dur - 4) cues.push({ file, at: frame, volume });
  };
  switch (beat.kind) {
    case "ticker":
      add("tick", tickerLock(AT), 0.24);
      break;
    case "dial": {
      const n = Math.abs(Math.round(c.count?.to ?? 0) - Math.round(c.count?.from ?? 0)) + 1;
      const pace = dialPace(beat.dur, AT, n);
      if (pace.segmented && n > 2) add("tick", pace.t0 + pace.stepLen, 0.18);
      add("tick", pace.lastAt, 0.24);
      break;
    }
    case "versus":
      if ((c.left.label || c.left.body) && (c.right.label || c.right.body)) add("pop", versusSecond(beat.dur, AT), 0.2);
      break;
    case "gates": {
      const n = c.items.length;
      const { first, step } = gatesPace(beat.dur, AT, n);
      if (n > 1) add("tick", first + step, 0.16);
      if (n > 2) add("tick", first + (n - 1) * step, 0.2);
      break;
    }
    case "options":
      add("tick", AT + U, 0.16);
      break;
    case "bars":
      if (beat.withholdUntil >= 0) add("pop", beat.withholdUntil, 0.28);
      else add("tick", AT + U + clamp(Math.round(beat.dur * 0.3), U * 2, U * 4), 0.16);
      break;
    case "icon":
      add("pop", AT + TUMBLE, 0.16);
      break;
    case "slam":
      add("impact", arrived(AT + STAG), 0.24);
      break;
    case "stamp":
      if (c.badge) add("pop", stampLand(AT, Boolean(c.head || c.sub)), 0.24);
      break;
    case "reveal":
      add("impact", revealLand(AT, Boolean(beat.answerLetter)), 0.26);
      break;
    case "payoff":
      add("pop", arrived(AT + STAG * 3), 0.18);
      break;
    case "logo":
      add("sting", logoName(AT), 0.4);
      break;
    default:
      break;
  }
  return cues;
};

export const studio: MotionStyle<StudioLook> = {
  id: "studio",
  deriveLook,
  accentOf: (look) => look.set.deep,
  kindSalt: (look) => look.kindSalt,
  hookEnter: HOOK_ENTER,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
  art,
};
