// styles/dither/index.ts — the Dither style: two inks, every tone an ordered
// dither at a quarter resolution; shaded primitives carry the data; crisp
// pixel type; scenes cut with a dither threshold dissolve.
import { clamp } from "../../engine/rng";
import type { Beat, MotionStyle, SfxCue } from "../../engine/types";
import { art } from "./art";
import { Captions } from "./captions";
import { U } from "./kit";
import { CHROME_WORDS, contrastPairs, deriveLook, type DitherLook } from "./look";
import { SCENES, dialPace, gatesPace, logoName, revealLand, stampLand, tickerSettle, versusSecond } from "./scenes";
import { Stage } from "./stage";

/** Scene 0 starts this many frames before the video: the hook has arrived
 * by frame 0 (the cover). */
const HOOK_ENTER = -40;

/** Scenes after the hook start entering two frames in (see scenes.tsx). */
const AT = 2;

/** Sound design: a low hit under the hook and a riser into the first
 * dissolve; after that a whoosh under each dissolve and one cue on the
 * scene's own landing (the last digit locking, the second side, the last
 * item, the withheld name, the letter, the button, the name). */
const sfxFor = (beat: Beat, _look: DitherLook): SfxCue[] => {
  if (beat.index === 0) {
    const cues: SfxCue[] = [{ file: "impact", at: 0, volume: 0.32 }];
    if (beat.total > 1) cues.push({ file: "riser", at: Math.max(0, beat.dur - 18), volume: 0.22 });
    return cues;
  }
  const c = beat.content;
  const cues: SfxCue[] = [{ file: "whoosh", at: 0, volume: 0.14 }];
  const add = (file: SfxCue["file"], at: number, volume: number) => {
    const frame = Math.round(at);
    if (frame > 0 && frame < beat.dur - 4) cues.push({ file, at: frame, volume });
  };
  switch (beat.kind) {
    case "ticker":
      add("tick", tickerSettle(AT, c.num?.number ?? ""), 0.24);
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
      const { first, step } = gatesPace(beat.dur, AT, n, Boolean(c.kicker));
      add("pop", first + 4, 0.18);
      if (n > 1) add("pop", first + (n - 1) * step + 4, 0.22);
      break;
    }
    case "options":
      add("tick", AT + 12, 0.16);
      break;
    case "bars":
      if (beat.withholdUntil >= 0) add("pop", beat.withholdUntil, 0.3);
      else add("tick", AT + 10 + clamp(Math.round(beat.dur * 0.3), U * 2, U * 3), 0.16);
      break;
    case "icon":
      add("pop", AT + U, 0.17);
      break;
    case "slam":
      add("impact", AT + U, 0.24);
      break;
    case "stamp":
      if (c.badge) add("pop", stampLand(AT, Boolean(c.head || c.sub)), 0.26);
      break;
    case "reveal":
      add("impact", revealLand(AT, Boolean(beat.answerLetter)), 0.28);
      break;
    case "payoff":
      add("impact", AT + 8, 0.22);
      break;
    case "logo":
      add("sting", logoName(AT), 0.4);
      break;
    default:
      break;
  }
  return cues;
};

export const dither: MotionStyle<DitherLook> = {
  id: "dither",
  deriveLook,
  accentOf: (look) => look.ink,
  kindSalt: (look) => look.kindSalt,
  hookEnter: HOOK_ENTER,
  art,
  Stage,
  scenes: SCENES,
  Captions,
  sfxFor,
  chromeWords: CHROME_WORDS,
  contrastPairs,
};
